import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { get, ref, set, update, remove, query, orderByChild, equalTo } from "firebase/database";
import fs from "node:fs";

/* 🔒 اختبار الثغرات الثلاث: سرد الأكواد، سرقة كود غير مستعمل، وقراءة رابط
   ملخّص مدفوع دون شراء — كلّ هجوم يجب أن يفشل، وكلّ استعمال شرعي ينجح. */

const env = await initializeTestEnvironment({
  projectId: "baczone-paid-access-test",
  database: { host: "127.0.0.1", port: 9000, rules: fs.readFileSync("firebase-rtdb-rules.json", "utf8") },
});

const db = (uid) => (uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database());
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(["✔", name]); }
  catch (error) { results.push(["✘", `${name} → ${String(error).slice(0, 180)}`]); }
};

await env.withSecurityRulesDisabled(async (ctx) => {
  await set(ref(ctx.database(), "users"), {
    T: { role: "teacher", name: "أستاذ" },
    S: { role: "student", name: "تلميذ" },
    X: { role: "student", name: "مهاجم" },
    A: { role: "admin", name: "أدمن" },
  });
  await set(ref(ctx.database(), "library/L1"), { title: "ملخّص مدفوع", fileUrl: "", uploaderId: "T", isPaid: true, price: 200 });
  await set(ref(ctx.database(), "library/L2"), { title: "ملخّص قديم", fileUrl: "https://drive/old", uploaderId: "T", isPaid: true, price: 200 });
});

const code = { code: "BZ-AAAA-BBBB", itemType: "library", itemId: "L1", itemTitle: "ملخّص مدفوع", price: 200, commissionPct: 10, ownerId: "T", ownerName: "أستاذ", createdBy: "T", createdAt: 1 };

// ── الأكواد ──
await step("الأستاذ ينشئ كوداً لملخّصه", () => assertSucceeds(set(ref(db("T"), "accessCodes/C1"), code)));
await step("الأستاذ يفهرس كوده", () => assertSucceeds(set(ref(db("T"), "accessCodeLookup/BZ-AAAA-BBBB"), "C1")));
await step("المهاجم لا يفهرس كوداً بمعرّف مزيّف", () => assertFails(set(ref(db("X"), "accessCodeLookup/BZ-FAKE-0000"), "C1")));
await step("🔒 المهاجم لا يسرد كلّ الأكواد", () => assertFails(get(ref(db("X"), "accessCodes"))));
await step("🔒 المهاجم لا يبحث في الأكواد بقيمة الكود", () => assertFails(get(query(ref(db("X"), "accessCodes"), orderByChild("code"), equalTo("BZ-AAAA-BBBB")))));
await step("🔒 المهاجم لا يسرد فهرس الأكواد", () => assertFails(get(ref(db("X"), "accessCodeLookup"))));
await step("🔒 المهاجم لا يتنكّر بأكواد غيره في الاستعلام", () => assertFails(get(query(ref(db("X"), "accessCodes"), orderByChild("createdBy"), equalTo("T")))));
await step("الأستاذ يسرد أكواده (createdBy)", () => assertSucceeds(get(query(ref(db("T"), "accessCodes"), orderByChild("createdBy"), equalTo("T")))));
await step("الأستاذ يسرد أكواد محتواه (ownerId)", () => assertSucceeds(get(query(ref(db("T"), "accessCodes"), orderByChild("ownerId"), equalTo("T")))));
await step("الأدمن يسرد كلّ الأكواد", () => assertSucceeds(get(ref(db("A"), "accessCodes"))));
await step("التلميذ الذي يملك الكود يجده عبر الفهرس", () => assertSucceeds(get(ref(db("S"), "accessCodeLookup/BZ-AAAA-BBBB"))));
await step("التلميذ يقرأ سجلّ الكود بمعرّفه", () => assertSucceeds(get(ref(db("S"), "accessCodes/C1"))));
await step("التلميذ يستبدل الكود", () => assertSucceeds(update(ref(db("S"), "accessCodes/C1"), { redeemedBy: "S", redeemedName: "تلميذ", redeemedAt: 2 })));
await step("التلميذ يمنح نفسه الوصول بالكود", () => assertSucceeds(set(ref(db("S"), "userAccess/S/library/L1"), "C1")));
await step("التلميذ يسجّل إثبات الشراء", () => assertSucceeds(set(ref(db("S"), "purchases/S/library/L1"), "C1")));
await step("🔒 المهاجم لا يستبدل كوداً مستعملاً", () => assertFails(update(ref(db("X"), "accessCodes/C1"), { redeemedBy: "X" })));
await step("🔒 المهاجم لا يمنح نفسه وصولاً بكود غيره", () => assertFails(set(ref(db("X"), "userAccess/X/library/L1"), "C1")));

