import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { get, ref, set, update, remove, push, increment, serverTimestamp, query, orderByChild, limitToLast, runTransaction } from "firebase/database";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

/* 🔒 القواعد: ما يفعله الموقع والتطبيق يُقبل بترتيبه الحقيقي، وما يفعله
   حساب خبيث يُرفض. `OLD_RULES=1` يفحص القواعد قبل التشديد: الاستعمال العادي
   يجب أن ينجح معها أيضاً (فلا يتعطّل الموقع بين النشرين)، والهجمات تنجح —
   وهو ما يُثبت أنّ الفحص يقيس شيئاً. */
const old = process.env.OLD_RULES === "1";
const rules = old
  ? execFileSync("git", ["show", "427d618:firebase-rtdb-rules.json"], { encoding: "utf8", maxBuffer: 1e8 })
  : fs.readFileSync("firebase-rtdb-rules.json", "utf8");
const env = await initializeTestEnvironment({
  projectId: "baczone-security-test", database: { host: "127.0.0.1", port: 9000, rules },
});
const emails = { S: "s@x.dz", S2: "s2@x.dz", T: "t@x.dz", T2: "t2@x.dz", A: "a@x.dz", X: "x@x.dz", N: "n@x.dz" };
const cache = {};
const db = (uid) => (cache[uid] ??= env.authenticatedContext(uid, { email: emails[uid] }).database());
const R = (uid, p) => ref(db(uid), p);
const seed = (v) => env.withSecurityRulesDisabled((c) => set(ref(c.database(), "/"), v));
const raw = async (p) => { let v; await env.withSecurityRulesDisabled(async (c) => { v = (await get(ref(c.database(), p))).val(); }); return v; };
let bad = 0, n = 0;
const line = (ok, name, e) => { n++; if (!ok) { bad++; console.log("✘", name, e ? String(e).slice(0, 200) : ""); } };
const ok = async (name, f) => { try { await assertSucceeds(f()); line(true, name); } catch (e) { line(false, "يجب أن يُقبل: " + name, e); } };
const no = async (name, f) => {
  if (old) { try { await f(); leaked.push(name); } catch { /* مرفوض أصلاً */ } return; }
  try { await assertFails(f()); line(true, name); } catch (e) { line(false, "يجب أن يُرفض: " + name, e); }
};
const leaked = [];
const reset = () => seed({
  settings: { commissionPct: 15 },
  users: {
    S: { name: "تلميذ", role: "student", points: 40, level: 1, platformBan: false }, S2: { name: "تلميذ2", points: 5 },
    T: { name: "أستاذ", role: "teacher" }, T2: { name: "أستاذ2", role: "teacher" }, A: { name: "إدارة", role: "admin" },
    X: { name: "محظور", role: "student", platformBan: true, banned: true, points: 9 },
  },
  rooms: {
    free: { name: "م", type: "public", ownerId: "S2", messages: { m1: { userId: "S", text: "أ", createdAt: 1 }, m2: { userId: "S2", text: "ب", createdAt: 1 } }, attachments: { a1: "data:x" }, files: { f1: { name: "ف", uploaderId: "S2" } } },
    paid: { name: "د", type: "teacher", ownerId: "T", isPaid: true, price: 500, messages: { m1: { userId: "T", text: "سرّ", createdAt: 1 } } },
  },
  roomLive: { free: { mods: { T2: true } } }, bannedUsers: { free: { X: true } },
  library: { L: { title: "ملخّص", uploaderId: "T", price: 300, isPaid: true, fileUrl: "" } },
  courses: { C: { title: "د", teacherId: "T", price: 900, status: "published", type: "paid", subject: "x" } },
  accessCodes: { K: { code: "BZ-1", itemType: "library", itemId: "L", itemTitle: "ملخّص", price: 300, commissionPct: 15, ownerId: "T", ownerName: "أستاذ", createdBy: "T", createdAt: 1 } },
  community: {
    posts: { P: { authorId: "S", authorName: "ت", text: "س", createdAt: 1, commentCount: 1 }, Q: { authorId: "S2", text: "ق", createdAt: 2 } },
    comments: { P: { c1: { authorId: "S2", text: "ج", createdAt: 1 } } }, postAttachments: { a1: "data:image" },
  },
  notifications: { S: { n1: { type: "x", text: "قديم", createdAt: 1 }, "account-verification": { type: "account_verification", text: "ا", persistent: true, createdAt: 1 } } },
  dms: { S_T: { messages: { d1: { senderId: "T", text: "مرحبا", createdAt: 1 } } } },
  dmThreads: { S: { T: { name: "أستاذ", lastText: "م", lastAt: 1 } } },
  friends: { S: { T2: { name: "ص" } }, T2: { S: { name: "ت" } } },
  groups: { G: { name: "مج", ownerId: "T", createdAt: 1 } }, groupMembers: { G: { T: { name: "أ", role: "admin", joinedAt: 1 }, S2: { name: "ت2", role: "member", joinedAt: 1 } } },
  groupMessages: { G: { g1: { senderId: "T", text: "م", createdAt: 1 } } },
  reports: { r1: { kind: "post", createdAt: 1 } },
  broadcasts: { b1: { text: "بثّ", scope: "site", fromUid: "A", createdAt: 1 } },
  attendance: { T: { S2: { at: 1 } } },
});
const now = () => Date.now();
const notif = (extra = {}) => ({ type: "dm", text: "رسالة", link: "/messages/S?name=%D8%AA", read: false, createdAt: now(), ...extra });
await reset();

