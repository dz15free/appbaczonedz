import { reader, sendText } from "./wire.mjs";
import { at, cut, isPrefix, merge, put, clean, window_ } from "./tree.mjs";

/* اتّصال واحد بـFirebase تتقاسمه كلّ الصفحات المفتوحة.

   المسار الذي يستمع إليه ألف تلميذ يُستمع إليه هنا مرّة واحدة: يُنزَّل من
   Firebase مرّة، وتُحفظ منه نسخة تُعطى فوراً لمن يأتي بعدهم. */

const LINGER = 20_000;      // من خرج قد يعود: لا يُعاد التنزيل لأجل تنقّل بين صفحتين
const REPLY = 15_000;
/* المفتاح يُرسل إلى حيث نُحال: لا نتبع إلّا خوادم Firebase */
const FIREBASE = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/;

export class Upstream {
  constructor({ url, secret, connect, signIn = "auth" }) {
    Object.assign(this, { url, secret, connect, signIn });
    this.trouble = null;          // آخر ما تعثّر فيه الاتّصال، يظهر في /stats
    this.listens = new Map();     // المفتاح: المسار، أو المسار واستعلامه
    this.byTag = new Map();
    this.waiting = new Map();
    this.risen = new Set();
    this.next = 1;
    this.tag = 1;
    this.up = false;
    this.closed = false;
    this.fails = 0;
    this.moves = 0;
    this.host = null;
    this.downAt = Date.now();
    this.bytes = 0;
  }

  note(what) { this.trouble = { what, at: new Date().toISOString() }; console.error("upstream", what); }

  start() { if (!this.ws && !this.closed) this.open(); return this; }

  async open() {
    const mine = (this.opening = {});
    let ws;
    const url = new URL(this.url);
    if (this.host) url.host = this.host;
    try { ws = await this.connect(url.href); } catch (e) { this.note(`connect ${e}`.slice(0, 120)); return this.lost(mine); }
    if (this.closed || this.opening !== mine) return void ws.close();
    this.ws = ws;
    const read = reader((m) => this.message(m, mine));
    ws.addEventListener("message", (e) => {
      this.bytes += e.data.length ?? 0;
      this.heard = Date.now();
      try { read(e.data); } catch (err) { this.note(`message ${err}`); this.lost(mine); }
    });
    ws.addEventListener("close", () => this.lost(mine));
    ws.addEventListener("error", () => this.lost(mine));
    this.helloTimer = setTimeout(() => { if (!this.up) this.lost(mine); }, REPLY);
  }

  lost(mine, moved = false) {
    if (this.opening !== mine) return;
    /* خادم أُحلنا إليه ولم يستقبلنا: نعود إلى العنوان العامّ */
    if (!this.up && !moved) this.host = null;
    this.opening = null;
    clearTimeout(this.helloTimer);
    clearInterval(this.beat);
    if (this.up) this.downAt = Date.now();
    this.up = false;
    try { this.ws?.close(); } catch { /* مغلق أصلاً */ }
    this.ws = null;
    const w = [...this.waiting.values()];
    this.waiting.clear();
    for (const f of w) f(null);
    for (const l of this.listens.values()) l.ready = false;
    if (this.closed) return;
    if (moved) return void this.open();
    this.fails++;
    this.retry = setTimeout(() => this.open(), Math.min(500 * 2 ** Math.min(this.fails, 6), 20_000) * (0.5 + Math.random() / 2));
  }

  close() {
    this.closed = true;
    clearTimeout(this.retry);
    for (const l of this.listens.values()) clearTimeout(l.timer);
    this.listens.clear(); this.byTag.clear();
    if (this.opening) this.lost(this.opening);
  }

  send(a, b, done) {
    const r = this.next++;
    if (done) this.waiting.set(r, done);
    sendText(this.ws, JSON.stringify({ t: "d", d: { r, a, b } }));
  }

  /** أوّل من يدخل بعد سكون ينتظر الاتّصال بدل أن يُردّ */
  comes(ms = 8000) {
    return new Promise((resolve) => {
      const done = () => { clearTimeout(t); this.risen.delete(done); resolve(); };
      const t = setTimeout(done, ms);
      this.risen.add(done);
    });
  }

  /** طلب بجواب؛ null إن انقطع الاتّصال أو تأخّر الجواب */
  async ask(a, b) {
    if (!this.up) await this.comes();
    return new Promise((resolve) => {
      if (!this.up) return resolve(null);
      const mine = this.opening;
      const t = setTimeout(() => { resolve(null); this.lost(mine); }, REPLY);
      this.send(a, b, (v) => { clearTimeout(t); resolve(v); });
    });
  }

