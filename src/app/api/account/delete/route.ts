import { postWipe } from "@/lib/community-server";
import { dbGet, dbUpdate, dbQueryKeys } from "@/lib/firebase/server-db";
import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";
import { wipeUploads } from "@/lib/storage/uploads";
import { wipeRecordings } from "@/lib/storage/recordings";
import { dropAvatars, dropPostMedia, mediaBucket } from "@/lib/storage/media";
import { ACCOUNT_PATHS } from "@/features/auth/account-paths";

/* ════════════════════════════════════════════════════════════
   POST /api/account/delete — المستخدم يحذف حسابه بنفسه

   شرط Google Play (حذف الحساب من التطبيق ومن الويب)، وحقّ للمستخدم.

     ١. التحقّق من رمز الدخول، وأنّه حديث (أقلّ من 5 دقائق): الواجهة
        تطلب كلمة المرور من جديد قبل الإرسال، فلا يحذف أحدٌ حساباً
        تُرك مفتوحاً على هاتف غيره.
     ٢. مسح بياناته من القاعدة دفعة واحدة (تحديث متعدّد المسارات).
     ٣. حذف حساب الدخول نفسه بالرمز ذاته (Identity Toolkit).

   الترتيب مقصود: لو فشل ٣ بقي حساب فارغ يستطيع صاحبه إعادة المحاولة؛
   ولو عكسناه وفشل ٢ لبقيت بيانات بلا صاحب ولا طريق لحذفها.
   ════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const FRESH_SECONDS = 5 * 60;

/** وقت آخر إدخال لكلمة المرور، من رمز تحقّقنا منه للتوّ */
function authTime(idToken: string): number {
  try {
    const part = idToken.split(".")[1] ?? "";
    const payload = JSON.parse(decodeURIComponent(escape(atob(part.replace(/-/g, "+").replace(/_/g, "/")))));
    return Number(payload.auth_time) || 0;
  } catch { return 0; }
}

export async function POST(req: Request) {
  const idToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const uid = idToken ? await verifyFirebaseIdToken(idToken) : null;
  if (!uid) return json({ error: "انتهت جلسة الدخول. سجّل الدخول من جديد." }, 401);

  if (Date.now() / 1000 - authTime(idToken) > FRESH_SECONDS) {
    return json({ error: "أكّد كلمة المرور من جديد ثمّ أعد المحاولة.", reauth: true }, 401);
  }

  let confirm = "";
  try { confirm = String(((await req.json()) as { confirm?: string }).confirm ?? ""); } catch { /* */ }
  if (confirm !== "DELETE") return json({ error: "طلب غير مؤكَّد." }, 400);

  /* حساب الأدمن لا يُحذف ذاتياً: حذفه بالخطأ يُغلق لوحة الإدارة كلّها */
  const role = await dbGet<string>(`users/${uid}/role`).catch(() => null);
  if (role === "admin") return json({ error: "حساب الإدارة لا يُحذف من هنا." }, 403);

  try {
    const wipe: Record<string, null> = {};
    for (const p of ACCOUNT_PATHS(uid)) wipe[p] = null;
    /* منشوراته في المجتمع: محتوى نشره هو، فيُحذف معه */
    const posts = await dbQueryKeys("community/posts", "authorId", uid).catch(() => [] as string[]);
    Object.assign(wipe, await postWipe(posts));      // مع صورها وتعليقاتها
    await dbUpdate("", wipe);
    await dropPostMedia(Object.keys(wipe));
    const media = mediaBucket();
    if (media) await dropAvatars(media, uid).catch((e) => console.error("[account delete] avatar", e));
    /* ما رفعه من جهازه. تعثّره لا يوقف الحذف: السجلّ يبقى للتنظيف اليدويّ */
    await wipeUploads(uid).catch((e) => console.error("[account delete] uploads", e));
    await wipeRecordings(uid).catch((e) => console.error("[account delete] recordings", e));
  } catch {
    return json({ error: "تعذّر حذف البيانات. أعد المحاولة بعد قليل." }, 500);
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "";
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  }).catch(() => null);
  if (!res || !res.ok) {
    return json({ error: "حُذفت بياناتك، وتعذّر حذف حساب الدخول نفسه. أعد المحاولة.", partial: true }, 502);
  }
  return json({ ok: true });
}
