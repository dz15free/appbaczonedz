import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";

/* ════════════════════════════════════════════════════════════
   /api/youtube/search?q=…  — بحث YouTube داخل منتقي فيديو الغرفة

   المفتاح يبقى على الخادم (YOUTUBE_API_KEY، أو مفتاح Google الموجود).
   كلّ بحث يكلّف 100 وحدة من حصّة يومية مجّانية قدرها 10000 (≈100 بحث
   مختلف يومياً)، لذا:
   • للمسجّلين وحدهم.
   • النتيجة تُخزَّن في ذاكرة Cloudflare يوماً كاملاً: البحث نفسه من
     تلاميذ آخرين لا يكلّف شيئاً.
   • البحث عند الضغط فقط (لا مع كلّ حرف).
   إن لم يكن البحث مفعّلاً في Google Cloud يُجيب 503 «unavailable»،
   والمنتقي يُخفي البحث ويبقى لصق الرابط يعمل كما كان.
   ════════════════════════════════════════════════════════════ */

export const dynamic = "force-dynamic";

type Item = { id: string; title: string; channel: string; thumb: string; duration: string };

const json = (body: unknown, status = 200, cache = "no-store") =>
  Response.json(body, { status, headers: { "Cache-Control": cache } });

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** PT1H2M3S → 1:02:03 */
function fmtDuration(iso: string) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || "");
  if (!m) return "";
  const [h, mi, s] = [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)];
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(mi).padStart(2, "0")}:${ss}` : `${mi}:${ss}`;
}

type EdgeCache = { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> };
const edgeCache = (): EdgeCache | null =>
  (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;

export async function GET(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const uid = token ? await verifyFirebaseIdToken(token) : null;
  if (!uid) return json({ error: "auth" }, 401);

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (q.length < 2) return json({ items: [] });

  const key = process.env.YOUTUBE_API_KEY || process.env.GOOGLE_DRIVE_API_KEY;
  if (!key) return json({ error: "unavailable" }, 503);

  const cacheKey = new Request(`https://bz-cache.internal/yt-search?q=${encodeURIComponent(q.toLowerCase())}`);
  const cache = edgeCache();
  const hit = await cache?.match(cacheKey).catch(() => undefined);
  if (hit) return json(await hit.json());

  const headers = { Referer: "https://baczone.app/" };
  const search = new URL("https://www.googleapis.com/youtube/v3/search");
  Object.entries({
    part: "snippet", type: "video", maxResults: "12", q, key,
    videoEmbeddable: "true", safeSearch: "strict", relevanceLanguage: "ar", regionCode: "DZ",
  }).forEach(([k, v]) => search.searchParams.set(k, v));

  try {
    const r = await fetch(search, { headers });
    const d = (await r.json()) as {
      error?: { errors?: { reason?: string }[] };
      items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string } } } }[];
    };
    if (!r.ok) {
      const reason = d.error?.errors?.[0]?.reason ?? String(r.status);
      console.error("[yt-search]", reason);
      return json({ error: reason === "quotaExceeded" ? "quota" : "unavailable" }, 503);
    }
    const base = (d.items ?? []).filter((i) => i.id?.videoId).map((i) => ({
      id: i.id!.videoId!,
      title: decode(i.snippet?.title ?? ""),
      channel: decode(i.snippet?.channelTitle ?? ""),
      thumb: i.snippet?.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${i.id!.videoId}/mqdefault.jpg`,
    }));

    // المدّة: وحدة واحدة إضافية للنتائج كلّها — تساعد الأستاذ على الاختيار
    const durations: Record<string, string> = {};
    if (base.length) {
      const v = new URL("https://www.googleapis.com/youtube/v3/videos");
      v.searchParams.set("part", "contentDetails");
      v.searchParams.set("id", base.map((b) => b.id).join(","));
      v.searchParams.set("key", key);
      const vr = await fetch(v, { headers }).catch(() => null);
      const vd = vr?.ok ? ((await vr.json()) as { items?: { id: string; contentDetails?: { duration?: string } }[] }) : null;
      vd?.items?.forEach((x) => { durations[x.id] = fmtDuration(x.contentDetails?.duration ?? ""); });
    }
    const items: Item[] = base.map((b) => ({ ...b, duration: durations[b.id] ?? "" }));

    const body = { items };
    await cache?.put(cacheKey, new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
    })).catch(() => {});
    return json(body);
  } catch (e) {
    console.error("[yt-search]", e);
    return json({ error: "unavailable" }, 503);
  }
}