/* ══ الاستعمال العادي — بترتيب الموقع والتطبيق ══ */
await ok("تسجيل: الموقع (تلميذ، بالبريد كما في التطبيق 1.1.2)", () => set(R("N", "users/N"), { name: "ج", email: "n@x.dz", role: "student", points: 0, level: 1, platformBan: false, createdAt: now() }));
await ok("تعديل الاسم", () => update(R("N", "users/N"), { name: "جديد", wilaya: "16", track: "math" }));
await ok("نقاط منشور +10", () => runTransaction(R("S", "users/S"), (u) => u && { ...u, points: (u.points || 0) + 10, postCount: 1, level: 1 }));
await ok("رمز الهاتف", () => set(R("S", "users/S/fcm/k"), { t: "tok", at: 1 }));
await ok("الأدمن يحظر", () => update(R("A", "users/S2"), { banned: true, platformBan: true }));
await ok("المحظور تبقى كتابته العادية ممكنة", () => update(R("S2", "users/S2"), { name: "س" }));
await ok("الأدمن يغيّر الدور", () => update(R("A", "users/S2"), { role: "teacher" }));
if (!old) {
  await ok("البريد في مكانه الخاصّ", () => set(R("S", "userPrivate/S/email"), "s@x.dz"));
  await ok("الأدمن يقرأ كلّ البريد", () => get(R("A", "userPrivate")));
  await ok("نقل البريد القديم من لوحة الإدارة", () => update(R("A", "/"), { "userPrivate/N/email": "n@x.dz", "users/N/email": null }));
}
await ok("منشور تلميذ", () => set(R("S", "community/posts/P2"), { authorId: "S", authorName: "ت", text: "س", createdAt: now(), visibility: "public" }));
await ok("منشور أستاذ بشارته", () => set(R("T", "community/posts/P3"), { authorId: "T", text: "س", createdAt: now(), authorRole: "teacher" }));
await ok("منشور تلميذ بشارة student", () => set(R("S", "community/posts/P4"), { authorId: "S", text: "س", createdAt: now(), authorRole: "student" }));
await ok("تعديل منشوري", () => update(R("S", "community/posts/P2"), { text: "ع", editedAt: now() }));
await ok("تثبيت منشوري في ملفّي وإلغاء السابق معاً", () => update(R("S", "community/posts"), { "P/pinnedAt": null, "P2/pinnedAt": now() }));
await ok("الأستاذ يثبّت منشوره", () => update(R("T", "community/posts"), { "P3/pinnedAt": now() }));
await ok("إلغاء تثبيت منشوري", () => update(R("S", "community/posts/P2"), { pinnedAt: null }));
await ok("الإدارة تثبّت للجميع", () => set(R("A", "settings/pinnedPost"), { id: "P2", at: now(), by: "A" }));
await no("تلميذ يثبّت منشور غيره في ملفّه", () => update(R("S", "community/posts"), { "P3/pinnedAt": now() }));
await no("تلميذ يثبّت للجميع", () => set(R("S", "settings/pinnedPost"), { id: "P2", at: now(), by: "S" }));
await no("أستاذ يثبّت للجميع", () => set(R("T", "settings/pinnedPost"), { id: "P3", at: now(), by: "T" }));
await ok("مرفق منشور", () => set(push(R("S", "community/postAttachments")), "data:image/jpeg;base64,xx"));
await ok("تصويت", () => set(R("S2", "community/posts/P/votes/S2"), 1));
await ok("إلغاء تصويت", () => remove(R("S2", "community/posts/P/votes/S2")));
await ok("تعليق", () => set(push(R("S2", "community/comments/P")), { authorId: "S2", authorName: "ت", text: "ج", createdAt: serverTimestamp() }));
await ok("عدّاد التعليقات +1 (الموقع)", () => update(R("S2", "community/posts/P"), { commentCount: increment(1) }));
await ok("عدّاد التعليقات +1 (التطبيق، منشور بلا عدّاد)", () => set(R("S", "community/posts/Q/commentCount"), increment(1)));
await ok("حذف تعليقي", () => remove(R("S2", "community/comments/P/c1")));
await ok("عدّاد −1", () => update(R("S2", "community/posts/P"), { commentCount: increment(-1) }));
await ok("قراءة المنشورات", () => get(query(R("S", "community/posts"), orderByChild("createdAt"), limitToLast(40))));
await ok("قراءة تعليقات منشور", () => get(R("S", "community/comments/P")));
await ok("قراءة مرفق", () => get(R("S", "community/postAttachments/a1")));
await ok("قفل من الأدمن", () => update(R("A", "community/posts/P"), { locked: true }));

