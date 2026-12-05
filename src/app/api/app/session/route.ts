import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";
import { createCustomToken, isCustomTokenReady } from "@/lib/firebase/custom-token";

/* ════════════════════════════════════════════════════════════
   POST /api/app/session — الدخول الموحّد بين تطبيق Android والموقع

   التطبيق يسجّل الدخول أصلياً (Firebase Auth في Flutter)، ثمّ يرسل رمزه
   هنا فيحصل على رمز مخصّص يفتح به الجلسة نفسها داخل صفحات الموقع
   (/app/enter). فلا يُطلب من المستخدم الدخول مرّتين.

   الأمان: لا يُصدر رمز إلّا لصاحب رمز دخول صالح، وللحساب نفسه فقط،
   وصلاحيته ساعة. المحتوى لا يُخزَّن ولا يُسجَّل.
   ════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!isCustomTokenReady()) return json({ error: "الدخول الموحّد غير مُعدّ بعد." }, 503);
  const idToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const uid = idToken ? await verifyFirebaseIdToken(idToken) : null;
  if (!uid) return json({ error: "انتهت جلسة الدخول." }, 401);
  try {
    return json({ token: await createCustomToken(uid) });
  } catch {
    return json({ error: "تعذّر فتح الجلسة." }, 500);
  }
}
