/* نقطة دخول الـ Worker: موقع OpenNext كما هو، ومعه مؤقّت ينظّف التخزين.
   ‎.open-next‎ يُولَّد في البناء، فلا وجود له قبله. */
import site from "./.open-next/worker.js";
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

export default {
  fetch: (request, env, ctx) => site.fetch(request, env, ctx),
  async scheduled(event, env, ctx) {
    /* نسخ الموقع كلّ 6 ساعات، وملفّات المستخدمين المنتهية مرّة في اليوم */
    const daily = new Date(event.scheduledTime).getUTCHours() === 3;
    const res = await site.fetch(new Request(`https://baczone.app/api/storage${daily ? "?uploads=1" : ""}`, {
      method: "POST", headers: { "x-bz-cron": env.VIDEO_STREAM_SECRET ?? "" },
    }), env, ctx);
    if (!res.ok) throw new Error(`storage clean: ${res.status} ${(await res.text()).slice(0, 200)}`);
  },
};
