import { DurableObject } from "cloudflare:workers";
import { cut, at, window_, queryId } from "./tree.mjs";
import { mayRead, parseRules } from "./rules.mjs";
import { reader, sendText } from "./wire.mjs";
import { Upstream } from "./upstream.mjs";
import { verify } from "./token.mjs";

/* وسيط الاتّصال المباشر.

   المتصفّح يتّصل هنا بمكتبة Firebase نفسها وبلغتها نفسها، والبيانات تبقى في
   Firebase. الفرق أنّ كلّ الصفحات المفتوحة تصير اتّصالاً واحداً لا مئات:

   • القراءة: من مستمع واحد مشترك لكلّ مسار، بعد التحقّق من حقّ صاحبها فيها.
   • الكتابة: إلى Firebase برمز صاحبها، فالقواعد نفسها هي التي تقبل أو ترفض.
     ولا يُقال له «تمّ» حتى يصل أثرها إلى هنا، وإلّا رأى القيمة القديمة لحظة.
   • `onDisconnect`: يُحفظ في التخزين الدائم، فيُنفَّذ ولو أُعيد تشغيل الوسيط.

   وكلّ عطل في الطريق (شبكة، Firebase لا يجيب) يُغلق اتّصال المتصفّح ولا
   يُجاب عنه بخطأ: المكتبة تعود وحدها وتُعيد ما لم يُؤكَّد، أمّا الخطأ فيُسقط
   المستمع إلى أن تُعاد الصفحة. */

