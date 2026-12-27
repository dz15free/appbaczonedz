/* باب الوسيط. يعمل Worker مستقلّاً عن الموقع: نشر الموقع — ونحن ننشر كثيراً —
   لا يقطع اتّصال أحد في حصّة. */
export { Gateway } from "./gateway.mjs";

const list = (s) => String(s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const gate = () => env.GATEWAY.get(env.GATEWAY.idFromName("g0"), { locationHint: "enam" });   // قرب قاعدة us-central1

    if (["/stats", "/reload", "/drain"].includes(url.pathname)) {
      if (!env.STATS_KEY || request.headers.get("x-stats-key") !== env.STATS_KEY) return new Response(null, { status: 404 });
      return gate().fetch(request);
    }
    if (url.pathname !== "/.ws") return new Response(null, { status: 404 });
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response(null, { status: 426 });
    if (env.ORIGINS !== "*" && !list(env.ORIGINS).includes(request.headers.get("origin") ?? "")) return new Response(null, { status: 403 });

    /* مفتاح الطوارئ: MODE=direct يعيد كلّ من يتّصل إلى Firebase في لحظته،
       بلا نشر للموقع. ومن هو متّصل يخرجه /drain (realtime/switch.mjs يفعلهما معاً). المكتبة نفسها تفهم هذه الرسالة. */
    if (env.MODE === "direct") {
      const [mine, theirs] = Object.values(new WebSocketPair());
      theirs.accept();
      theirs.send(JSON.stringify({ t: "c", d: { t: "r", d: new URL(env.DATABASE_URL).host } }));
      return new Response(null, { status: 101, webSocket: mine });
    }
    const headers = new Headers(request.headers);
    headers.set("x-public-host", url.host);
    return gate().fetch(new Request(request, { headers }));
  },
};
