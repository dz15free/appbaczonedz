/* صور الحسابات والمنشورات على R2: قاعدة وهمية (REST ببصمات) ومخزن في الذاكرة.
   node media-test.mjs */
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { build } from "esbuild";
import { media } from "./media.mjs";

let bad = 0, n = 0;
const ok = (name, v) => { n++; if (!v) { bad++; console.log("✘", name); } };

/* ── قاعدة وهمية ── */
let tree = {}, gets = [], beforePut = null, down = false;
const at = (p) => p.split("/").filter(Boolean).reduce((o, k) => o?.[k], tree) ?? null;
const put = (p, v) => { const k = p.split("/").filter(Boolean), last = k.pop(); let o = tree; for (const x of k) o = o[x] ??= {}; if (v === null) delete o[last]; else o[last] = v; };
const tag = (v) => createHash("md5").update(JSON.stringify(v)).digest("base64");
const srv = http.createServer((q, s) => {
  const u = new URL(q.url, "http://x"), p = decodeURIComponent(u.pathname).replace(/\.json$/, "");
  let body = ""; q.on("data", (c) => (body += c)).on("end", () => {
    if (down) { s.writeHead(500); return s.end("{}"); }
    if (q.method === "GET") {
      gets.push(p); let v = at(p);
      if (u.searchParams.get("shallow")) v = v && Object.fromEntries(Object.keys(v).map((k) => [k, true]));
      s.writeHead(200, q.headers["x-firebase-etag"] ? { etag: tag(v) } : {}); return s.end(JSON.stringify(v));
    }
    if (q.method === "PUT") {
      beforePut?.(p); const want = q.headers["if-match"];
      if (want && want !== tag(at(p))) { s.writeHead(412); return s.end("{}"); }
      put(p, JSON.parse(body)); s.writeHead(200); return s.end(body);
    }
    for (const [k, v] of Object.entries(JSON.parse(body))) put(`${p}/${k}`, v);
    s.writeHead(200); s.end("{}");
  });
});
await new Promise((r) => srv.listen(0, r));

/* ── مخزن وهمي ── */
const store = new Map(); let r2down = false;
const bucket = {
  async get(k) { if (r2down) throw new Error("r2"); const o = store.get(k); return o ? { ...o, size: o.b.length, body: o.b, text: async () => o.b.toString(), arrayBuffer: async () => new Uint8Array(o.b).buffer } : null; },
  async put(k, v, o) { if (r2down) throw new Error("r2"); store.set(k, { b: Buffer.from(v), uploaded: new Date(), ...o }); },
  async list({ prefix, cursor, limit }) { const all = [...store].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, uploaded: o.uploaded })).sort((a, b) => (a.key < b.key ? -1 : 1)); const i = Number(cursor ?? 0), cut = Math.min(limit, 2); return { objects: all.slice(i, i + cut), truncated: i + cut < all.length, cursor: String(i + cut) }; },
  async delete(ks) { ks.forEach((k) => store.delete(k)); },
};
globalThis.__env = { MEDIA_BUCKET: bucket };

/* ── الشيفرة الحقيقية ── */
process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL = `http://127.0.0.1:${srv.address().port}`;
process.env.FIREBASE_DB_SECRET = "s"; process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "k";
const load = async (entry) => {
  const r = await build({
    entryPoints: [entry], bundle: true, write: false, platform: "node", format: "cjs", logLevel: "error",
    plugins: [{ name: "a", setup(b) {
      b.onResolve({ filter: /^server-only$/ }, () => ({ path: "e", namespace: "e" }));
      b.onResolve({ filter: /^@opennextjs\/cloudflare$/ }, () => ({ path: "c", namespace: "e" }));
      b.onResolve({ filter: /^next\/cache$/ }, () => ({ path: "n", namespace: "e" }));
      b.onResolve({ filter: /^next\/server$/ }, () => ({ path: "e", namespace: "e" }));
      b.onLoad({ filter: /.*/, namespace: "e" }, (a) => ({ contents: a.path === "n" ? "export const unstable_cache=(f)=>f" : a.path === "c" ? "export const getCloudflareContext=()=>({env:globalThis.__env})" : "" }));
      b.onResolve({ filter: /^@\// }, (a) => { const p = path.resolve("src", a.path.slice(2)); return { path: [".ts", ".tsx"].map((x) => p + x).find(fs.existsSync) }; });
    } }],
  });
  const m = { exports: {} }; new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, createRequire(import.meta.url)); return m.exports;
};
const M = await load("src/lib/storage/media.ts");
const people = await load("src/app/api/people/[action]/route.ts");
const att = await load("src/app/api/community/attachment/[id]/route.ts");

const jpg = (c, size = 400) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, c)]);
const data = (b, t = "jpeg") => `data:image/${t};base64,${b.toString("base64")}`;
const env = { MEDIA_BUCKET: bucket };
const open = (url, o) => media(new Request(url, o), env);