const QUIET = 100_000;            // المكتبة تنبض كلّ 45 ثانية
const RECHECK = 5 * 60_000;       // من فقد حقّه (غرفة صارت مدفوعة) يُعاد سؤاله
const RULES_EVERY = 60 * 60_000;  // الملفّ كبير وتنزيله من الحصّة؛ بعد نشر قواعد جديدة: /reload
const MAX_LISTENS = 600, MAX_CLIENTS = 8000;
const BAD_KEY = /[.#$\[\]\u0000-\u001f\u007f]/;

const deny = { s: "permission_denied", d: "Permission denied" };
const good = { s: "ok", d: {} };

class Down extends Error {}

export class Gateway extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rules = null;
    this.db = new URL(env.DATABASE_URL);
    this.ns = env.DATABASE_NS || this.db.hostname.split(".")[0];
    this.local = /^(127\.0\.0\.1|localhost)$/.test(this.db.hostname);
    this.clients = new Map();
    this.allowed = new Map();
    this.asking = new Map();
    this.count = { connects: 0, writes: 0, probes: 0, denied: 0, failed: 0 };
    this.closed = {};               // لماذا أُغلقت الاتّصالات: يظهر في /stats
    this.since = Date.now();
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS leave (n INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT, op TEXT, path TEXT, data TEXT, token TEXT)");
    this.ready = this.sayFarewells().catch(() => {});
  }

  /* ── اتّصال واحد بـFirebase، لا أكثر: المكتبة تخلط ما يصلها من مستمع كامل
        بما يصل استعلاماً على المسار نفسه، فلو جاءا من اتّصالين سبق أحدهما
        الآخر وطُرد من الاستعلام عنصر لا يعود. الترتيب هنا هو ترتيب Firebase ── */
  wake() {
    clearTimeout(this.sleep);
    if (this.up) return;
    const url = `${this.db.origin}/.ws?v=5&ns=${this.ns}`;
    const connect = async (u) => {
      const res = await fetch(u, { headers: { Upgrade: "websocket" } });
      if (!res.webSocket) throw new Error(`upgrade ${res.status}`);
      res.webSocket.accept();
      return res.webSocket;
    };
    this.up = new Upstream({ url, secret: this.env.DATABASE_SECRET, connect, signIn: this.local ? "gauth" : "auth" }).start();
    this.tick = setInterval(() => this.sweep(), 15_000);
    void this.loadRules();
  }

  doze() {
    if (this.clients.size) return;
    clearTimeout(this.sleep);
    this.sleep = setTimeout(() => {
      if (this.clients.size) return;
      clearInterval(this.tick);
      this.up?.close();
      this.up = null;
    }, 45_000);
  }

  get healthy() {
    return Boolean(this.up && (this.up.up || Date.now() - this.up.downAt < 12_000));
  }

  async loadRules() {
    this.rulesAt = Date.now();
    try {
      const url = `${this.db.origin}/.settings/rules.json?ns=${this.ns}`, key = this.env.DATABASE_SECRET;
      const res = await (this.local
        ? fetch(url, { headers: { Authorization: `Bearer ${key}` } })
        : fetch(`${url}&auth=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(10_000) }));
      if (!res.ok) throw new Error(String(res.status));
      this.rules = parseRules(await res.text());
    } catch (e) {
      /* بلا قواعد يُسأل Firebase عن كلّ قراءة: أبطأ، ولا يُفتح شيء */
      console.error("rules", String(e).slice(0, 100));
      this.rulesAt = Date.now() - RULES_EVERY + 30_000;
    }
  }

  sweep() {
    const now = Date.now();
    for (const c of this.clients.values()) {
      if (now - c.seen > QUIET) { c.close(1001, "quiet"); continue; }
      if (c.auth && now > c.auth.exp * 1000 + 30_000) c.expired();
      for (const s of c.subs.values()) if (s.recheck && now > s.recheck) void c.review(s);
    }
    if (!this.healthy) for (const c of [...this.clients.values()]) c.close(1012, "upstream");
    if (now - (this.rulesAt ?? 0) > RULES_EVERY) { this.rulesAt = now; void this.loadRules(); }
    for (const [k, t] of this.allowed) if (now > t) this.allowed.delete(k);
  }

  /* ── من يدخل ── */
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/reload") { await this.loadRules(); this.allowed.clear(); for (const c of this.clients.values()) void c.reviewAll().catch((e) => c.trouble(e)); }
    if (url.pathname === "/drain") { const n = await this.drain(); setTimeout(() => this.ctx.abort("drain"), 300); return Response.json({ drained: n }); }
    if (url.pathname === "/stats" || url.pathname === "/reload") return Response.json(this.stats());
    await this.ready;
    if (this.draining) return new Response("draining", { status: 503 });
    this.wake();
    if (!this.healthy || this.clients.size >= MAX_CLIENTS) return new Response("busy", { status: 503 });
    const [mine, theirs] = Object.values(new WebSocketPair());
    theirs.accept();
    const client = new Client(this, theirs);
    /* من عاد بعد انقطاع: جلسته السابقة تُطوى قبل أن تبدأ الجديدة، وإلّا مُحي
       حضوره بعد دقيقة وهو حاضر */
    const last = url.searchParams.get("ls");
    const old = last && this.clients.get(last);
    if (old) { old.close(1000, "replaced"); client.order = old.gone; }
    this.clients.set(client.sid, client);
    this.count.connects++;
    client.control("h", { ts: Date.now(), v: "5", h: request.headers.get("x-public-host") ?? url.host, s: client.sid });
    return new Response(null, { status: 101, webSocket: mine });
  }

  /* نشر نسخة جديدة لا يوقف القديمة ما دام عندها متّصلون. هذا يُخرجهم:
     الانصراف أوّلاً ثمّ الإغلاق، فلا يمحو انصرافٌ متأخّر حضورَ من عاد */
  async drain() {
    this.draining = true;
    const all = [...this.clients.values()];
    const bye = all.map((c) => c.writes.then(() => this.farewell(c.sid)).catch(() => {}));
    await Promise.race([Promise.all(bye), new Promise((r) => setTimeout(r, 8000))]);
    this.sql.exec("DELETE FROM leave");
    for (const c of all) c.close(1012, "drain");
    await this.ctx.storage.sync();
    return all.length;
  }

  stats() {
    let subs = 0;
    for (const c of this.clients.values()) subs += c.subs.size;
    const { up } = this;
    return { clients: this.clients.size, subs, up: Boolean(up?.up), listens: up?.listens.size ?? 0, bytes: up?.bytes ?? 0, trouble: up?.trouble ?? null, rules: Boolean(this.rules), mode: this.env.MODE, minutes: Math.round((Date.now() - this.since) / 60_000), ...this.count, closed: this.closed };
  }

  /* ── حقّ القراءة ── */
  async mayRead(auth, path, q) {
    if (path.some((k) => BAD_KEY.test(k))) return { ok: false };
    const { ok, ask } = mayRead(this.rules, path, auth?.uid ?? null);
    if (ok) return { ok };
    /* قاعدة تعتمد على البيانات: Firebase يجيب عنها برمز المستخدم نفسه. وكذلك
       قبل كلّ رفض: قد تكون نسختنا من القواعد أقدم من المنشورة */
    const where = q || ok === false ? path : ask;
    const key = `${auth?.uid ?? ""}|${where.join("/")}|${q ? queryId(q) || JSON.stringify(q) : ""}`;
    if (Date.now() < (this.allowed.get(key) ?? 0)) return { ok: true, asked: true };
    let p = this.asking.get(key);
    if (!p) {
      p = this.probe(auth, where, q).finally(() => this.asking.delete(key));
      this.asking.set(key, p);
    }
    const yes = await p;
    if (yes && ok === false) void this.loadRules();
    if (yes) this.allowed.set(key, Date.now() + RECHECK - 1000);
    return { ok: yes, asked: true };
  }

  async probe(auth, path, q) {
    this.count.probes++;
    let extra = "&shallow=true";
    if (q) {
      const j = (v) => encodeURIComponent(JSON.stringify(v));
      extra = `&orderBy=${j(q.i && q.i !== ".priority" ? q.i.replace(/^\.(key|value)$/, "$$$1") : q.i ? "$priority" : "$key")}`;
      if ("sp" in q && "ep" in q && q.sp === q.ep && q.sin !== false && q.ein !== false) extra += `&equalTo=${j(q.sp)}`;
      else {
        if ("sp" in q) extra += `&${q.sin === false ? "startAfter" : "startAt"}=${j(q.sp)}`;
        if ("ep" in q) extra += `&${q.ein === false ? "endBefore" : "endAt"}=${j(q.ep)}`;
      }
      if ("l" in q) extra += `&${q.vf === "r" ? "limitToLast" : "limitToFirst"}=${+q.l}`;
    }
    const res = await this.call("GET", path, auth, undefined, extra);
    await res.body?.cancel();
    if (res.ok) return true;
    if (res.status === 401 || res.status === 403) return false;
    throw new Down(`probe ${res.status}`);
  }

  /** طلب إلى Firebase برمز المستخدم. العطل العابر يُعاد، ثمّ يُرمى */
  async call(method, path, auth, body, extra = "", headers = {}) {
    const url = `${this.db.origin}/${path.map(encodeURIComponent).join("/")}.json?ns=${this.ns}${extra}${auth ? `&auth=${encodeURIComponent(auth.token)}` : ""}`;
    for (let n = 0; ; n++) {
      let res;
      try { res = await fetch(url, { method, body, headers, signal: AbortSignal.timeout(15_000) }); }
      catch (e) {
        /* كتابة لم يصل جوابها قد تكون نُفّذت: لا تُعاد من هنا */
        if (method !== "GET" || n >= 2) throw new Down(`${method} ${String(e).slice(0, 60)}`);
      }
      if (res && res.status !== 503 && res.status !== 429) return res;
      if (n >= 3) throw new Down(`busy ${res?.status}`);
      await res?.body?.cancel();
      await new Promise((r) => setTimeout(r, 200 * 2 ** n));
    }
  }

  async write(auth, op, path, data, hash) {
    if (path.some((k) => BAD_KEY.test(k))) return deny;
    if (op === "m" && Object.keys(data ?? {}).some((k) => cut(k).some((x) => BAD_KEY.test(x)))) return deny;
    this.count.writes++;
    const text = JSON.stringify(data ?? null);
    const headers = hash === undefined ? {} : { "if-match": hash === "" ? "null_etag" : hash };
    const res = await this.call(op === "m" ? "PATCH" : "PUT", path, auth, text, hash === undefined ? "&print=silent" : "", headers);
    const out = res.ok ? "" : (await res.text()).slice(0, 300);
    if (res.ok) await res.body?.cancel();
    /* أثر الكتابة — أو ما سبقها إن رُفض التبديل — يصل قبل الجواب */
    if ((res.ok || res.status === 412) && this.up?.up && this.up.touches(path)) await this.up.settled();
    if (res.ok) return { s: "ok", d: "" };
    if (res.status === 412) return { s: "datastale", d: "Data is stale" };
    if (res.status === 401 || res.status === 403) {
      if (/expired|invalid|could not parse/i.test(out)) throw new Expired();
      this.count.denied++;
      return deny;
    }
    if (res.status >= 500) throw new Down(`write ${res.status}`);
    let why = out;
    try { why = JSON.parse(out).error ?? out; } catch { /* نصّ عاديّ */ }
    return { s: "failure", d: String(why) };
  }

  /* ── ما يُنفَّذ عند الانقطاع ── */
  async farewell(sid, late = false) {
    for (const r of [...this.sql.exec("SELECT * FROM leave WHERE sid = ? ORDER BY n", sid)]) {
      /* تأخّر التنفيذ وصاحبه عاد وسجّل نفسه من جديد: المحو الآن يمحو الحاضر */
      const back = late && [...this.sql.exec("SELECT sid FROM leave WHERE path = ? AND sid != ?", r.path, sid)].some((o) => this.clients.has(o.sid));
      if (!back) {
        try { await this.write({ token: r.token }, r.op, cut(r.path), JSON.parse(r.data)); }
        catch (e) {
          if (e instanceof Down) { await this.guard(); return; }        // Firebase لا يجيب: يُعاد من المنبّه
          this.count.failed++;                                          // رمز انتهى: الصفحات تتجاهل حضوراً توقّف نبضه
        }
      }
      this.sql.exec("DELETE FROM leave WHERE n = ?", r.n);
    }
  }

  /** ما بقي لاتّصالات لم تعد موجودة: نسخة توقّفت فجأة، أو Firebase كان لا يجيب */
  async sayFarewells() {
    const sids = [...this.sql.exec("SELECT DISTINCT sid FROM leave")].map((r) => r.sid).filter((sid) => !this.clients.has(sid));
    await Promise.all(sids.map((sid) => this.farewell(sid, true)));
  }

  /* المنبّه يوقظ الوسيط بعد توقّف مفاجئ ولو لم يتّصل به أحد */
  async guard() { if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 60_000); }
  async alarm() {
    await this.ready;
    await this.sayFarewells();
    if ([...this.sql.exec("SELECT 1 FROM leave LIMIT 1")].length) await this.guard();
  }
}

class Expired extends Error {}

class Client {
  constructor(gate, ws) {
    this.gate = gate;
    this.ws = ws;
    this.sid = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("");
    this.auth = null;
    this.subs = new Map();
    this.seen = Date.now();
    this.open = true;
    this.order = Promise.resolve();      // الطلبات بترتيبها: الدخول قبل ما بعده
    this.writes = Promise.resolve();     // الكتابات واحدة بعد أخرى
    this.gone = new Promise((r) => { this.left = r; });
    const read = reader((m) => this.message(m));
    ws.addEventListener("message", (e) => {
      this.seen = Date.now();
      try { read(e.data); } catch { this.close(1003, "bad message"); }
    });
    ws.addEventListener("close", () => this.close());
    ws.addEventListener("error", () => this.close());
  }

  text(s) { if (this.open) try { sendText(this.ws, s); } catch { this.close(); } }
  control(t, d) { this.text(JSON.stringify({ t: "c", d: { t, d } })); }
  reply(r, b) { this.text(JSON.stringify({ t: "d", d: { r, b } })); }
  tell(a, b) { this.text(JSON.stringify({ t: "d", d: { a, b } })); }

  message(m) {
    if (m?.t === "c") { if (m.d?.t === "p") this.control("o", null); return; }
    const { r, a, b } = m?.d ?? {};
    if (typeof a !== "string") throw new Error("shape");
    this.order = this.order.then(() => (this.open ? this.handle(r, a, b ?? {}) : null)).catch((e) => this.trouble(e));
  }

  trouble(e) {
    if (e instanceof Expired) return this.expired();
    if (!(e instanceof Down)) console.error("client", e?.stack ?? String(e));
    this.gate.count.failed++;
    this.close(1011, `retry: ${e.message}`.slice(0, 100));
  }

  /** المكتبة تجدّد الرمز وتعود وحدها، وتُعيد ما لم يُؤكَّد */
  expired() { this.tell("ac", { s: "expired_token", d: "Auth token is expired" }); this.close(1000, "token"); }

  handle(r, a, b) {
    switch (a) {
      case "auth": case "gauth": return this.signIn(r, b.cred);
      case "unauth": this.auth = null; this.reply(r, good); return this.reviewAll();
      case "q": return void this.listen(r, b).catch((e) => this.trouble(e));
      case "n": return this.unlisten(r, b);
      case "g": return void this.get(r, b).catch((e) => this.trouble(e));
      case "p": case "m": return this.queue(r, a, b);
      case "o": case "om": case "oc": return this.onLeave(r, a, b);
      default: return this.reply(r, good);          // إحصاءات المكتبة وما شابهها
    }
  }

  async signIn(r, cred) {
    const auth = await verify(cred, this.gate.env.PROJECT_ID, this.gate.local);
    if (!auth) { this.reply(r, { s: "expired_token", d: "Auth token is expired" }); return; }
    const other = this.auth?.uid !== auth.uid;
    this.auth = auth;
    this.gate.sql.exec("UPDATE leave SET token = ? WHERE sid = ?", auth.token, this.sid);
    this.reply(r, { s: "ok", d: { auth: { uid: auth.uid } } });
    if (other) await this.reviewAll();
  }

  /* ── القراءة ── */
  async listen(r, { p, q, t }) {
    const path = cut(p), tag = t ?? undefined, key = tag === undefined ? path.join("/") : `#${tag}`;
    if (this.subs.size >= MAX_LISTENS) return this.reply(r, { s: "too_many_listens", d: "" });
    this.subs.get(key)?.stop();
    const s = new Sub(this, r, path, tag === undefined ? null : q, tag, key);
    this.subs.set(key, s);
    const { ok, asked } = await this.gate.mayRead(this.auth, path, s.q);
    if (this.subs.get(key) !== s) return;
    if (!ok) { this.gate.count.denied++; return s.fail(deny.s, deny.d); }
    if (asked) s.recheck = Date.now() + RECHECK;
    this.gate.up?.join(s);
  }

  unlisten(r, { p, t }) {
    this.subs.get(t === undefined ? cut(p).join("/") : `#${t}`)?.stop();
    this.reply(r, good);
  }

  async review(s) {
    if (s.checking) return;
    s.checking = true;
    try {
      const { ok, asked } = await this.gate.mayRead(this.auth, s.path, s.q);
      if (this.subs.get(s.key) !== s) return;
      if (!ok) s.revoke(); else s.recheck = asked ? Date.now() + RECHECK : 0;
    } catch { s.recheck = Date.now() + 30_000; } finally { s.checking = false; }
  }
  /** تغيّر صاحب الاتّصال: كلّ ما يستمع إليه يُراجع بحقّ الجديد */
  async reviewAll() {
    await Promise.all([...this.subs.values()].map(async (s) => {
      s.live = false;                   // لا يصل شيء ريثما يُحسم
      const { ok, asked } = await this.gate.mayRead(this.auth, s.path, s.q);
      if (this.subs.get(s.key) !== s) return;
      if (!ok) return s.revoke();
      s.recheck = asked ? Date.now() + RECHECK : 0;
      if (s.at?.ready) s.start();
    }));
  }

  async get(r, { p, q }) {
    const path = cut(p), id = queryId(q), query = q && Object.keys(q).length ? q : null;
    const auth = this.auth;
    await this.writes;                  // من كتب ثمّ قرأ يرى ما كتب
    const { ok } = await this.gate.mayRead(auth, path, query);
    if (!ok) { this.gate.count.denied++; return this.reply(r, deny); }
    const v = await this.gate.up?.get(path, q, id);
    if (!v) throw new Down("get");
    if (!v.live) return this.reply(r, v);
    const all = at(v.live.data, path.slice(v.live.path.length));
    this.reply(r, { s: "ok", d: id ? window_(all, q) : all });
  }

  /* ── الكتابة ── */
  queue(r, a, { p, d, h }) {
    const auth = this.auth;
    this.writes = this.writes.then(async () => {
      if (this.broken) return;          // ما بعد المتعثّرة تُعيده المكتبة بترتيبه
      this.reply(r, await this.gate.write(auth, a, cut(p), d, h));
    }).catch((e) => { this.broken = true; this.trouble(e); });
  }

  onLeave(r, a, { p, d }) {
    const path = cut(p).join("/"), { sql } = this.gate;
    if (cut(p).some((k) => BAD_KEY.test(k)) || !this.auth) return this.reply(r, deny);
    if (a !== "om") sql.exec("DELETE FROM leave WHERE sid = ?1 AND (path = ?2 OR substr(path, 1, ?3) = ?4)", this.sid, path, path.length + 1, path + "/");
    if (a !== "oc") sql.exec("INSERT INTO leave (sid, op, path, data, token) VALUES (?, ?, ?, ?, ?)", this.sid, a === "om" ? "m" : "p", path, JSON.stringify(d ?? null), this.auth.token);
    if (a !== "oc") void this.gate.guard();
    this.reply(r, { s: "ok", d: "" });
  }

  close(code = 1000, why = "") {
    if (!this.open) return;
    this.open = false;
    this.gate.closed[why || "left"] = (this.gate.closed[why || "left"] ?? 0) + 1;
    try { this.ws.close(code, why); } catch { /* مغلق أصلاً */ }
    for (const s of [...this.subs.values()]) s.stop();
    const done = this.writes.then(() => this.gate.farewell(this.sid)).catch(() => {}).finally(() => { this.gate.clients.delete(this.sid); this.left(); this.gate.doze(); });
    this.gate.ctx.waitUntil(done);
  }
}

/** مستمع واحد في صفحة واحدة */
class Sub {
  constructor(client, r, path, q, tag, key) {
    Object.assign(this, { client, r, path, q, tag, key, id: queryId(q), live: false, at: null, recheck: 0 });
  }
  start() {
    if (this.client.subs.get(this.key) !== this) return;
    this.live = true;
    const all = at(this.at.data, this.path.slice(this.at.path.length));
    this.push("d", this.path.join("/"), this.id ? window_(all, this.q) : all);
    if (this.r !== null) { this.client.reply(this.r, good); this.r = null; }
  }
  push(a, p, d) { this.client.tell(a, this.tag === undefined ? { p, d } : { p, d, t: this.tag }); }
  raw(text) { this.client.text(text); }
  stop() {
    this.live = false;
    if (this.client.subs.get(this.key) === this) this.client.subs.delete(this.key);
    if (this.at) this.client.gate.up?.leave(this);
  }
  fail(s, d) {
    if (this.r === null) return this.revoke();
    const r = this.r;
    this.stop();
    this.client.reply(r, { s, d });
  }
  revoke() {
    this.stop();
    if (this.r !== null) return this.client.reply(this.r, deny);
    this.client.tell("c", { p: this.path.join("/"), ...(this.q ? { q: [this.q] } : {}) });
  }
}
