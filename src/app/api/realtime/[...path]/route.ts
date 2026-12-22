import { NextRequest } from "next/server";
import { bearerUid, isAdminRequest, tooMany } from "@/lib/firebase/server-auth";

/* ════════════════════════════════════════════════════════════
   خادم وسيط لـ Cloudflare Realtime — يبقي الأسرار في الخادم فقط

   متغيّرات البيئة (Vercel → Settings → Environment Variables):

     CLOUDFLARE_REALTIME_APP_ID        إلزامي — من لوحة Cloudflare › Realtime › SFU
     CLOUDFLARE_REALTIME_APP_SECRET    إلزامي — يظهر مرّة واحدة عند إنشاء التطبيق
     CLOUDFLARE_TURN_KEY_ID            اختياري — Cloudflare › Realtime › TURN
     CLOUDFLARE_TURN_KEY_API_TOKEN     اختياري — مع السابق: يمرّر الصوت عبر الشبكات
                                        التي تحجب UDP (مدارس، شركات)

   فتح جلسة صوت وخوادم TURN لأصحاب الحسابات فقط: كلاهما يُحسب على حصّتك.

   حارس ميزانية مشاركة الشاشة (اختياري، مجّاني):
     CLOUDFLARE_ACCOUNT_ID             معرّف الحساب (اختياري: يُؤخذ من R2_ACCOUNT_ID)
     CLOUDFLARE_ANALYTICS_TOKEN        رمز API بصلاحية «Account Analytics: Read» فقط
     REALTIME_FREE_GB=1000             الحصّة المجّانية الشهرية (SFU وTURN معاً)
     SCREEN_SHARE_STOP_PCT=85          توقف المشاركات الجديدة عند هذه النسبة
     SCREEN_SHARE_DISABLED=1           يوقف مشاركة الشاشة كلّياً (الصوت لا يتأثّر)

   نقاط مساعدة:
     GET /api/realtime/health  → هل الصوت مُعدّ؟ (افتحها في المتصفّح للتشخيص)
     GET /api/realtime/ice     → خوادم STUN/TURN للعميل
     GET /api/realtime/usage   → استهلاك الشهر وحالة حارس الشاشة (لوحة الإدارة)
   ════════════════════════════════════════════════════════════ */
const BASE = "https://rtc.live.cloudflare.com/v1";
const APP_ID = process.env.CLOUDFLARE_REALTIME_APP_ID;
const APP_SECRET = process.env.CLOUDFLARE_REALTIME_APP_SECRET;
const TURN_ID = process.env.CLOUDFLARE_TURN_KEY_ID;
const TURN_TOKEN = process.env.CLOUDFLARE_TURN_KEY_API_TOKEN;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STUN: RTCIceServer = { urls: "stun:stun.cloudflare.com:3478" };

/* 🐛 كان الوسيط يُمرّر **أيّ** مسار إلى حساب Cloudflare بسرّك:
   `/api/realtime/<أيّ شيء>`. الآن قائمة بيضاء بما يحتاجه الصوت فعلاً. */
const SID = "[A-Za-z0-9_-]{8,128}";
const ALLOWED: { method: string; re: RegExp }[] = [
  { method: "POST", re: new RegExp(`^sessions/new$`) },
  { method: "POST", re: new RegExp(`^sessions/${SID}/tracks/new$`) },
  { method: "PUT", re: new RegExp(`^sessions/${SID}/renegotiate$`) },
  { method: "PUT", re: new RegExp(`^sessions/${SID}/tracks/close$`) },
  // طبقة الشاشة عند المشاهد (simulcast) — انظر setScreenLayer
  { method: "PUT", re: new RegExp(`^sessions/${SID}/tracks/update$`) },
  { method: "GET", re: new RegExp(`^sessions/${SID}$`) },
];

/* ════════════════════════════════════════════════════════════
   حارس الميزانية

   SFU وTURN يتقاسمان 1000 GB مجّانية في الشهر، وبعدها 0.05$ لكل GB.
   الصوت خفيف جدّاً؛ الشاشة هي ما قد يستهلك. فنقرأ استهلاك الشهر من
   تحليلات Cloudflare (مخزَّن 10 دقائق)، ونرفض **مشاركات الشاشة الجديدة**
   عند 85٪ — فلا مصاريف بلا قرار صاحب المنصّة. الصوت لا يُمسّ أبداً.
   ════════════════════════════════════════════════════════════ */