/* 1. ما يُقبل وما يُرفض */
ok("jpeg مقبول", M.parseAvatar(data(jpg(1))));
for (const [name, v] of Object.entries({
  "svg": data(Buffer.from("<svg onload=alert(1)>".repeat(20)), "svg+xml"), "html": "data:text/html;base64," + "PHNj".repeat(50),
  "نوع كاذب": data(Buffer.alloc(400, 60)), "رابط": "https://x.dz/a.jpg", "فارغ": "", "null": null, "ضخم": data(jpg(1, 400_000)), "قصير": data(jpg(1, 5)),
})) ok("مرفوض: " + name, M.parseAvatar(v) === null);

/* 2. النقل */
const A = data(jpg(1)), B = data(jpg(2)), C = data(jpg(3));
tree = { users: { a: { name: "أ", avatarUrl: A, points: 5 }, b: { name: "ب", avatarUrl: B }, c: { name: "ج" }, g: { name: "ق", avatarUrl: "https://lh3.google/x" }, bad: { name: "س", avatarUrl: "data:image/svg+xml;base64,AAAA" } } };
beforePut = (p) => { if (p === "/users/b/avatarUrl") { tree.users.b.avatarUrl = C; beforePut = null; } };
let r = await M.moveAvatars(bucket);
ok("نُقلت أ وحدها", r.moved === 1 && r.failed === 0 && r.skipped === 2);
const link = tree.users.a.avatarUrl;
ok("رابط يقبله التطبيق", link.startsWith("https://baczone.app/media/a/a/"));
ok("بقيّة السجلّ كما هي", tree.users.a.name === "أ" && tree.users.a.points === 5);
ok("من بدّل صورته في اللحظة نفسها لا تعود القديمة", tree.users.b.avatarUrl === C);
ok("رابط خارجي لا يُمسّ", tree.users.g.avatarUrl === "https://lh3.google/x");
ok("صورة غير مفهومة تبقى", tree.users.bad.avatarUrl.startsWith("data:image/svg"));
r = await M.moveAvatars(bucket);
ok("المرّة الثانية تنقل ب", r.moved === 1 && tree.users.b.avatarUrl.startsWith("https://"));
r = await M.moveAvatars(bucket); ok("لا عمل بعدها", r.moved === 0 && r.failed === 0);

/* 3. الصورة تُقرأ بلا نقص */
let q = await open(link);
ok("200 ونوعها", q.status === 200 && q.headers.get("content-type") === "image/jpeg" && /immutable/.test(q.headers.get("cache-control")));
ok("البايتات نفسها", Buffer.from(await q.arrayBuffer()).equals(jpg(1)));
ok("304", (await open(link, { headers: { "if-none-match": q.headers.get("etag") } })).status === 304);
ok("مفقودة 404 بلا حفظ", await open(link.slice(0, -1) + (link.endsWith("0") ? "1" : "0")).then((x) => x.status === 404 && x.headers.get("cache-control") === "no-store"));
for (const p of ["a/../b", "a/x", "a", "%2e%2e/x", ""]) ok("مسار غريب: " + p, (await open("https://baczone.app/media/a/" + p))?.status !== 200);
ok("غير الصور يمرّ للموقع", (await media(new Request("https://baczone.app/media"), env)) === null && (await media(new Request("https://baczone.app/"), env)) === null);
ok("POST مرفوض", (await open(link, { method: "POST" })).status === 405);
ok("نصّاً كما كانت", (await M.avatarAsData(bucket, link)) === A);

