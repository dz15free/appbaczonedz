import { NextRequest } from "next/server";
import { dbGet, isServerDbReady } from "@/lib/firebase/server-db";
import { isDbKey } from "@/lib/firebase/server-auth";

export const runtime = "nodejs";

/* حالة الطلب وحدها، لصفحة «تمّ الدفع».
   من يدفع من التطبيق تُفتح له البوابة في المتصفّح، وهو هناك بلا دخول،
   فلا يستطيع قراءة طلبه من القاعدة. رقم الطلب عشوائي ولا نعيد غير الحالة. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!isDbKey(id) || !isServerDbReady()) return Response.json({ status: "unknown" });
  const status = await dbGet<string>(`chargilyOrders/${id}/status`).catch(() => null);
  return Response.json({ status: status === "paid" ? "paid" : "pending" }, { headers: { "Cache-Control": "no-store" } });
}
