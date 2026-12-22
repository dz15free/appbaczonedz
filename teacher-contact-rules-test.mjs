import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { get, ref, set } from "firebase/database";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

/* وسائل تواصل الأستاذ: ما يكتبه الموقع يُقبل، ومن يراها كما اختار الأستاذ.
   `OLD_RULES=1` يفحص القواعد المنشورة قبل هذا التغيير: الحفظ يجب أن ينجح
   معها أيضاً، فلا يتعطّل الموقع حتى تُنشر الجديدة. */
const old = process.env.OLD_RULES === "1";
const rules = old
  ? execFileSync("git", ["show", "d3ab299:firebase-rtdb-rules.json"], { encoding: "utf8" })
  : fs.readFileSync("firebase-rtdb-rules.json", "utf8");
const env = await initializeTestEnvironment({
  projectId: "baczone-teacher-contact-test", database: { host: "127.0.0.1", port: 9000, rules },
});
const db = (uid) => env.authenticatedContext(uid).database();
await env.withSecurityRulesDisabled((c) => set(ref(c.database(), "users"), {
  T: { role: "teacher", name: "ت" }, T2: { role: "teacher", name: "ت2" }, S: { name: "تلميذ بلا حقل دور" }, A: { role: "admin", name: "أ" },
}));
let bad = 0;
const step = async (name, p) => { try { await p; console.log("✔", name); } catch (e) { bad++; console.log("✘", name, String(e).slice(0, 160)); } };
const path = "teacherContact/T";
const save = (audience) => set(ref(db("T"), path), {
  visibility: audience === "admin" ? "private" : "public", audience, phone: "0555123456",
  links: [{ label: "telegram", url: "https://t.me/x" }], updatedAt: 1,
});
const read = (uid) => get(ref(db(uid), path));

await step("الأستاذ يحفظ: الإدارة فقط", assertSucceeds(save("admin")));
await step("الإدارة تقرأ", assertSucceeds(read("A")));
await step("التلميذ لا يقرأ", assertFails(read("S")));
await step("الأستاذ يحفظ: التلاميذ", assertSucceeds(save("students")));
await step("التلميذ يقرأ", assertSucceeds(read("S")));
if (!old) await step("أستاذ آخر لا يقرأ", assertFails(read("T2")));
await step("الأستاذ يحفظ: الجميع", assertSucceeds(save("all")));
await step("أستاذ آخر يقرأ", assertSucceeds(read("T2")));
await step("غيره لا يكتب مكانه", assertFails(set(ref(db("S"), path), { visibility: "public" })));
if (old) await step("السبب القديم: visibility=students يُرفض", assertFails(set(ref(db("T"), path), { visibility: "students" })));
await env.cleanup();
process.exit(bad ? 1 : 0);
