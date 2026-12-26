import { NextRequest } from "next/server";
import { dbGet, dbSet, isServerDbReady } from "@/lib/firebase/server-db";
import { bearerUid, isDbKey, tooMany, whoAmI } from "@/lib/firebase/server-auth";
import { peopleIndex, type PersonRow } from "@/lib/people-index";
import { avatarAsData, avatarKeyOf, mediaBucket, storeAvatar } from "@/lib/storage/media";

export const runtime = "nodejs";

/* الأشخاص من الفهرس المحفوظ بدل قاعدة البيانات (lib/people-index.ts):
     top?n=50        أعلى التلاميذ نقاطاً
     rank?points=120 رتبتي بين الجميع
     suggest?track=  زملاء من الشعبة
     teachers        أساتذة المنصّة
     avatar?uid=     صورة حساب واحد
     POST avatar     صورتي الجديدة: إلى R2، ورابطها في سجلّي
   للمسجَّلين وحدهم، كما في قواعد القاعدة. */

const reply = (body: unknown, seconds: number) =>
  Response.json(body, { headers: { "Cache-Control": `private, max-age=${seconds}`, Vary: "Authorization" } });

const DAY = 86_400;
/* ليست سرّاً يخصّ السائل، وترويسة الدخول تتبدّل كلّ ساعة: بلا Vary تبقى في
   المتصفّح يوماً كاملاً كما قُصد. */
const avatarReply = (url: string) =>
  Response.json({ url }, { headers: { "Cache-Control": `private, max-age=${url ? DAY : DAY / 4}` } });

/* التطبيق (Dart) يحفظ ما يصله على الهاتف: نعطيه الصورة نفسها لا رابطها، فتبقى
   عنده بلا إنترنت كما كانت. */
async function forApp(url: string): Promise<string> {
  const b = avatarKeyOf(url) ? mediaBucket() : null;
  return (b && (await avatarAsData(b, url).catch(() => null))) || url;
}

async function avatar(uid: string): Promise<string> {
  const shared = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const key = `https://avatar.baczone.internal/v1/${uid}`;
  const hit = await shared?.match(key).catch(() => undefined);
  if (hit) return hit.text();
  const v = await dbGet<string>(`users/${uid}/avatarUrl`);
  const url = typeof v === "string" ? v : "";
  await shared?.put(key, new Response(url, { headers: { "Cache-Control": `max-age=${url ? DAY : DAY / 4}` } })).catch(() => {});
  return url;
}

const card = (r: PersonRow) => ({ uid: r.uid, name: r.name, role: r.role, track: r.track || undefined });

export async function GET(req: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const me = await whoAmI(req);
  if (!me) return Response.json({ error: "سجّل الدخول أوّلاً." }, { status: 401 });
  if (tooMany(`people-api:${me}`, 400, 60_000)) return Response.json({ error: "محاولات كثيرة. انتظر دقيقة." }, { status: 429 });
  if (!isServerDbReady()) return Response.json({ error: "غير متاح." }, { status: 503 });
  const q = req.nextUrl.searchParams;
  try {
    if (action === "avatar") {
      const uid = q.get("uid");
      if (!isDbKey(uid)) return Response.json({ error: "معرّف غير صالح." }, { status: 400 });
      const url = await avatar(uid);
      return avatarReply(/^Dart\//.test(req.headers.get("user-agent") ?? "") ? await forApp(url) : url);
    }
    const rows = await peopleIndex();
    if (action === "top") {
      const n = Math.min(50, Math.max(1, Number(q.get("n")) || 50));
      const list = rows.filter((r) => r.role !== "teacher" && r.role !== "admin")
        .sort((a, b) => b.points - a.points).slice(0, n)
        .map((r) => ({ ...card(r), points: r.points, level: r.level, postCount: r.posts, commentCount: r.comments }));
      return reply({ people: list }, 600);
    }
    if (action === "rank") {
      const mine = Number(q.get("points")) || 0;
      return reply({ rank: 1 + rows.filter((r) => r.uid !== me && r.points > mine).length }, 600);
    }
    if (action === "teachers") {
      return reply({ people: rows.filter((r) => r.role === "teacher").map(card).sort((a, b) => a.name.localeCompare(b.name, "ar")) }, 600);
    }
    if (action === "suggest") {
      const track = (q.get("track") ?? "").trim();
      /* الإدارة تُستثنى: التواصل معها بالدعم لا بالصداقة */
      const same = track ? rows.filter((r) => r.track === track && r.uid !== me && r.role !== "admin") : [];
      /* بداية مختلفة لكلّ حساب: لا يُقترح الأشخاص أنفسهم على الجميع */
      const from = same.length ? [...me].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100_003, 7) % same.length : 0;
      return reply({ people: [...same.slice(from), ...same.slice(0, from)].slice(0, 60).map(card) }, 600);
    }
    return Response.json({ error: "غير موجود." }, { status: 404 });
  } catch {
    return Response.json({ error: "تعذّر التحميل." }, { status: 503 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  if ((await params).action !== "avatar") return Response.json({ error: "غير موجود." }, { status: 404 });
  const me = await bearerUid(req);
  if (!me) return Response.json({ error: "سجّل الدخول أوّلاً." }, { status: 401 });
  if (tooMany(`avatar-put:${me}`, 10, 60_000)) return Response.json({ error: "محاولات كثيرة. انتظر دقيقة." }, { status: 429 });
  const b = mediaBucket();
  if (!b || !isServerDbReady()) return Response.json({ error: "غير متاح." }, { status: 503 });
  try {
    const body = (await req.json()) as { dataUrl?: unknown };
    const url = await storeAvatar(b, me, body.dataUrl);
    if (!url) return Response.json({ error: "صورة غير صالحة." }, { status: 400 });
    /* حساب حُذف للتوّ ورمزه حيّ: لا نُنشئ له سجلّاً من صورة وحدها */
    if (!(await dbGet<string>(`users/${me}/name`))) return Response.json({ error: "الحساب غير موجود." }, { status: 404 });
    await dbSet(`users/${me}/avatarUrl`, url);
    return Response.json({ url }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "تعذّر الحفظ." }, { status: 503 });
  }
}