/* معرّف الحساب موجود أصلاً في wrangler.toml باسم R2_ACCOUNT_ID (الحساب نفسه)،
   فلا حاجة لإضافته من اللوحة — يكفي الرمز وحده. */
const CF_ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID;
const CF_ANALYTICS = process.env.CLOUDFLARE_ANALYTICS_TOKEN;
const FREE_GB = Number(process.env.REALTIME_FREE_GB || 1000);
const STOP_PCT = Number(process.env.SCREEN_SHARE_STOP_PCT || 85);
const SCREEN_OFF = process.env.SCREEN_SHARE_DISABLED === "1";

type Usage = {
  configured: boolean;
  month: string;
  sfuGB: number | null;
  turnGB: number | null;
  usedGB: number;
  freeGB: number;
  stopAtGB: number;
  blocked: boolean;
  disabled: boolean;
  checkedAt: number;
  error?: string;
};
let usageCache: Usage | null = null;

async function egressGB(dataset: string, from: string, to: string): Promise<number> {
  const query = `query($a:String!,$from:Date!,$to:Date!){viewer{accounts(filter:{accountTag:$a}){${dataset}(limit:1,filter:{date_geq:$from,date_leq:$to}){sum{egressBytes}}}}}`;
  const r = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${CF_ANALYTICS}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { a: CF_ACCOUNT, from, to } }),
    cache: "no-store",
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || d?.errors?.length) throw new Error(d?.errors?.[0]?.message || `graphql ${r.status}`);
  const rows = d?.data?.viewer?.accounts?.[0]?.[dataset] ?? [];
  const bytes = rows.reduce((n: number, row: { sum?: { egressBytes?: number } }) => n + (row?.sum?.egressBytes ?? 0), 0);
  return bytes / 1e9;
}

async function realtimeUsage(force = false): Promise<Usage> {
  const now = Date.now();
  if (usageCache && now - usageCache.checkedAt < (force ? 60_000 : 10 * 60_000)) return usageCache;
  const d = new Date();
  const month = d.toISOString().slice(0, 7);
  const from = `${month}-01`;
  const to = d.toISOString().slice(0, 10);
  const stopAtGB = Math.round(FREE_GB * STOP_PCT) / 100;
  const base = { month, freeGB: FREE_GB, stopAtGB, disabled: SCREEN_OFF, checkedAt: now };
  if (!CF_ACCOUNT || !CF_ANALYTICS) {
    usageCache = { ...base, configured: false, sfuGB: null, turnGB: null, usedGB: 0, blocked: false };
    return usageCache;
  }
  const errors: string[] = [];
  const [sfu, turn] = await Promise.all([
    egressGB("callsUsageAdaptiveGroups", from, to).catch((e) => { errors.push(`sfu: ${e.message}`); return null; }),
    egressGB("callsTurnUsageAdaptiveGroups", from, to).catch((e) => { errors.push(`turn: ${e.message}`); return null; }),
  ]);
  const usedGB = (sfu ?? 0) + (turn ?? 0);
  usageCache = {
    ...base, configured: true, sfuGB: sfu, turnGB: turn, usedGB,
    blocked: usedGB >= stopAtGB,
    error: errors.length ? errors.join(" · ") : undefined,
  };
  return usageCache;
}

