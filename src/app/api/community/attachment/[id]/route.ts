import { isServerDbReady } from "@/lib/firebase/server-db";
import { isDbKey, tooMany, whoAmI } from "@/lib/firebase/server-auth";
import { postAttachment } from "@/lib/storage/media";

/* صورة منشور أو ملفّه، نصّاً كما في القاعدة — للمسجَّلين، كما في قواعدها.
   من R2 بعد أوّل قراءة (lib/storage/media.ts). */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const no = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isDbKey(id)) return no("معرّف غير صالح.", 400);
  const me = await whoAmI(req);
  if (!me) return no("سجّل الدخول أوّلاً.", 401);
  if (tooMany(`attachment:${me}`, 600, 60_000)) return no("محاولات كثيرة. انتظر دقيقة.", 429);
  if (!isServerDbReady()) return no("غير متاح.", 503);
  try {
    const v = await postAttachment(id);
    if (v === null) return no("غير موجود.", 404);
    /* لا يتغيّر أبداً: تنزيل واحد لكلّ متصفّح */
    return new Response(v, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=2592000, immutable" } });
  } catch {
    return no("تعذّر التحميل.", 503);
  }
}