  message(m, mine) {
    if (m.t === "c") {
      const { t, d } = m.d;
      if (t === "h") return this.hello();
      /* الخادم العامّ يحيل إلى الخادم الذي فيه قاعدتنا، ويُتذكّر لما بعد */
      if (t === "r" && FIREBASE.test(String(d)) && this.moves++ < 5) { this.host = String(d); return this.lost(mine, true); }
      if (t === "s" || t === "r") { this.note(`${t} ${String(d).slice(0, 200)}`); this.host = null; this.lost(mine); }
      return;
    }
    const d = m.d;
    if ("r" in d) { const f = this.waiting.get(d.r); this.waiting.delete(d.r); f?.(d.b); return; }
    if (d.a === "d" || d.a === "m") this.data(d.b, d.a === "m");
    else if (d.a === "c") this.revoked(d.b);
    else if (d.a === "ac") { this.note("auth revoked"); this.lost(mine); }
  }

  hello() {
    clearTimeout(this.helloTimer);
    this.up = true;
    const mine = this.opening;
    /* سرّ القاعدة يُقدَّم بـauth؛ أمّا gauth فلرموز Google، وبها يقبل المحاكي «owner» */
    this.send(this.signIn, { cred: this.secret }, (v) => {
      if (v && v.s !== "ok") { this.note(`auth ${v.s}`); this.lost(mine); }
      else if (v) { this.fails = 0; this.moves = 0; }
    });
    this.beat = setInterval(() => {
      if (Date.now() - this.heard < 25_000) { try { this.ws.send("0"); } catch { this.lost(mine); } }
      else void this.ask("s", { c: {} });       // صمت طويل: هل ما زال حيّاً؟
    }, 20_000);
    for (const l of this.listens.values()) this.subscribe(l);
    for (const f of [...this.risen]) f();
  }

  /** ما كُتب قبل هذه اللحظة وصل من Firebase إلى هنا */
  settled() {
    return (this.settling ??= Promise.resolve().then(() => { this.settling = null; return this.ask("s", { c: {} }); }));
  }

  /* ── الاستماع ── */
  listen(path, q, id) {
    const key = id ? `${path.join("/")}|${id}` : path.join("/");
    let l = this.listens.get(key);
    if (l) { l.leaving = false; return l; }
    l = { key, path, q: id ? q : null, tag: id ? this.tag++ : undefined, data: null, ready: false, subs: new Set(), timer: null };
    this.listens.set(key, l);
    if (l.tag) this.byTag.set(l.tag, l);
    if (this.up) this.subscribe(l);
    return l;
  }

  subscribe(l) {
    const mine = this.opening;
    /* البصمة الفارغة تعني «لا شيء عندي»: إن كان المسار فارغاً فلن يُرسَل شيء */
    l.data = null;
    const b = { p: "/" + l.path.join("/"), h: "" };
    if (l.tag) { b.q = l.q; b.t = l.tag; }
    this.send("q", b, (v) => {
      if (!v || this.opening !== mine || this.listens.get(l.key) !== l) return;
      if (v.s !== "ok") {
        this.forget(l);
        for (const s of [...l.subs]) s.fail(v.s, v.d);
        return;
      }
      l.ready = true;
      l.onReady?.();
      for (const s of [...l.subs]) s.start();
    });
  }

  forget(l) {
    clearTimeout(l.timer);
    if (this.listens.get(l.key) === l) this.listens.delete(l.key);
    if (l.tag) this.byTag.delete(l.tag);
  }

  stop(l) {
    if (this.listens.get(l.key) !== l) return;
    this.forget(l);
    if (!this.up) return;
    const b = { p: "/" + l.path.join("/") };
    if (l.tag) { b.q = l.q; b.t = l.tag; }
    this.send("n", b);
  }

  /** المستمع الذي يغطّي هذا المسار: هو نفسه أو ما فوقه */
  covering(path) {
    for (let n = path.length; n >= 0; n--) {
      const l = this.listens.get(path.slice(0, n).join("/"));
      if (l && !l.leaving) return l;
    }
    return null;
  }

  join(sub) {
    let l = sub.id ? this.listens.get(`${sub.path.join("/")}|${sub.id}`) : this.covering(sub.path);
    l ??= this.listen(sub.path, sub.q, sub.id);
    this.enter(sub, l);
    if (l.ready) sub.start();
  }

  enter(sub, l) {
    clearTimeout(l.timer);
    l.timer = null;
    l.subs.add(sub);
    sub.at = l;
  }

  leave(sub) {
    const l = sub.at;
    if (!l) return;
    sub.at = null;
    l.subs.delete(sub);
    this.review(l);
  }

