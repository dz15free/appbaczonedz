import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { get, ref, set, remove } from "firebase/database";
import fs from "node:fs";

/* نبذة ما قبل الشراء: يقرؤها كلّ مسجَّل، ولا يكتبها إلّا صاحب المحتوى والأدمن،
   ولا يدخلها رابط (وإلّا تسرّب الملفّ المدفوع منها). */
const env = await initializeTestEnvironment({
  projectId: "baczone-paid-preview-test",
  database: { host: "127.0.0.1", port: 9000, rules: fs.readFileSync("firebase-rtdb-rules.json", "utf8") },
});
const db = (uid) => (uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database());
let bad = 0;
const step = async (name, fn) => {
  try { await fn(); console.log("✔", name); } catch (e) { bad++; console.log("✘", name, String(e).slice(0, 160)); }
};
await env.withSecurityRulesDisabled(async (c) => {
  await set(ref(c.database(), "users"), { T: { role: "teacher" }, X: { role: "teacher" }, S: { role: "student" }, A: { role: "admin" } });
  await set(ref(c.database(), "library/L1"), { title: "م", fileUrl: "", uploaderId: "T", isPaid: true, price: 200 });
  await set(ref(c.database(), "rooms/R1"), { name: "غ", type: "public", ownerId: "T", isPaid: true, price: 500 });
});
const jpg = "data:image/jpeg;base64,AAAA";
const good = { about: "وصف", points: ["أ", "ب"], pages: 24, images: [jpg, jpg], updatedAt: 1 };
const L = "paidPreview/library/L1", R = "paidPreview/room/R1";
await step("صاحب الملخّص يكتب نبذته", () => assertSucceeds(set(ref(db("T"), L), good)));
await step("صاحب الغرفة يكتب نبذتها", () => assertSucceeds(set(ref(db("T"), R), { about: "وصف", updatedAt: 1 })));
await step("الأدمن يكتب نبذة غيره", () => assertSucceeds(set(ref(db("A"), R), good)));
await step("التلميذ يقرأ النبذة", () => assertSucceeds(get(ref(db("S"), L))));
await step("🔒 الزائر لا يقرأ", () => assertFails(get(ref(db(null), L))));
await step("🔒 لا سرد للنبذات كلّها", () => assertFails(get(ref(db("S"), "paidPreview/library"))));
await step("🔒 أستاذ آخر لا يكتب", () => assertFails(set(ref(db("X"), L), good)));
await step("🔒 التلميذ لا يكتب", () => assertFails(set(ref(db("S"), R), good)));
await step("🔒 لا كتابة لعنصر غير موجود", () => assertFails(set(ref(db("T"), "paidPreview/library/NO"), good)));
await step("🔒 الصورة ليست رابطاً", () => assertFails(set(ref(db("T"), L), { ...good, images: ["https://drive.google.com/x"] })));
await step("🔒 ولا SVG", () => assertFails(set(ref(db("T"), L), { ...good, images: ["data:image/svg+xml;base64,AAAA"] })));
await step("🔒 لا أكثر من 3 صور", () => assertFails(set(ref(db("T"), L), { ...good, images: [jpg, jpg, jpg, jpg] })));
await step("🔒 لا أكثر من 8 نقاط", () => assertFails(set(ref(db("T"), L), { ...good, points: Array(9).fill("ن") })));
await step("🔒 لا حقول أخرى", () => assertFails(set(ref(db("T"), L), { ...good, fileUrl: "https://x" })));
await step("🔒 لا نوع آخر", () => assertFails(set(ref(db("A"), "paidPreview/other/Z"), good)));
await step("🔒 أستاذ آخر لا يحذف", () => assertFails(remove(ref(db("X"), L))));
await env.withSecurityRulesDisabled((c) => remove(ref(c.database(), "library/L1")));
await step("بعد حذف الملخّص تُحذف نبذته", () => assertSucceeds(remove(ref(db("T"), L))));
await env.cleanup();
console.log(bad ? `فشل ${bad}` : "كلّها نجحت");
process.exit(bad ? 1 : 0);