// ── روابط الملخّصات المدفوعة ──
await step("الأستاذ يحفظ رابط ملخّصه المدفوع", () => assertSucceeds(set(ref(db("T"), "libraryPrivate/L1/fileUrl"), "https://drive/paid")));
await step("🔒 المهاجم لا يكتب رابطاً لملخّص غيره", () => assertFails(set(ref(db("X"), "libraryPrivate/L1/fileUrl"), "https://evil")));
await step("🔒 المهاجم لا يقرأ الرابط المدفوع", () => assertFails(get(ref(db("X"), "libraryPrivate/L1"))));
await step("🔒 المهاجم لا يسرد الروابط المدفوعة", () => assertFails(get(ref(db("X"), "libraryPrivate"))));
await step("المشتري يقرأ الرابط المدفوع", () => assertSucceeds(get(ref(db("S"), "libraryPrivate/L1/fileUrl"))));
await step("الأستاذ يقرأ رابطه", () => assertSucceeds(get(ref(db("T"), "libraryPrivate/L1/fileUrl"))));
await step("الأدمن يقرأ الرابط", () => assertSucceeds(get(ref(db("A"), "libraryPrivate/L1/fileUrl"))));
await step("🔒 لا حقول إضافية في العقدة المحميّة", () => assertFails(set(ref(db("T"), "libraryPrivate/L1/extra"), "x")));
await step("🔒 سجلّ مدفوع جديد لا يقبل رابطاً عامّاً", () => assertFails(set(ref(db("T"), "library/L3"), { title: "جديد", fileUrl: "https://leak", uploaderId: "T", isPaid: true, price: 100 })));
await step("سجلّ مدفوع جديد بلا رابط عامّ يُقبل", () => assertSucceeds(set(ref(db("T"), "library/L3"), { title: "جديد", fileUrl: "", uploaderId: "T", isPaid: true, price: 100 })));
await step("سجلّ مجّاني يحتفظ برابطه", () => assertSucceeds(set(ref(db("T"), "library/L4"), { title: "مجّاني", fileUrl: "https://drive/free", uploaderId: "T" })));
await step("الأدمن ينقل رابطاً قديماً إلى العقدة المحميّة", () => assertSucceeds(set(ref(db("A"), "libraryPrivate/L2/fileUrl"), "https://drive/old")));
await step("الأدمن يمسح الرابط القديم من السجلّ العامّ", () => assertSucceeds(update(ref(db("A"), "library/L2"), { fileUrl: "" })));
await step("حذف الأستاذ لملخّصه ثمّ رابطه", async () => {
  await assertSucceeds(remove(ref(db("T"), "library/L3")));
  await assertSucceeds(remove(ref(db("T"), "libraryPrivate/L3")));
});

await env.cleanup();
for (const [mark, name] of results) console.log(mark, name);
const failed = results.filter(([m]) => m === "✘").length;
console.log(`\n${results.length - failed}/${results.length} نجحت`);
process.exit(failed ? 1 : 0);