  /** لا أحد يحتاج إلى هذا المستمع كاملاً؟ يُغلق بعد مهلة، ومن بقي تحته ينتقل إلى مستمع على قدره */
  review(l) {
    if (l.timer || l.leaving || this.listens.get(l.key) !== l) return;
    if ([...l.subs].some((s) => s.path.length === l.path.length)) return;
    l.timer = setTimeout(() => {
      l.timer = null;
      if ([...l.subs].some((s) => s.path.length === l.path.length)) return;
      if (!l.subs.size) return this.stop(l);
      this.split(l);
    }, LINGER);
  }

  split(l) {
    l.leaving = true;             // من يأتي الآن لا يدخل من هنا
    const made = new Set();
    const move = () => {
      if (!l.leaving) { for (const x of made) if (!x.subs.size) this.review(x); return; }
      for (const s of [...l.subs]) {
        const to = this.covering(s.path) ?? this.listen(s.path, null, "");
        made.add(to);
        if (!to.ready) { const was = to.onReady; to.onReady = () => { to.onReady = null; was?.(); move(); }; continue; }
        l.subs.delete(s);
        this.enter(s, to);
      }
      if (!l.subs.size) this.stop(l);
    };
    move();
  }

  /* ── التغييرات ── */
  data({ p, d, t }, isMerge) {
    const path = cut(p);
    if (t !== undefined) {
      const l = this.byTag.get(t);
      if (l) this.change(l, path, d, isMerge);
      return;
    }
    for (const l of [...this.listens.values()]) {
      if (l.tag) continue;
      if (isPrefix(l.path, path)) this.change(l, path, d, isMerge);
      else if (isPrefix(path, l.path)) {
        /* تغيير فوق المسار: ما يخصّ هذا المستمع منه وحده */
        const rest = l.path.slice(path.length);
        if (!isMerge) { this.change(l, l.path, at(clean(d), rest), false); continue; }
        for (const [k, v] of Object.entries(d ?? {})) {
          const kp = cut(k);
          if (isPrefix(kp, rest)) this.change(l, l.path, at(clean(v), rest.slice(kp.length)), false);
          else if (isPrefix(rest, kp)) this.change(l, [...path, ...kp], v, false);
        }
      }
    }
  }

  change(l, path, d, isMerge) {
    const rel = path.slice(l.path.length);
    l.data = isMerge ? merge(l.data, rel, d) : put(l.data, rel, d);
    /* الخادم لا يُخبر بما خرج من حدّ الاستعلام، فيُقصّ هنا كما تقصّه المكتبة:
       ما بقي منه قديم، ويعود خطأً حين يفرغ له مكان */
    if (l.q) l.data = window_(l.data, l.q);
    if (!l.ready) return;         // البداية تصل كاملة عند الجاهزية
    const p = path.join("/");
    let same = null;              // النصّ نفسه لكلّ من يستمع: يُكتب مرّة
    for (const s of l.subs) {
      if (!s.live) continue;
      if (isPrefix(s.path, path)) {
        if (s.tag !== undefined) s.push(isMerge ? "m" : "d", p, d);
        else s.raw((same ??= JSON.stringify({ t: "d", d: { a: isMerge ? "m" : "d", b: { p, d } } })));
      } else if (isPrefix(path, s.path)) {
        const rest = s.path.slice(path.length);
        if (isMerge && !Object.keys(d ?? {}).some((k) => { const kp = cut(k); return isPrefix(kp, rest) || isPrefix(rest, kp); })) continue;
        s.push("d", s.path.join("/"), at(l.data, s.path.slice(l.path.length)));
      }
    }
  }

  revoked({ p, q }) {
    for (const l of [...this.listens.values()]) {
      if (l.path.join("/") !== cut(p).join("/") || Boolean(l.tag) !== Boolean(q)) continue;
      this.forget(l);
      for (const s of [...l.subs]) s.fail("permission_denied", "");
    }
  }

  touches(path) {
    for (const l of this.listens.values()) if (isPrefix(l.path, path) || isPrefix(path, l.path)) return true;
    return false;
  }

  /** قراءة لمرّة: من النسخة الحيّة إن وُجدت، وإلّا فطلب واحد لكلّ من يسأل معاً */
  get(path, q, id) {
    const live = id ? this.listens.get(`${path.join("/")}|${id}`) : this.covering(path);
    if (live?.ready) return Promise.resolve({ s: "ok", live });
    const key = `${path.join("/")}|${id}`;
    this.gets ??= new Map();
    let g = this.gets.get(key);
    if (!g) {
      g = this.ask("g", { p: "/" + path.join("/"), q: id ? q : {} }).finally(() => this.gets.delete(key));
      this.gets.set(key, g);
    }
    return g;
  }
}
