import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isAdminRequest } from "@/lib/firebase/server-auth";
import { cleanSiteCache, type CacheBucket } from "@/lib/storage/site-cache";
import { sweepUploads } from "@/lib/storage/uploads";
import { sweepRecordings } from "@/lib/storage/recordings";
import { mediaBucket, moveAvatars, sweepPostMedia } from "@/lib/storage/media";

/* ════════════════════════════════════════════════════════════
   /api/storage — التخزين يبقى تحت الشريحة المجّانية

     GET    كم تأخذ نسخ الموقع، وكم سيُحذف منها (admin)
     POST   تنظيف: نسخ الموقع القديمة، و`?uploads=1` للملفّات المنتهية،
            ونقل صور الحسابات الجديدة إلى R2

   يستدعيه المؤقّت في worker.mjs بسرّ لا يعرفه إلّا الخادم، والإدارة من
   لوحتها.
   ════════════════════════════════════════════════════════════ */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { "Cache-Control": "no-store" } });
const digest = async (s: string) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");

async function allowed(req: Request) {
  const secret = process.env.VIDEO_STREAM_SECRET, given = req.headers.get("x-bz-cron");
  if (given) return Boolean(secret) && (await digest(given)) === (await digest(secret!));
  return isAdminRequest(req);
}
const bucket = () => (getCloudflareContext().env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: CacheBucket }).NEXT_INC_CACHE_R2_BUCKET;

async function run(req: Request, dry: boolean) {
  if (!(await allowed(req))) return json({ error: "للإدارة فقط." }, 403);
  const b = bucket();
  if (!b) return json({ error: "المخزن غير مربوط." }, 503);
  try {
    const site = await cleanSiteCache(b, process.env.OPEN_NEXT_BUILD_ID, dry);
    const uploads = !dry && new URL(req.url).searchParams.get("uploads") === "1" ? await sweepUploads() : null;
    const recordings = uploads ? await sweepRecordings() : null;
    /* الصور: تعثّرها لا يُفشل التنظيف، ويُعاد بعد 6 ساعات */
    const m = dry ? null : mediaBucket();
    const failed = (e: unknown) => { console.error("[storage] media", e); return { error: true }; };
    const avatars = m ? await moveAvatars(m).catch(failed) : null;
    const posts = m && uploads ? await sweepPostMedia(m).catch(failed) : null;
    if (!dry) console.warn("[storage]", JSON.stringify({ site, uploads, recordings, avatars, posts }));
    return json({ site, uploads, recordings, avatars, posts });
  } catch (e) {
    console.error("[storage]", e);
    return json({ error: "لم يكتمل التنظيف. أعد المحاولة." }, 500);
  }
}

export const GET = (req: Request) => run(req, true);
export const POST = (req: Request) => run(req, false);
