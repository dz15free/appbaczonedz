import { dbGet, dbSet, dbPush, dbUpdate, isServerDbReady } from "@/lib/firebase/server-db";
import { bearerUid, isDbKey } from "@/lib/firebase/server-auth";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   ردّ فوريّ على وصل الدفع

   التلميذ يرسل الوصل ولا يعرف هل وصل، فيعيد الإرسال أو يظنّ أنّ الباب
   فُتح. هذه الرسالة تقول له إنّ التحقّق جارٍ، ولا تفتح شيئاً: الفتح في
   `/api/paid/approve` وحده، وبيد الإدارة.

   من الخادم لأنّ القواعد تمنع أيّ حساب من الكتابة باسم الإدارة.
════════════════════════════════════════════════════════════ */

const TEXT = "وصلتنا الصورة تاعك، شكرا ليك. رانا نتحقّقو من الوصل.\n\nكي يدخل المبلغ، نبعثولك هنا رابط الدخول والكود. ما تعاودش تخلّص، وما تحتاجش تعاود تبعث الوصل.";

/** عدّة صور متتالية تستحقّ ردّاً واحداً */
const QUIET = 10 * 60_000;

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!isServerDbReady()) return bad("الخادم غير مهيّأ.", 503);
  let body: { at?: unknown };
  try { body = await req.json(); } catch { return bad("طلب غير صالح."); }

  try {
    const uid = await bearerUid(req);
    if (!uid) return bad("سجّل الدخول أوّلاً.", 401);
    const support = await dbGet<{ adminUid?: string; adminName?: string }>("settings/support");
    const admin = support?.adminUid;
    if (!isDbKey(admin) || admin === uid) return Response.json({ sent: false });

    const now = Date.now();
    const last = Number(await dbGet<number>(`receiptReplies/${uid}`)) || 0;
    if (now - last < QUIET) return Response.json({ sent: false });
    await dbSet(`receiptReplies/${uid}`, now);

    /* ساعة الهاتف قد تسبق ساعة الخادم: الردّ يأتي بعد الوصل دائماً */
    const at = Math.max(now, Math.min(Number(body.at) || 0, now + 86_400_000) + 1);
    const tid = `${[uid, admin].sort().join("_")}_pay`;
    await dbPush(`dms/${tid}/messages`, { senderId: admin, text: TEXT, createdAt: at });
    await dbUpdate(`dmThreads/${uid}/${admin}_pay`, { lastText: TEXT, lastAt: now });
    return Response.json({ sent: true });
  } catch {
    return bad("تعذّر الوصول إلى قاعدة البيانات.", 502);
  }
}
