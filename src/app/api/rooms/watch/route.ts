import { isCronRequest } from "@/lib/firebase/server-auth";
import { isServerDbReady } from "@/lib/firebase/server-db";
import { watchLessons } from "@/features/rooms/lesson-end";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** مؤقّت worker.mjs كلّ 3 دقائق: من خرج من حصّته ولم يعد، تنتهي بطاقتها */
export async function POST(req: Request) {
  if (!(await isCronRequest(req))) return Response.json({ error: "للمؤقّت وحده." }, { status: 403 });
  if (!isServerDbReady()) return Response.json({ error: "إعداد الخادم ناقص." }, { status: 503 });
  try {
    return Response.json(await watchLessons());
  } catch (error) {
    console.error("[BacZone lesson watch]", String(error).slice(0, 200));
    return Response.json({ error: "تعذّرت المراقبة." }, { status: 500 });
  }
}
