import crypto from "node:crypto";
import { dbGet, dbSet, isServerDbReady } from "@/lib/firebase/server-db";
import { bearerUid, isDbKey } from "@/lib/firebase/server-auth";
import { readPaidItem, isPaidType } from "@/features/paid/item-server";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   تأكيد التحويل — للأدمن وحده

   `open` يفتح المحتوى في حساب المشتري مباشرة، كما تفعل البطاقة، ومعه
   كود يعمل في حسابه وحده. و`code` يُنشئ الكود ولا يفتح: تُسجَّل المبيعة
   حين يكتبه. السجلّ هو نفسه (`accessCodes`
   مستعمل باسم المشتري)، فتبقى المبيعات والعمولة وأهلية التقييم كما هي.

   من الخادم لا من المتصفّح: قواعد القاعدة لا تسمح لأحد بأن يكتب وصولاً
   في حساب غيره، ولا نريد فتح هذا الباب ولو للأدمن.
════════════════════════════════════════════════════════════ */

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!isServerDbReady()) return bad("الخادم غير مهيّأ.", 503);
  let body: { buyerUid?: unknown; itemType?: unknown; itemId?: unknown; action?: unknown };
  try { body = await req.json(); } catch { return bad("طلب غير صالح."); }

  const { buyerUid, itemType, itemId, action } = body;
  if (!isDbKey(buyerUid) || !isPaidType(itemType) || !isDbKey(itemId) || (action !== "check" && action !== "open" && action !== "code")) return bad("بيانات ناقصة.");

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
    if (out.already || action === "check") return Response.json(out);

    const pct = Math.max(0, Math.min(100, Number(await dbGet<number>("settings/commissionPct")) || 0));
    /* معرّف ثابت للمشتري والعنصر: إعادة الضغط بعد انقطاع تكتب فوق العملية نفسها، فلا تُحسب بيعتين */
    const grantId = `transfer_${buyerUid}_${itemType}_${itemId}`;
    const old = await dbGet<{ code?: string; createdAt?: number; redeemedBy?: string; redeemedName?: string }>(`accessCodes/${grantId}`);
    if (old?.redeemedBy && old.redeemedBy !== buyerUid) {
      return bad(`الكود الذي أُرسل له استُعمل من حساب آخر (${old.redeemedName || "بلا اسم"}).`, 409);
    }
    const hex = crypto.randomBytes(5).toString("hex").toUpperCase();
    const now = Date.now();
    const code = old?.code || `BZ-${hex.slice(0, 5)}-${hex.slice(5)}`;
    const sold = action === "open" || Boolean(old?.redeemedBy);
    /* السجلّ أوّلاً: لو انقطع الاتّصال بعده يُعاد الضغط ولا يُفتح شيء بلا أثر مالي */
    await dbSet(`accessCodes/${grantId}`, {
      code, via: "transfer",
      itemType, itemId, itemTitle: item.title, price: item.price, commissionPct: pct,
      ownerId: item.ownerId, ownerName: item.ownerName, createdBy: admin, createdAt: old?.createdAt ?? now,
      ...(sold ? { redeemedBy: buyerUid, redeemedName: buyer, redeemedAt: now } : {}),
    });
    /* بلا الفهرس لا يجد التلميذ كوده حين يكتبه */
    await dbSet(`accessCodeLookup/${code}`, grantId);
    if (action === "code") return Response.json({ ...out, code });
    await dbSet(`purchases/${buyerUid}/${itemType}/${itemId}`, grantId);
    await dbSet(`userAccess/${buyerUid}/${itemType}/${itemId}`, grantId);
    return Response.json({ ...out, code });
  } catch {
    return bad("تعذّر الوصول إلى قاعدة البيانات. أعد المحاولة.", 502);
  }
}
