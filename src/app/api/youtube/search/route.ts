import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";

/* ════════════════════════════════════════════════════════════
   /api/youtube/search — YouTube داخل منتقي فيديو الغرفة
     ?q=…            بحث (100 وحدة) — يُخزَّن أسبوعاً
     ?channel=UC…    آخر فيديوهات قناة (وحدتان) — يُخزَّن 6 ساعات
     ?avatars=UC…,…  صور القنوات المقترحة (وحدة) — تُخزَّن أسبوعاً

   المفتاح يبقى على الخادم (YOUTUBE_API_KEY، أو مفتاح Google الموجود).
   كلّ بحث يكلّف 100 وحدة من حصّة يومية مجّانية قدرها 10000 (≈100 بحث
   مختلف يومياً)، لذا:
   • للمسجّلين وحدهم.
   • النتيجة تُخزَّن في ذاكرة Cloudflare أسبوعاً: البحث نفسه من
     أساتذة آخرين لا يكلّف شيئاً (شروح الدروس لا تتغيّر يومياً).
   • تصفّح قنوات الأساتذة أرخص بخمسين مرّة من البحث.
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

const WEEK = 7 * 86400;
const ytHeaders = { Referer: "https://baczone.app/" };
const CHANNEL_ID = /^UC[\w-]{22}$/;

async function yt(path: string, params: Record<string, string>, key: string) {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  Object.entries({ ...params, key }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: ytHeaders });
  const d = (await r.json()) as Record<string, unknown> & { error?: { errors?: { reason?: string }[] } };
  if (!r.ok) {
    const reason = d.error?.errors?.[0]?.reason ?? String(r.status);
    throw new Error(reason);
  }
  return d;
}

type Snip = { title?: string; channelTitle?: string; videoOwnerChannelTitle?: string; thumbnails?: { medium?: { url?: string } } };

/** المدّة: وحدة واحدة للنتائج كلّها — تساعد الأستاذ على الاختيار */
async function withDurations(base: Omit<Item, "duration">[], key: string): Promise<Item[]> {
  const durations: Record<string, string> = {};
  if (base.length) {
    const vd = (await yt("videos", { part: "contentDetails", id: base.map((b) => b.id).join(",") }, key).catch(() => null)) as
      | { items?: { id: string; contentDetails?: { duration?: string } }[] } | null;
    vd?.items?.forEach((x) => { durations[x.id] = fmtDuration(x.contentDetails?.duration ?? ""); });
  }
  return base.map((b) => ({ ...b, duration: durations[b.id] ?? "" }));
}

const item = (id: string, sn: Snip | undefined) => ({
  id,
  title: decode(sn?.title ?? ""),
  channel: decode(sn?.videoOwnerChannelTitle ?? sn?.channelTitle ?? ""),
  thumb: sn?.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
});

export async function GET(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const uid = token ? await verifyFirebaseIdToken(token) : null;
  if (!uid) return json({ error: "auth" }, 401);

  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  const channel = params.get("channel") ?? "";
  const avatars = (params.get("avatars") ?? "").split(",").filter((c) => CHANNEL_ID.test(c)).slice(0, 50);

  let mode: "search" | "channel" | "avatars";
  if (avatars.length) mode = "avatars";
  else if (CHANNEL_ID.test(channel)) mode = "channel";
  else if (q.length >= 2) mode = "search";
  else return json({ items: [] });

  const key = process.env.YOUTUBE_API_KEY || process.env.GOOGLE_DRIVE_API_KEY;
  if (!key) return json({ error: "unavailable" }, 503);

  const tag = mode === "search" ? `q=${encodeURIComponent(q.toLowerCase())}` : mode === "channel" ? `c=${channel}` : `a=${avatars.join(",")}`;
  const cacheKey = new Request(`https://bz-cache.internal/yt-v2?${tag}`);
  const cache = edgeCache();
  const hit = await cache?.match(cacheKey).catch(() => undefined);
  if (hit) return json(await hit.json());

  try {
    let body: unknown;
    let ttl = WEEK;
    if (mode === "avatars") {
      const d = (await yt("channels", { part: "snippet", id: avatars.join(","), maxResults: "50" }, key)) as {
        items?: { id: string; snippet?: { thumbnails?: { default?: { url?: string } } } }[];
      };
      const map: Record<string, string> = {};
      d.items?.forEach((c) => { const u = c.snippet?.thumbnails?.default?.url; if (u) map[c.id] = u; });
      body = { avatars: map };
    } else if (mode === "channel") {
      // قائمة «الرفوعات» لكلّ قناة = UU + بقيّة معرّف القناة
      const d = (await yt("playlistItems", { part: "snippet", playlistId: "UU" + channel.slice(2), maxResults: "24" }, key)) as {
        items?: { snippet?: Snip & { resourceId?: { videoId?: string } } }[];
      };
      const base = (d.items ?? [])
        .filter((i) => i.snippet?.resourceId?.videoId && i.snippet.title !== "Private video" && i.snippet.title !== "Deleted video")
        .map((i) => item(i.snippet!.resourceId!.videoId!, i.snippet));
      const all = await withDurations(base, key);
      // نستبعد المقاطع القصيرة (أقلّ من دقيقتين) — لا تصلح لحصّة مشتركة
      const long = all.filter((x) => !/^[01]:\d\d$/.test(x.duration));
      body = { items: long.slice(0, 15) };
      ttl = 6 * 3600;
    } else {
      const d = (await yt("search", {
        part: "snippet", type: "video", maxResults: "12", q,
        videoEmbeddable: "true", safeSearch: "strict", relevanceLanguage: "ar", regionCode: "DZ",
      }, key)) as { items?: { id?: { videoId?: string }; snippet?: Snip }[] };
      const base = (d.items ?? []).filter((i) => i.id?.videoId).map((i) => item(i.id!.videoId!, i.snippet));
      body = { items: await withDurations(base, key) };
    }
    await cache?.put(cacheKey, new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttl}` },
    })).catch(() => {});
    return json(body);
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    console.error("[yt]", mode, reason);
    return json({ error: reason === "quotaExceeded" ? "quota" : "unavailable" }, 503);
  }
}