await ok("طلب صداقة", () => set(R("S", "friendRequests/S2/S"), { name: "ت", createdAt: now() }));
await ok("إشعار الطلب", () => set(R("S", "notifications/S2/nf"), notif({ type: "friend_request", link: "/community?tab=people" })));
await ok("حفظ معرّفه", () => set(R("S", "sentRequests/S/S2"), { notifId: "nf" }));
await ok("سحب الإشعار", () => remove(R("S", "notifications/S2/nf")));
await ok("إلغاء الطلب", () => remove(R("S", "friendRequests/S2/S")));
await ok("طلب ثانٍ", () => set(R("S", "friendRequests/S2/S"), { name: "ت", createdAt: now() }));
await ok("قبول: عندي (الموقع)", () => update(R("S2", "friends/S2"), { S: { name: "ت" } }));
await ok("قبول: عنده", () => update(R("S2", "friends/S"), { S2: { name: "ت2" } }));
await ok("قبول: حذف الطلب", () => remove(R("S2", "friendRequests/S2/S")));
await ok("حذف الصداقة عندي", () => remove(R("S", "friends/S/S2")));
await ok("حذف الصداقة عنده", () => remove(R("S", "friends/S2/S")));
await ok("طلب للرفض", () => set(R("S", "friendRequests/T/S"), { name: "ت", createdAt: now() }));
await ok("رفض", () => remove(R("T", "friendRequests/T/S")));