/* 3ب. فيديو الشرح مقطّعاً كما يطلبه Safari */
{
  const film = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251));
  const vb = {
    async head(k) { return k === "guide/pay.mp4" ? { size: film.length } : null; },
    async get(k, o) {
      if (k !== "guide/pay.mp4") return null;
      const g = o?.range, a = !g ? 0 : g.suffix ? Math.max(0, film.length - g.suffix) : g.offset, z = !g || g.suffix || !g.length ? film.length : Math.min(film.length, a + g.length);
      return { size: film.length, body: film.subarray(a, z) };
    },
  };
  const see = (range, name = "pay.mp4", method = "GET") => media(new Request("https://baczone.app/media/v/" + name, { method, headers: range ? { range } : {} }), { MEDIA_BUCKET: vb });
  for (const [range, status, a, z] of [["", 200, 0, 1000], ["bytes=0-1", 206, 0, 2], ["bytes=0-", 206, 0, 1000], ["bytes=500-599", 206, 500, 600], ["bytes=990-5000", 206, 990, 1000], ["bytes=-10", 206, 990, 1000], ["bytes=-5000", 206, 0, 1000]]) {
    const x = await see(range), b = Buffer.from(await x.arrayBuffer());
    ok("فيديو " + (range || "كامل"), x.status === status && b.equals(film.subarray(a, z)) && x.headers.get("content-length") === String(z - a)
      && x.headers.get("content-range") === (range ? `bytes ${a}-${z - 1}/1000` : null) && x.headers.get("content-type") === "video/mp4");
  }
  ok("خارج الملفّ 416", (await see("bytes=1000-")).status === 416);
  ok("مقطع معكوس: كاملاً", (await see("bytes=9-3")).status === 200);
  ok("فيديو غير موجود 404", (await see("", "x.mp4")).status === 404 && (await see("bytes=0-1", "x.mp4")).status === 404);
  ok("اسم غريب لا يصل إلى المخزن", (await see("", "../avatars/x.mp4"))?.status !== 200 && (await see("", "PAY.mp4"))?.status !== 200);
  ok("HEAD بلا جسم", (await see("", "pay.mp4", "HEAD")).headers.get("content-length") === "1000");
}

/* 4. ما لم يعد لأحد */
const days = (d) => new Date(Date.now() - d * 864e5);
const key = M.avatarKeyOf(link), old = "avatars/a/aaaaaaaa-" + "0".repeat(32), fresh = "avatars/a/bbbbbbbb-" + "1".repeat(32), gone = "avatars/zz/aaaaaaaa-" + "0".repeat(32);
store.set(old, { b: jpg(9), uploaded: days(11) }); store.set(fresh, { b: jpg(9), uploaded: days(5) }); store.set(gone, { b: jpg(9), uploaded: days(1) }); store.set("rooms/x", { b: jpg(9), uploaded: days(99) });
store.get(key).uploaded = days(400);
const users = tree.users; tree.users = null; await M.moveAvatars(bucket); ok("بلا قائمة حسابات لا يُحذف شيء", store.has(old) && store.has(gone)); tree.users = users;
down = true; await M.moveAvatars(bucket).catch(() => {}); ok("عند عطل القاعدة لا يُحذف شيء", store.has(old)); down = false;
await M.moveAvatars(bucket);
ok("القديمة وصورة الحساب المحذوف تُحذفان", !store.has(old) && !store.has(gone));
ok("الحديثة والحيّة وملفّات الغرف تبقى", store.has(fresh) && store.has(key) && store.has("rooms/x"));
r2down = true; tree.users.c.avatarUrl = A; r = await M.moveAvatars(bucket).catch(() => ({ failed: 1 })); ok("عطل المخزن: الصورة تبقى نصّاً", tree.users.c.avatarUrl === A); r2down = false;

/* 5. المسارات، بهويّة وهمية */
const real = globalThis.fetch;
globalThis.fetch = (u, o) => (String(u).includes("identitytoolkit")
  ? Promise.resolve(((t) => Response.json(t.startsWith("tok-") ? { users: [{ localId: t.slice(4) }] } : {}, { status: t.startsWith("tok-") ? 200 : 400 }))(JSON.parse(o.body).idToken)) : real(u, o));