/** طلب نشرٍ لمسار شاشة محلّي؟ (اسمه يبدأ بـ screen-) */
function isScreenPublish(joined: string, body: string | undefined) {
  if (!body || !/^sessions\/[^/]+\/tracks\/new$/.test(joined)) return false;
  try {
    const b = JSON.parse(body);
    return Array.isArray(b?.tracks) && b.tracks.some(
      (t: { location?: string; trackName?: string }) => t?.location === "local" && String(t?.trackName ?? "").startsWith("screen-"),
    );
  } catch { return false; }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function proxy(req: NextRequest, path: string[]) {
  if (!APP_ID || !APP_SECRET) {
    return json({
      error: "Realtime not configured",
      code: "not_configured",
      hint: "أضف CLOUDFLARE_REALTIME_APP_ID و CLOUDFLARE_REALTIME_APP_SECRET في Vercel ثمّ أعد النشر.",
    }, 503);
  }
  const joined = path.join("/");
  if (!ALLOWED.some((a) => a.method === req.method && a.re.test(joined))) {
    return json({ error: "Not allowed", code: "forbidden_path" }, 404);
  }

  /* 🔒 الجلسة لصاحب حساب، وما بعدها يحتاج معرّفها (عشوائي طويل) */
  if (joined === "sessions/new") {
    const uid = await bearerUid(req);
    if (!uid) return json({ error: "Unauthorized", code: "unauthorized" }, 401);
    if (tooMany(`rt:${uid}`, 120, 10 * 60_000)) return json({ error: "Too many sessions", code: "rate_limited" }, 429);
  }

  const body = req.method === "GET" ? undefined : await req.text();

  if (isScreenPublish(joined, body)) {
    if (SCREEN_OFF) return json({ error: "Screen sharing is disabled", code: "screen_disabled" }, 429);
    const u = await realtimeUsage().catch(() => null);
    if (u?.blocked) {
      return json({ error: `Monthly realtime usage ${u.usedGB.toFixed(1)} GB ≥ ${u.stopAtGB} GB`, code: "screen_budget" }, 429);
    }
  }
  try {
    const res = await fetch(`${BASE}/apps/${APP_ID}/${joined}`, {
      method: req.method,
      headers: {
        Authorization: `Bearer ${APP_SECRET}`,
        "Content-Type": "application/json",
      },
      body: body && body.length ? body : undefined,
      cache: "no-store",
    });
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      return json({
        error: "Cloudflare rejected the credentials",
        code: "bad_credentials",
        hint: "تحقّق من صحّة CLOUDFLARE_REALTIME_APP_ID و CLOUDFLARE_REALTIME_APP_SECRET.",
      }, 502);
    }
    return new Response(text || "{}", {
      status: res.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return json({ error: "Cannot reach Cloudflare Realtime", code: "upstream_unreachable" }, 502);
  }
}

/* ── خوادم ICE ──
   المتصفّحات تحجب المنفذ 53، ومحاولته تُبطئ الاتصال ثوانٍ قبل أن
   تفشل، فيُستبعد كما توصي Cloudflare. */
function dropPort53(servers: RTCIceServer[]): RTCIceServer[] {
  return servers
    .map((s) => {
      const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u));
      return urls.length ? { ...s, urls } : null;
    })
    .filter(Boolean) as RTCIceServer[];
}

async function iceServers(): Promise<RTCIceServer[]> {
  if (!TURN_ID || !TURN_TOKEN) return [STUN];
  const base = `${BASE}/turn/keys/${TURN_ID}/credentials`;
  const headers = { Authorization: `Bearer ${TURN_TOKEN}`, "Content-Type": "application/json" };
  try {
    const r = await fetch(`${base}/generate-ice-servers`, {
      method: "POST", headers, body: JSON.stringify({ ttl: 86400 }), cache: "no-store",
    });
    if (r.ok) {
      const d = await r.json();
      if (Array.isArray(d?.iceServers) && d.iceServers.length) return dropPort53([STUN, ...d.iceServers]);
    }
    /* الصيغة الأقدم: كائن واحد لا مصفوفة */
    const r2 = await fetch(`${base}/generate`, {
      method: "POST", headers, body: JSON.stringify({ ttl: 86400 }), cache: "no-store",
    });
    if (r2.ok) {
      const d2 = await r2.json();
      if (d2?.iceServers?.urls) return dropPort53([STUN, d2.iceServers]);
    }
  } catch { /* نرجع إلى STUN */ }
  return [STUN];
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function GET(req: NextRequest, ctx: Ctx) {
  const path = (await ctx.params).path;
  if (path.length === 1 && path[0] === "health") {
    return json({
      voice: Boolean(APP_ID && APP_SECRET) ? "configured" : "missing CLOUDFLARE_REALTIME_APP_ID / CLOUDFLARE_REALTIME_APP_SECRET",
      turn: Boolean(TURN_ID && TURN_TOKEN) ? "configured" : "not configured (optional)",
      authRequired: true,
    });
  }
  if (path.length === 1 && path[0] === "usage") {
    if (!(await isAdminRequest(req))) return json({ error: "Forbidden", code: "forbidden" }, 403);
    const u = await realtimeUsage(req.nextUrl.searchParams.get("refresh") === "1");
    return json(u);
  }
  if (path.length === 1 && path[0] === "ice") {
    /* بلا حساب: STUN وحده (مجّاني وعامّ). TURN يُحسب على الحصّة. */
    const uid = await bearerUid(req);
    const allowed = uid && !tooMany(`ice:${uid}`, 60, 10 * 60_000);
    return json({ iceServers: allowed ? await iceServers() : [STUN] });
  }
  return proxy(req, path);
}
