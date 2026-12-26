// منطق المصادقة — مُرحّل من الكود القديم، نظيف وبـ TypeScript
// البيانات في Realtime Database (لا Firestore — لتجنّب مشكلة الفوترة)
import { moveMyEmail, savePrivateEmail } from "@/features/auth/private-email";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  verifyBeforeUpdateEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  signOut,
  type User,
} from "firebase/auth";
import { ref, get, set, update } from "firebase/database";
import { auth, rtdb } from "@/lib/firebase/config";
import { authHeader } from "@/lib/firebase/auth-header";

function arabicError(code: string): string {
  const map: Record<string, string> = {
    "auth/email-already-in-use": "هذا البريد الإلكتروني مسجّل بالفعل.",
    "auth/invalid-email": "صيغة البريد الإلكتروني غير صحيحة.",
    "auth/weak-password": "كلمة المرور ضعيفة جداً (6 أحرف على الأقل).",
    "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/wrong-password": "كلمة السر الحالية غير صحيحة.",
    "auth/requires-recent-login": "لأمان حسابك، سجّل الدخول من جديد ثم أعد المحاولة.",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد الإلكتروني.",
    "auth/too-many-requests": "محاولات كثيرة. حاول لاحقاً.",
    "auth/network-request-failed": "تحقّق من اتصالك بالإنترنت.",
    "PERMISSION_DENIED": "صلاحيات قاعدة البيانات تمنع العملية. تحقّق من قواعد RTDB.",
  };
  return map[code] ?? "حدث خطأ غير متوقّع. حاول مرة أخرى.";
}

/* الحقل المعنيّ بالخطأ — لتُعرض الرسالة تحته لا أعلى النموذج */
const FIELD_OF: Record<string, "email" | "password"> = {
  "auth/email-already-in-use": "email",
  "auth/invalid-email": "email",
  "auth/user-not-found": "email",
  "auth/weak-password": "password",
  "auth/wrong-password": "password",
};

export class AuthError extends Error {
  field?: "email" | "password";
  constructor(message: string, code?: string) {
    super(message);
    this.field = code ? FIELD_OF[code] : undefined;
  }
}

export async function registerUser(name: string, email: string, password: string, role: "student" | "teacher" = "student") {
  if (!name || !email || !password) throw new AuthError("الرجاء تعبئة جميع الحقول.");
  if (password.length < 6) throw new AuthError("كلمة المرور يجب أن تكون 6 أحرف على الأقل.");

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });
    // مستند المستخدم في RTDB
    await set(ref(rtdb, `users/${cred.user.uid}`), {
      name,
      avatarUrl: null,
      track: null,
      wilaya: null,
      role: role === "teacher" ? "teacher" : "student",
      points: 0,
      level: 1,
      platformBan: false,
      createdAt: Date.now(),
    });
    /* البريد لا يدخل الملفّ العامّ (private-email.ts). فشل هذه الكتابة لا
       يُفشل التسجيل: البريد محفوظ في حساب الدخول نفسه. */
    await savePrivateEmail(cred.user.uid, cred.user.email ?? email).catch(() => {});
    // يبقى المستخدم مسجّلاً دخوله مباشرة دون الحاجة لتأكيد البريد
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? "";
    throw new AuthError(arabicError(code), code);
  }
}

export async function loginUser(email: string, password: string) {
  if (!email || !password) throw new AuthError("الرجاء إدخال البريد وكلمة المرور.");
  try {
    await signInWithEmailAndPassword(auth, email, password);
    // لا حاجة لتأكيد البريد — الدخول مباشر
  } catch (err: unknown) {
    if (err instanceof AuthError) throw err;
    const code = (err as { code?: string })?.code ?? "";
    throw new AuthError(arabicError(code), code);
  }
}

export async function resetPassword(email: string) {
  if (!email) throw new AuthError("الرجاء إدخال بريدك الإلكتروني.");
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? "";
    throw new AuthError(arabicError(code), code);
  }
}

const ACTIONS_URL = "https://baczone.app/actions";

