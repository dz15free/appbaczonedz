/* رجوع: يعيد صور الحسابات من R2 إلى القاعدة نصّاً كما كانت.
     node scripts/avatars-rollback.mjs            عدّ فقط
     node scripts/avatars-rollback.mjs --write    يكتب
   ⚠️ قبل الرجوع إلى نسخة من الموقع أقدم من media.mjs: تلك لا تعرف ‎/media/a/.
   يقرأ .env.production و.dev.vars من المجلّد الحالي. */
import fs from "node:fs";
const env = {};
for (const f of [".env.production", ".dev.vars"]) if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
  const m = /^([A-Z_0-9]+)=(.+)$/.exec(l); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const DB = (process.env.BZ_DB || env.NEXT_PUBLIC_FIREBASE_DATABASE_URL).replace(/\/+$/, ""), write = process.argv.includes("--write");
const url = (p) => `${DB}/${p}.json?auth=${encodeURIComponent(env.FIREBASE_DB_SECRET ?? "")}`;
const users = await (await fetch(url("users"))).json();
let ok = 0, bad = 0;
for (const [uid, u] of Object.entries(users ?? {})) {
  const link = u?.avatarUrl;
  if (typeof link !== "string" || !link.startsWith("https://baczone.app/media/a/")) continue;
  const r = await fetch(link).catch(() => null);
  if (!r?.ok) { bad++; continue; }
  if (write) {
    const data = `data:${r.headers.get("content-type")};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
    const p = `users/${uid}/avatarUrl`, now = await fetch(url(p), { headers: { "X-Firebase-ETag": "true" } });
    if ((await now.json()) !== link) continue;
    const w = await fetch(url(p), { method: "PUT", headers: { "if-match": now.headers.get("etag") }, body: JSON.stringify(data) });
    if (!w.ok) { bad++; continue; }
  }
  ok++;
}
console.log(`${write ? "أُعيدت" : "جاهزة للرجوع"}: ${ok}، تعذّرت: ${bad}`);
