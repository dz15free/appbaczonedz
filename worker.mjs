/* نقطة دخول الـ Worker: موقع OpenNext كما هو، ومعه مؤقّت ينظّف التخزين.
   ‎.open-next‎ يُولَّد في البناء، فلا وجود له قبله. */
import site from "./.open-next/worker.js";
import { media } from "./media.mjs";
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

/* 🐛 OpenNext يرسل الصفحات الجاهزة وبيانات الانتقال بينها (RSC) بترويسة
   stale-while-revalidate لشهر، والمتصفّح يطبّقها: بعد كلّ نشر يقرأ بيانات النسخة
   السابقة من ذاكرته فيحمّل ملفّاتها داخل النسخة الجديدة، وتأخذ رقم الملفّ الجديد
   فلا يُسجَّل — ثمّ «e[a] is not a function» عند أوّل انتقال. المتصفّح يسأل
   الخادم دائماً؛ ذاكرة OpenNext في الخادم لا تتأثّر بهذه الترويسة. */
async function page(request, env, ctx) {
  const image = await media(request, env);
  if (image) return image;
  const res = await site.fetch(request, env, ctx);
  if (!/stale-while-revalidate/.test(res.headers.get("cache-control") ?? "")) return res;
  if (!/text\/(html|x-component)/.test(res.headers.get("content-type") ?? "")) return res;
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "public, max-age=0, must-revalidate");
  return out;
}

export default {
  fetch: page,
  async scheduled(event, env, ctx) {
    const cron = (path) => site.fetch(new Request(`https://baczone.app${path}`, {
      method: "POST", headers: { "x-bz-cron": env.VIDEO_STREAM_SECRET ?? "" },
    }), env, ctx);
    /* كلّ 3 دقائق: حصّة خرج أستاذها ولم يعد لا يبقى إشعارها «مباشر الآن» */
    if (event.cron === "*/3 * * * *") {
      const res = await cron("/api/rooms/watch");
      if (!res.ok) throw new Error(`lesson watch: ${res.status}`);
      return;
    }
    /* نسخ الموقع كلّ 6 ساعات، وملفّات المستخدمين المنتهية مرّة في اليوم */
    const daily = new Date(event.scheduledTime).getUTCHours() === 3;
    const res = await cron(`/api/storage${daily ? "?uploads=1" : ""}`);
    if (!res.ok) throw new Error(`storage clean: ${res.status} ${(await res.text()).slice(0, 200)}`);
  },
};
