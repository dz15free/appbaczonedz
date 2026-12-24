import { NextRequest } from "next/server";
import { isAdminRequest } from "@/lib/firebase/server-auth";
import { chargilyBase, chargilyMode, chargilySecret } from "@/lib/chargily";

export const runtime = "nodejs";

/* «افحص المفتاح» في لوحة الإدارة: يسأل Chargily عن الرصيد (قراءة لا تُنشئ
   عملية ولا تخصم شيئاً) ويقول هل يقبل المفتاح. لا يُعاد المفتاح أبداً، بل
   نوعه من بدايته فقط (live أو test). */
export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) return Response.json({ error: "للإدارة فقط." }, { status: 403 });
  const secret = chargilySecret();
  const mode = await chargilyMode();
  const kind = secret.startsWith("live_sk_") ? "live" : secret.startsWith("test_sk_") ? "test" : secret ? "unknown" : "none";
  if (!secret) return Response.json({ ok: false, mode, kind });
  try {
    const r = await fetch(`${chargilyBase(mode)}/balance`, { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store" });
    return Response.json({ ok: r.ok, mode, kind, status: r.status }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, mode, kind, status: 0 });
  }
}
