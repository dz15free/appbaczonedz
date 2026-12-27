import "server-only";
import { dbGet } from "@/lib/firebase/server-db";

/** يتحقق من Firebase ID token عبر Identity Toolkit ويعيد uid الموثوق فقط. */
export async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || !idToken) return null;

  /* 🐛 تعثّر لحظيّ عند Google (شبكة، 5xx، 429) كان يُقرأ «رمز غير صالح»،
     فيرى صاحب جلسة سليمة «انتهت جلسة الدخول». نعيد مرّة واحدة؛ أمّا الرمز
     المرفوض فعلاً (4xx) فيُرفض فوراً كما كان. */
  for (let attempt = 0; attempt < 2; attempt++) {
    const uid = await lookupUid(apiKey, idToken);
    if (uid !== undefined) return uid;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return null;
}

/** المعرّف، أو null لرمز مرفوض، أو undefined لتعثّر يستحقّ إعادة المحاولة */
async function lookupUid(apiKey: string, idToken: string): Promise<string | null | undefined> {
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      },
    );
    if (response.status === 429 || response.status >= 500) return undefined;
    if (!response.ok) return null;
    const data = (await response.json()) as { users?: { localId?: string }[] };
    return data.users?.[0]?.localId ?? null;
  } catch {
    return undefined;
  }
}

/** هويّة صاحب الطلب من ترويسة `Authorization` — لا من جسم الطلب أبداً */
export async function bearerUid(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  return token ? verifyFirebaseIdToken(token) : null;
}

/* الصفحة الواحدة تطلب عشرات الصور: الرمز نفسه لا يُسأل عنه Google في كلّ مرّة */
const seen = new Map<string, { uid: string; at: number }>();
/** كـ`bearerUid`، بذاكرة خمس دقائق — للقراءة وحدها */
export async function whoAmI(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization") ?? "";
  const hit = seen.get(token);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.uid;
  const uid = await bearerUid(req);
  if (uid) {
    if (seen.size > 2000) seen.clear();
    seen.set(token, { uid, at: Date.now() });
  }
  return uid;
}

/** هل صاحب الطلب أدمن؟ الرمز يُثبت من هو، والقاعدة تُثبت صلاحيته.
 *
 *  🔒 كانت مسارات الإدارة تأخذ `uid` من جسم الطلب وتسأل القاعدة «هل هذا
 *  أدمن؟» — ومعرّف الأدمن ظاهر لكلّ مستخدم، فيكفي نسخه لينتحله أيّ أحد. */
export async function isAdminRequest(req: Request): Promise<boolean> {
  const uid = await bearerUid(req);
  if (!uid) return false;
  try {
    return (await dbGet<string>(`users/${uid}/role`)) === "admin";
  } catch {
    return false;
  }
}

/** معرّف يصلح جزءاً من مسار في القاعدة: لا نقاط ولا شرطات مائلة */
export const isDbKey = (s: unknown): s is string =>
  typeof s === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(s);

/* حدّ للطلبات لكلّ حساب، في ذاكرة النسخة الحيّة: حاجز أوّلي يوقف الإساءة
   الآلية، لا عدّاد دقيق (نسخ الخادم متعدّدة). */
const hits = new Map<string, number[]>();
export function tooMany(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, recent);
  return recent.length > limit;
}

/** نداء من مؤقّت الموقع نفسه (worker.mjs): سرّ لا يعرفه إلّا الخادم، يُقارن ببصمته */
export async function isCronRequest(req: Request): Promise<boolean> {
  const secret = process.env.VIDEO_STREAM_SECRET, given = req.headers.get("x-bz-cron");
  if (!secret || !given) return false;
  const digest = async (s: string) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
  return (await digest(given)) === (await digest(secret));
}