await ok("رسالة خاصّة", () => set(push(R("S", "dms/S_T/messages")), { senderId: "S", text: "سلام", createdAt: serverTimestamp() }));
await ok("مرفق خاصّ", () => set(push(R("S", "dms/S_T/attachments")), "data:x"));
await ok("قائمتي (الموقع update)", () => update(R("S", "dmThreads/S"), { T: { name: "أ", lastText: "س", lastAt: now() } }));
await ok("قائمته (الموقع update)", () => update(R("S", "dmThreads/T"), { S: { name: "ت", lastText: "س", lastAt: now() } }));
await ok("قائمته (التطبيق set)", () => set(R("S", "dmThreads/T/S"), { name: "ت", lastText: "س", lastAt: serverTimestamp() }));
await ok("خيط الدفع مع الإدارة", () => update(R("S", "dmThreads/A"), { S_pay: { name: "ت — الدفع", lastText: "س", lastAt: now() } }));
await ok("رسالة الدعم في خيط الدفع", () => set(push(R("S", "dms/A_S_pay/messages")), { senderId: "S", text: "س", createdAt: now() }));
await ok("إشعار رسالة", () => set(push(R("S", "notifications/T")), notif()));
await ok("إشعار بلا رابط", () => set(push(R("S", "notifications/T")), notif({ link: "" })));
await ok("إشعار التأكيد لنفسي", () => set(R("S2", "notifications/S2/account-verification"), { type: "account_verification", text: "أ", link: "/profile#account-security", read: false, persistent: true, createdAt: now() }));
await ok("تعليم المقروء", () => update(R("S", "notifications/S"), { "n1/read": true }));
await ok("مسح إشعاراتي", () => update(R("S", "notifications/S"), { n1: null }));

await ok("بلاغ", () => set(push(R("S", "reports")), { kind: "ai", contentRef: "a/b", contentPreview: "ن".repeat(1200), reporterId: "S", reporterName: "ت", reason: "خ", createdAt: serverTimestamp() }));
await ok("الأدمن يحذف بلاغاً", () => remove(R("A", "reports/r1")));

await ok("مجموعة", () => set(R("S", "groups/G2"), { name: "ج", ownerId: "S", createdAt: now() }));
await ok("مالكها عضو مشرف", () => set(R("S", "groupMembers/G2/S"), { name: "ت", joinedAt: now(), role: "admin" }));
await ok("انضمام", () => set(R("S", "groupMembers/G/S"), { name: "ت", joinedAt: serverTimestamp(), role: "member" }));
await ok("رسالة مجموعة", () => set(push(R("S", "groupMessages/G")), { senderId: "S", senderName: "ت", text: "م", createdAt: now() }));
await ok("مغادرة", () => remove(R("S", "groupMembers/G/S")));
await ok("حذف المجموعة: الرسائل", () => remove(R("T", "groupMessages/G")));
await ok("حذف المجموعة: الملفّات", () => remove(R("T", "groupFiles/G")));
await ok("حذف المجموعة: الأعضاء", () => remove(R("T", "groupMembers/G")));
await ok("حذف المجموعة: هي", () => remove(R("T", "groups/G")));