const call = (mod, m, url, { as, ua, body, params }) => {
  const q = new Request("https://baczone.app" + url, { method: m, headers: { ...(as ? { authorization: "Bearer tok-" + as } : {}), ...(ua ? { "user-agent": ua } : {}) }, body: body && JSON.stringify(body) });
  Object.defineProperty(q, "nextUrl", { value: new URL(q.url) }); return mod[m](q, { params: Promise.resolve(params) });
};
const P = { action: "avatar" };
ok("بلا دخول 401", (await call(people, "GET", "/x?uid=a", { params: P })).status === 401 && (await call(people, "POST", "/x", { params: P, body: { dataUrl: A } })).status === 401);
q = await call(people, "GET", "/x?uid=a", { as: "c", params: P });
ok("المتصفّح يأخذ الرابط", (await q.json()).url === link && !q.headers.get("vary"));
ok("التطبيق يأخذ الصورة نفسها", (await (await call(people, "GET", "/x?uid=a", { as: "c", ua: "Dart/3.5 (dart:io)", params: P })).json()).url === A);
r2down = true; ok("التطبيق عند عطل المخزن: الرابط", (await (await call(people, "GET", "/x?uid=a", { as: "c", ua: "Dart/3.5 (dart:io)", params: P })).json()).url === link); r2down = false;
q = await call(people, "POST", "/x", { as: "c", params: P, body: { dataUrl: B } });
ok("صورة جديدة من الموقع", q.status === 200 && tree.users.c.avatarUrl === (await q.json()).url && (await M.avatarAsData(bucket, tree.users.c.avatarUrl)) === B);
ok("صورة غير صالحة 400 ولا تغيير", (await call(people, "POST", "/x", { as: "c", params: P, body: { dataUrl: "data:text/html;base64,AAAA" } })).status === 400 && tree.users.c.avatarUrl.startsWith("https://"));
ok("حساب محذوف لا يُبعث", (await call(people, "POST", "/x", { as: "ghost", params: P, body: { dataUrl: B } })).status === 404 && !tree.users.ghost);

/* 6. مرفقات المنشورات */
tree.community = { postAttachments: { p1: A, p2: "data:application/pdf;base64,JVBERi0=" } };
const get = (id, as = "c") => call(att, "GET", "/x", { as, params: { id } });
ok("مرفق بلا دخول 401", (await get("p1", "")).status === 401);
ok("أوّل قراءة من القاعدة", (await (await get("p1")).text()) === A);
gets = []; ok("ثمّ من R2 وحده", (await (await get("p1")).text()) === A && !gets.some((p) => p.includes("postAttachments")));
ok("غير موجود 404", (await get("nope")).status === 404);
ok("معرّف خبيث 400", (await get("../users")).status === 400 && (await get("a.b")).status === 400);
r2down = true; ok("عطل R2: من القاعدة", (await (await get("p1")).text()) === A); r2down = false;
await get("p2"); await M.dropPostMedia(["community/posts/x", "community/postAttachments/p1"]);
ok("الحذف يشمل نسخة R2", !store.has("post-media/p1") && store.has("post-media/p2"));
delete tree.community.postAttachments.p2; tree.community.postAttachments.p3 = A;
await M.sweepPostMedia(bucket); ok("التنظيف اليوميّ", !store.has("post-media/p2"));
store.set("post-media/p3", { b: Buffer.from("x"), uploaded: days(1) }); tree.community.postAttachments = null; await M.sweepPostMedia(bucket); ok("قائمة فارغة لا تحذف", store.has("post-media/p3"));
await M.dropAvatars(bucket, "a"); ok("حذف الحساب يحذف صوره وحدها", ![...store.keys()].some((k) => k.startsWith("avatars/a/")) && [...store.keys()].some((k) => k.startsWith("avatars/c/")));

console.log(bad ? `✘ ${bad} من ${n}` : `✔ ${n}/${n}`);
srv.close(); process.exit(bad ? 1 : 0);
