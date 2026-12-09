/* ════════════════════════════════════════════════════════════
   يضع سرَّي الدخول الموحّد (التطبيق ← الموقع) في Cloudflare من ملفّ
   حساب الخدمة الذي تنزّله من Firebase، دون أن يظهر المفتاح على الشاشة.

     node scripts/set-firebase-sa-secrets.mjs "C:\Users\...\Downloads\studylinkchatapp-xxxx.json"

   بعد نجاحه احذف ملفّ JSON من جهازك: Cloudflare يحتفظ بنسخته المشفّرة.
   ════════════════════════════════════════════════════════════ */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const file = process.argv[2];
if (!file) {
  console.error("اكتب مسار ملفّ JSON بعد اسم السكربت.");
  process.exit(1);
}

let sa;
try {
  sa = JSON.parse(readFileSync(file, "utf8"));
} catch {
  console.error("تعذّرت قراءة الملفّ. تأكّد من المسار وأنّه ملفّ JSON من Firebase.");
  process.exit(1);
}

if (sa.type !== "service_account" || !sa.client_email || !sa.private_key) {
  console.error("هذا ليس ملفّ حساب خدمة (service account) من Firebase.");
  process.exit(1);
}
if (sa.project_id !== "studylinkchatapp") {
  console.error(`الملفّ لمشروع آخر (${sa.project_id}). المطلوب: studylinkchatapp.`);
  process.exit(1);
}

function put(name, value) {
  const r = spawnSync("npx", ["wrangler", "secret", "put", name], {
    input: value,
    stdio: ["pipe", "inherit", "inherit"],
    shell: process.platform === "win32",
  });
  if (r.status !== 0) {
    console.error(`فشل وضع ${name}.`);
    process.exit(r.status ?? 1);
  }
  console.log(`✓ ${name}`);
}

put("FIREBASE_SA_CLIENT_EMAIL", sa.client_email);
put("FIREBASE_SA_PRIVATE_KEY", sa.private_key);
console.log("تمّ. احذف ملفّ JSON الآن، ثمّ جرّب فتح غرفة من التطبيق.");