await ok("إنشاء غرفة أستاذ", () => set(R("T", "rooms/new"), { name: "غ", type: "public", ownerId: "T", ownerName: "أ", ownerRole: "teacher", branches: { all: true }, createdAt: now() }));
await ok("مرآتها", () => set(R("T", "roomsPublic/new"), { name: "غ", type: "public", ownerId: "T", ownerName: "أ", ownerRole: "teacher", branches: { all: true }, createdAt: now() }));
await ok("غرفة تلميذ بلا شارة", () => set(R("S", "rooms/ns"), { name: "غ", type: "public", ownerId: "S", ownerName: "أ", createdAt: now() }));
await ok("جلسة مجدولة", () => set(push(R("T", "scheduledSessions")), { name: "ح", roomId: "new", ownerId: "T", ownerName: "أ", scheduledAt: now(), createdAt: now() }));
await ok("رسالة غرفة مجانية", () => set(push(R("S", "rooms/free/messages")), { userId: "S", userName: "ت", text: "م", type: "text", createdAt: now() }));
await ok("مرفق غرفة", () => set(push(R("S", "rooms/free/attachments")), "data:x"));
await ok("حذف رسالتي", () => remove(R("S", "rooms/free/messages/m1")));
await ok("المشرف يحذف رسالة", () => remove(R("T2", "rooms/free/messages/m2")));
await ok("المالك يضيف ملفّاً", () => set(push(R("S2", "rooms/free/files")), { name: "ف", uploaderId: "S2", uploaderName: "ت", createdAt: now() }));
await ok("المالك يحذف ملفّاً", () => remove(R("S2", "rooms/free/files/f1")));
await ok("المالك يحذف مرفقاً", () => remove(R("S2", "rooms/free/attachments/a1")));
await ok("سؤال مجهول", () => set(push(R("S", "roomLive/free/anonQuestions")), { text: "؟", at: now() }));
await ok("«أُجيب»", async () => { await env.withSecurityRulesDisabled((c) => set(ref(c.database(), "roomLive/free/anonQuestions/q"), { text: "؟", at: 1 })); await update(R("S2", "roomLive/free/anonQuestions/q"), { answered: true }); });

await ok("الأستاذ يولّد كوداً", () => set(R("T", "accessCodes/K2"), { code: "BZ-2", itemType: "library", itemId: "L", itemTitle: "م", price: 300, commissionPct: 15, ownerId: "T", ownerName: "أ", createdBy: "T", createdAt: now() }));
await ok("كود دورة من الأدمن", () => set(R("A", "accessCodes/K3"), { code: "BZ-3", itemType: "course", itemId: "C", itemTitle: "م", price: 900, commissionPct: 15, ownerId: "T", ownerName: "أ", createdBy: "A", createdAt: now() }));
await ok("التلميذ يستبدله", () => update(R("S", "accessCodes/K"), { redeemedBy: "S", redeemedName: "ت", redeemedAt: now() }));
await ok("وصول", () => set(R("S", "userAccess/S/library/L"), "K"));
await ok("شراء", () => set(R("S", "purchases/S/library/L"), "K"));
await ok("الأدمن يسوّي", () => update(R("A", "accessCodes/K"), { settled: true, settledAt: now() }));
await ok("حضور", () => set(R("S", "attendance/T/S"), { at: serverTimestamp() }));
await ok("تقييم بعد حضور", () => set(R("S2", "teacherRatings/T/S2"), { stars: 5, studentName: "ت", at: now() }));
await ok("بثّ أستاذ في غرفته", () => set(push(R("T", "broadcasts")), { text: "ب", scope: "room", scopeId: "paid", fromUid: "T", createdAt: now() }));

