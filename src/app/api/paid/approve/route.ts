import crypto from "node:crypto";
import { dbGet, dbSet, isServerDbReady } from "@/lib/firebase/server-db";
import { bearerUid, isDbKey } from "@/lib/firebase/server-auth";
import { readPaidItem, isPaidType } from "@/features/paid/item-server";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   تأكيد التحويل — للأدمن وحده

   كان الأدمن يولّد كوداً يكتبه التلميذ بيده. الآن يُفتح المحتوى في
   حسابه مباشرة، كما تفعل البطاقة. السجلّ هو نفسه (`accessCodes`
   مستعمل باسم المشتري)، فتبقى المبيعات والعمولة وأهلية التقييم كما هي.

   من الخادم لا من المتصفّح: قواعد القاعدة لا تسمح لأحد بأن يكتب وصولاً
   في حساب غيره، ولا نريد فتح هذا الباب ولو للأدمن.
════════════════════════════════════════════════════════════ */

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!isServerDbReady()) return bad("الخادم غير مهيّأ.", 503);
  let body: { buyerUid?: unknown; itemType?: unknown; itemId?: unknown; check?: unknown };
  try { body = await req.json(); } catch { return bad("طلب غير صالح."); }

  const { buyerUid, itemType, itemId } = body;
  if (!isDbKey(buyerUid) || !isPaidType(itemType) || !isDbKey(itemId)) return bad("بيانات ناقصة.");

  try {
    const admin = await bearerUid(req);
    if (!admin || (await dbGet<string>(`users/${admin}/role`)) !== "admin") return bad("هذا الإجراء للإدارة وحدها.", 403);

    const [item, buyer, access] = await Promise.all([
      readPaidItem(itemType, itemId),
      dbGet<string>(`users/${buyerUid}/name`),
      dbGet<unknown>(`userAccess/${buyerUid}/${itemType}/${itemId}`),
    ]);
    if (!item) return bad("العنصر غير موجود، أو هو مجّاني.", 404);
    if (!buyer) return bad("حساب المشتري غير موجود.", 404);
    const out = { title: item.title, price: item.price, already: Boolean(access) };
    if (out.already || body.check === true) return Response.json(out);

    const pct = Math.max(0, Math.min(100, Number(await dbGet<number>("settings/commissionPct")) || 0));
    /* معرّف ثابت للمشتري والعنصر: إعادة الضغط بعد انقطاع تكتب فوق العملية نفسها، فلا تُحسب بيعتين */
    const grantId = `transfer_${buyerUid}_${itemType}_${itemId}`;
    const hex = crypto.randomBytes(5).toString("hex").toUpperCase();
    const now = Date.now();
    /* السجلّ أوّلاً: لو انقطع الاتّصال بعده يُعاد الضغط ولا يُفتح شيء بلا أثر مالي */
    await dbSet(`accessCodes/${grantId}`, {
      code: `BZ-${hex.slice(0, 5)}-${hex.slice(5)}`, via: "transfer",
      itemType, itemId, itemTitle: item.title, price: item.price, commissionPct: pct,
      ownerId: item.ownerId, ownerName: item.ownerName, createdBy: admin, createdAt: now,
      redeemedBy: buyerUid, redeemedName: buyer, redeemedAt: now,
    });
    await dbSet(`purchases/${buyerUid}/${itemType}/${itemId}`, grantId);
    await dbSet(`userAccess/${buyerUid}/${itemType}/${itemId}`, grantId);
    return Response.json(out);
  } catch {
    return bad("تعذّر الوصول إلى قاعدة البيانات. أعد المحاولة.", 502);
  }
}