function actionSettings(continuePath = "/profile") {
  const query = new URLSearchParams({ continueUrl: continuePath });
  return { url: `${ACTIONS_URL}?${query.toString()}`, handleCodeInApp: false };
}

export async function sendVerificationEmail(user: User) {
  try {
    await sendEmailVerification(user, actionSettings("/profile#account-security"));
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? "";
    throw new AuthError(arabicError(code), code);
  }
}

export async function sendEmailChangeVerification(user: User, newEmail: string) {
  const normalized = newEmail.trim().toLowerCase();
  if (!normalized) throw new AuthError("الرجاء إدخال البريد الإلكتروني الجديد.");
  try {
    await verifyBeforeUpdateEmail(user, normalized, actionSettings("/profile#account-security"));
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? "";
    throw new AuthError(arabicError(code), code);
  }
}

export async function changePassword(user: User, currentPassword: string, newPassword: string) {
  if (!currentPassword) throw new AuthError("أدخل كلمة السر الحالية أولاً.");
  if (newPassword.length < 6) throw new AuthError("كلمة السر الجديدة يجب أن تكون 6 أحرف على الأقل.");
  if (currentPassword === newPassword) throw new AuthError("اختر كلمة سر جديدة مختلفة عن الحالية.");
  if (!user.email) throw new AuthError("لا يوجد بريد إلكتروني مرتبط بهذا الحساب.");

  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? "";
    throw new AuthError(arabicError(code), code);
  }
}

export async function logoutUser() {
  await signOut(auth);
}

export async function needsOnboarding(user: User): Promise<boolean> {
  const snap = await get(ref(rtdb, `users/${user.uid}`));
  if (!snap.exists()) return true;
  const data = snap.val();
  if (!data.wilaya) return true;
  // الأستاذ يحتاج مادة، التلميذ يحتاج شعبة
  if (data.role === "teacher") return !data.teachSubject;
  return !data.track;
}

export async function saveProfile(uid: string, data: { track?: string; teachSubject?: string; wilaya: string }) {
  const updates: Record<string, string | null> = { wilaya: data.wilaya };
  if (data.track !== undefined) updates.track = data.track || null;
  if (data.teachSubject !== undefined) updates.teachSubject = data.teachSubject || null;
  await update(ref(rtdb, `users/${uid}`), updates);
}

// يضمن وجود الاسم في RTDB — يُستدعى عند تحميل التطبيق لإصلاح الحسابات القديمة
export async function ensureNameInRTDB(user: User) {
  void moveMyEmail(user);
  const displayName = user.displayName;
  if (!displayName) return;
  try {
    const snap = await get(ref(rtdb, `users/${user.uid}/name`));
    const stored = snap.val() as string | null;
    if (!stored || stored === "تلميذ") {
      await update(ref(rtdb, `users/${user.uid}`), { name: displayName });
    }
  } catch { /* تجاهل */ }
}

// تعديل بيانات الحساب (الاسم/الشعبة/الولاية)
export async function updateAccount(
  user: User,
  data: { name: string; track?: string; teachSubject?: string; wilaya?: string }
) {
  const name = data.name.trim();
  if (!name) throw new AuthError("الرجاء إدخال الاسم.");
  const updates: Record<string, string | null> = { name };
  if (data.track !== undefined) updates.track = data.track || null;
  if (data.teachSubject !== undefined) updates.teachSubject = data.teachSubject || null;
  if (data.wilaya !== undefined) updates.wilaya = data.wilaya || null;
  await update(ref(rtdb, `users/${user.uid}`), updates);
  if (user.displayName !== name) await updateProfile(user, { displayName: name });
}

export async function updateAvatar(uid: string, dataUrl: string) {
  /* إلى R2 عبر الخادم، وفي السجلّ رابطها. وإن تعذّر فكما كانت: نصّاً في
     السجلّ، ويُنقل لاحقاً وحده (lib/storage/media.ts). */
  const saved = await fetch("/api/people/avatar", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeader()) },
    body: JSON.stringify({ dataUrl }),
  }).then((r) => r.ok).catch(() => false);
  if (!saved) await update(ref(rtdb, `users/${uid}`), { avatarUrl: dataUrl });
}