/* ══ الهجمات ══ */
await reset();
const E = "S2"; // حساب عادي خبيث
await env.withSecurityRulesDisabled((c) => update(ref(c.database(), "/"), { "users/S2/role": "student" }));
const atk = async (name, f) => { await no(name, f); if (old) await reset(); };
await atk("محو كلّ البلاغات", () => remove(R(E, "reports")));
await atk("بلاغ باسم غيره", () => set(push(R(E, "reports")), { kind: "post", reporterId: "S", createdAt: 1 }));
await atk("محو أصدقاء غيره", () => remove(R(E, "friends/S")));
await atk("صداقة بالقوّة", () => set(R(E, "friends/S/S2"), { name: "ه" }));
await atk("طلب مزوّر باسم الضحية", () => set(R(E, "friendRequests/S2/S"), { name: "ض" }));
await atk("محو إشعارات غيره", () => remove(R(E, "notifications/S")));
await atk("تعديل إشعار غيره", () => update(R(E, "notifications/S/n1"), { text: "احتيال" }));
await atk("إشعار برابط خارجي", () => set(push(R(E, "notifications/S")), notif({ link: "https://evil.example" })));
await atk("إشعار برابط //", () => set(push(R(E, "notifications/S")), notif({ link: "//evil.example" })));
await atk("إشعار برابط /\\", () => set(push(R(E, "notifications/S")), notif({ link: "/\\evil.example" })));
await atk("إشعار «ثابت» مزوّر", () => set(push(R(E, "notifications/S")), notif({ persistent: true })));
await atk("انتحال إشعار التأكيد", () => set(R(E, "notifications/T/account-verification"), notif()));
await atk("حذف إشعار التأكيد لغيره", async () => { await set(R(E, "sentRequests/S2/S"), { notifId: "account-verification" }); await remove(R(E, "notifications/S/account-verification")); });
await atk("محو محادثات غيره", () => remove(R(E, "dmThreads/S")));
await atk("تزوير محادثة باسم ثالث", () => set(R(E, "dmThreads/S/T"), { name: "أستاذ", lastText: "احتيال", lastAt: 1 }));
await atk("رسالة خاصّة باسم الطرف الآخر", () => set(push(R("S", "dms/S_T/messages")), { senderId: "T", text: "مزوّرة", createdAt: 1 }));
await atk("تعديل رسالة الطرف الآخر", () => update(R("S", "dms/S_T/messages/d1"), { text: "مزوّرة" }));
await atk("محو المحادثة كلّها", () => remove(R("S", "dms/S_T")));
await atk("قراءة محادثة غيره", () => get(R(E, "dms/S_T")));
await atk("محو كلّ مرفقات المجتمع", () => remove(R(E, "community/postAttachments")));
await atk("استبدال صورة منشور", () => set(R(E, "community/postAttachments/a1"), "data:evil"));
await atk("تنزيل كلّ المرفقات", () => get(R(E, "community/postAttachments")));
await atk("تنزيل المجتمع كلّه", () => get(R(E, "community")));
await atk("عدّاد تعليقات مضخّم", () => set(R(E, "community/posts/P/commentCount"), 9999));
await atk("عدّاد نصّي", () => set(R(E, "community/posts/P/commentCount"), "x"));
await atk("منشور شبح بالعدّاد", () => set(R(E, "community/posts/ghost/commentCount"), 1));
await atk("تصويت بقيمة ألف", () => set(R(E, "community/posts/P/votes/S2"), 1000));
await atk("شارة «مشرف» مزوّرة", () => set(R(E, "community/posts/PX"), { authorId: "S2", text: "س", createdAt: 1, authorRole: "admin" }));
await atk("شارة «أستاذ» في تعليق", () => set(R(E, "community/comments/P/cx"), { authorId: "S2", text: "س", createdAt: 1, authorRole: "teacher" }));
await atk("رفع الحظر عن النفس", () => update(R("X", "users/X"), { platformBan: false, banned: false }));
await atk("حذف سجلّ الحظر", () => remove(R("X", "users/X")));
await atk("أن يصير أدمن", () => update(R(E, "users/S2"), { role: "admin" }));
await atk("نقاط عند الإنشاء", () => set(R("N", "users/N"), { name: "ج", role: "student", points: 99999 }));
await atk("نقاط دفعة واحدة", () => set(R("S", "users/S/points"), 5000));
await atk("محو دردشة غرفة", () => remove(R("X", "rooms/free/messages")));
await atk("حذف رسالة غيره", () => remove(R("T", "rooms/free/messages/m1")));
await atk("رسالة باسم غيره في غرفة", () => set(push(R("S", "rooms/free/messages")), { userId: "S2", text: "مزوّرة", createdAt: 1 }));
await atk("الكتابة في غرفة مدفوعة بلا دفع", () => set(push(R("S", "rooms/paid/messages")), { userId: "S", text: "س", createdAt: 1 }));
await atk("المحظور يكتب في الغرفة", () => set(push(R("X", "rooms/free/messages")), { userId: "X", text: "س", createdAt: 1 }));
await atk("محو مرفقات غرفة", () => remove(R("S", "rooms/free/attachments")));
await atk("استبدال ملفّات الغرفة كلّها", () => set(R("S", "rooms/free/files"), { uploaderId: "S" }));
await atk("قراءة غرفة مدفوعة", () => get(R("S", "rooms/paid")));
await atk("غرفة بشارة أستاذ من تلميذ", () => set(R("S", "rooms/fk"), { name: "غ", type: "public", ownerId: "S", ownerRole: "teacher", createdAt: 1 }));
await atk("جلسة باسم أستاذ آخر", () => set(push(R(E, "scheduledSessions")), { name: "ح", roomId: "paid", ownerId: "T", scheduledAt: 1 }));
await atk("محو رسائل مجموعة", () => remove(R("S", "groupMessages/G")));
await atk("رسالة مجموعة باسم غيره", () => set(push(R(E, "groupMessages/G")), { senderId: "T", text: "م", createdAt: 1 }));
await atk("رسالة مجموعة لغير عضو", () => set(push(R("S", "groupMessages/G")), { senderId: "S", text: "م", createdAt: 1 }));
await atk("عضو يجعل نفسه مشرفاً", () => update(R(E, "groupMembers/G/S2"), { role: "admin" }));
await atk("محو ملفّات مجموعة", () => set(R("S", "groupFiles/G"), { a: 1 }));
await atk("كود بعمولة صفر", () => set(R("T", "accessCodes/K9"), { code: "BZ-9", itemType: "library", itemId: "L", price: 300, commissionPct: 0, ownerId: "T", createdBy: "T", createdAt: 1 }));
await atk("كود بسعر صفر", () => set(R("T", "accessCodes/K9"), { code: "BZ-9", itemType: "library", itemId: "L", price: 0, commissionPct: 15, ownerId: "T", createdBy: "T", createdAt: 1 }));
await atk("التلميذ يغيّر العمولة عند الاستبدال", () => update(R("S", "accessCodes/K"), { redeemedBy: "S", commissionPct: 0 }));
await atk("التلميذ يُعلّمها «مسوّاة»", () => update(R("S", "accessCodes/K"), { redeemedBy: "S", settled: true }));
await env.withSecurityRulesDisabled((c) => update(ref(c.database(), "accessCodes/K"), { redeemedBy: "S" }));
await atk("كود ملخّص يفتح غرفة بالمعرّف نفسه", async () => { await env.withSecurityRulesDisabled((c) => update(ref(c.database(), "accessCodes/K"), { redeemedBy: "S" })); await set(R("S", "userAccess/S/room/L"), "K"); });
await atk("شراء دورة بكود ملخّص", async () => { await env.withSecurityRulesDisabled((c) => update(ref(c.database(), "accessCodes/K"), { redeemedBy: "S" })); await set(R("S", "purchases/S/course/L"), "K"); });
await atk("حضور بتاريخ قديم", () => set(R("S", "attendance/T/S"), { at: 1 }));
await atk("أستاذ يستبدل بثّ الإدارة", () => set(R("T", "broadcasts/b1"), { text: "ا", scope: "room", scopeId: "paid", fromUid: "T", createdAt: 1 }));
await atk("سؤال مجهول ضخم", () => set(push(R(E, "roomLive/free/anonQuestions")), { text: "x".repeat(5000), at: 1 }));
if (!old) {
  await no("قراءة بريد غيره", () => get(R(E, "userPrivate/S")));
  await no("سرد كلّ البريد", () => get(R("T", "userPrivate")));
  await no("بريد مزوّر", () => set(R(E, "userPrivate/S2/email"), "boss@x.dz"));
  line((await raw("community/postAttachments/a1")) === "data:image", "المرفق لم يُمسّ");
}
await env.cleanup();
console.log(old ? `القواعد القديمة: ${n - bad}/${n} استعمال عادي مقبول، و${leaked.length} هجمة كانت تنجح:\n - ${leaked.join("\n - ")}` : `${n - bad}/${n} نجح`);
process.exit(bad ? 1 : 0);
