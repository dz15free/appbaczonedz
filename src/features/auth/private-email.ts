import { get, ref, remove, set, update } from "firebase/database";
import type { User } from "firebase/auth";
import { rtdb } from "@/lib/firebase/config";

/* ════════════════════════════════════════════════════════════
   🔒 البريد الإلكتروني ليس من الملفّ العامّ

   `users` يقرؤها كلّ مسجَّل (الأسماء والصور والنقاط)، وكان البريد فيها:
   أيّ حساب يستطيع سرد بريد كلّ التلاميذ. صار في `userPrivate/{uid}/email`:
   صاحبه والأدمن وحدهما.

   الترحيل تدريجي: كلّ مستخدم ينقل بريده عند دخوله، ولوحة الإدارة تنقل ما
   بقي عند فتح تبويب المستخدمين (ومنه ما يكتبه إصدار التطبيق القديم).
════════════════════════════════════════════════════════════ */

export async function savePrivateEmail(uid: string, email: string) {
  await set(ref(rtdb, `userPrivate/${uid}/email`), email);
}

/** ينقل بريد المستخدم الحاليّ. لا يمحو القديم إلّا بعد حفظ الجديد. */
export async function moveMyEmail(user: User) {
  try {
    const old = ref(rtdb, `users/${user.uid}/email`);
    if (!(await get(old)).exists()) return;
    if (user.email) await savePrivateEmail(user.uid, user.email);
    await remove(old);
  } catch { /* نُعيد المحاولة في الدخول القادم */ }
}

/** للأدمن: ينقل كلّ بريد بقي في `users` */
export async function moveEmails(users: Record<string, { email?: unknown } | null>) {
  const left = Object.entries(users).filter(([, u]) => typeof u?.email === "string");
  for (let i = 0; i < left.length; i += 100) {
    const patch: Record<string, string | null> = {};
    for (const [uid, u] of left.slice(i, i + 100)) {
      if (u?.email) patch[`userPrivate/${uid}/email`] = String(u.email).slice(0, 254);
      patch[`users/${uid}/email`] = null;
    }
    await update(ref(rtdb), patch);
  }
}
