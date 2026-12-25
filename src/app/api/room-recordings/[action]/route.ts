import { NextRequest } from "next/server";
import { dbGet, dbSet, dbUpdate } from "@/lib/firebase/server-db";
import { tooMany } from "@/lib/firebase/server-auth";
import { HttpError, addUsage, dbAdd, headObject, isId, newVid, playUrl, presignPut, quotaOf, requireUid } from "@/lib/video/server";
import { roomAccess } from "@/lib/storage/room-access";
import { REC_BYTES, REC_CAP, dropRecording, partKey, recPath, type Recording } from "@/lib/storage/recordings";

/* ════════════════════════════════════════════════════════════
   /api/room-recordings/<action> — تسجيل الحصص

     begin      يبدأ تسجيلاً (أو يكمل ما قطعه تحديث الصفحة): الأستاذ صاحب الغرفة
     part       رابط رفع مقطع بحجمه         part-done  وصل المقطع
     end        انتهى: ينتظر قرار صاحبه
     list       ما يحقّ لصاحب الطلب رؤيته: المنشور لمن في الغرفة، والكلّ لصاحبها
     open       روابط المشاهدة، بالشرط نفسه
     preview    لمن لم يدفع بعد: أسماء المنشور ومدّته، بلا معرّف ولا رابط
     publish · rename · delete    لصاحب الغرفة وللإدارة
     all · drop    للإدارة: كلّ تسجيلات المنصّة بأحجامها، وحذف أيّ واحد منها

   لا يراه تلميذ قبل أن ينشره الأستاذ، وفي الغرفة المدفوعة لا يراه إلّا من دفع.
   ════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ok = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const MAX_PART = 12 * 1024 * 1024, MAX_PARTS = 400, RESUME_MS = 6 * 3600_000;
type Body = Record<string, unknown>;

const teaches = (r: { role: string | null; owner: boolean; admin: boolean }) => (r.owner && r.role === "teacher") || r.admin;

async function mine(uid: string, b: Body) {
  if (!isId(b.recId)) throw new HttpError(400, "طلب غير صالح.");
  const r = await roomAccess(uid, b.roomId);
  if (!r.owner && !r.admin) throw new HttpError(403, "التسجيل لصاحب الغرفة.");
  const rec = await dbGet<Recording>(recPath(b.roomId as string, b.recId));
  if (!rec) throw new HttpError(404, "التسجيل غير موجود. ربّما حُذف.");
  return { roomId: b.roomId as string, recId: b.recId, rec };
}

async function space(uid: string, size: number) {
  const [q, all] = await Promise.all([quotaOf(uid), dbGet<number>(REC_BYTES)]);
  if (q.usedBytes + size > q.limitBytes) throw new HttpError(413, "امتلأت مساحتك. احذف تسجيلاً أو ملفّات قديمة ثمّ أعد المحاولة.");
  if (q.platformUsedBytes + size > q.platformLimitBytes || (all ?? 0) + size > REC_CAP) throw new HttpError(507, "مساحة التسجيلات ممتلئة حالياً. راسل الإدارة.");
}

async function begin(uid: string, b: Body) {
  if (b.recId !== undefined) {
    const { recId, rec } = await mine(uid, b);
    if (rec.uid !== uid || rec.status !== "rec" || Date.now() - rec.lastAt > RESUME_MS) throw new HttpError(410, "انتهى هذا التسجيل. ابدأ تسجيلاً جديداً.");
    return { recId, next: Math.max(-1, ...Object.keys(rec.parts ?? {}).map(Number)) + 1, ms: rec.ms };
  }
  const r = await roomAccess(uid, b.roomId);
  if (!teaches(r) || !r.owner) throw new HttpError(403, "تسجيل الحصص للأساتذة في غرفهم.");
  if (tooMany(`rec-begin:${uid}`, 12, 3600_000)) throw new HttpError(429, "محاولات كثيرة. انتظر قليلاً.");
  await space(uid, 1024 * 1024);
  const roomId = b.roomId as string;
  const [name, by] = await Promise.all([dbGet<string>(`rooms/${roomId}/name`), dbGet<string>(`users/${uid}/name`)]);
  const recId = newVid(), now = Date.now();
  await dbSet(recPath(roomId, recId), { uid, by: by || "أستاذ", title: String(name || "حصّة").slice(0, 100), at: now, lastAt: now, status: "rec", ms: 0, size: 0 } satisfies Recording);
  return { recId, next: 0, ms: 0 };
}

const index = (b: Body) => {
  const i = Number(b.i);
  if (!Number.isInteger(i) || i < 0 || i >= MAX_PARTS) throw new HttpError(400, "طلب غير صالح.");
  return i;
};

async function part(uid: string, b: Body) {
  const { roomId, recId, rec } = await mine(uid, b);
  const i = index(b), size = Math.floor(Number(b.size)), ms = Math.floor(Number(b.ms));
  if (rec.uid !== uid) throw new HttpError(403, "هذا التسجيل ليس لك.");
  if (rec.parts?.[i]?.ok) return { done: true };
  if (!(size > 0 && size <= MAX_PART) || !(ms > 0 && ms <= 600_000)) throw new HttpError(400, "مقطع غير صالح.");
  await space(uid, size);
  await dbSet(`${recPath(roomId, recId)}/parts/${i}`, { size, ms });
  return { url: await presignPut(partKey(roomId, recId, i), size) };
}

async function partDone(uid: string, b: Body) {
  const { roomId, recId, rec } = await mine(uid, b);
  const i = index(b), p = rec.parts?.[i];
  if (rec.uid !== uid || !p) throw new HttpError(404, "المقطع غير موجود.");
  if (p.ok) return { ok: true };
  const head = await headObject(partKey(roomId, recId, i));
  if (!head || head.size !== p.size) throw new HttpError(409, "لم يصل المقطع كاملاً.");
  const base = recPath(roomId, recId);
  await dbSet(`${base}/parts/${i}/ok`, true);
  await Promise.all([dbAdd(`${base}/ms`, p.ms), dbAdd(`${base}/size`, p.size), dbSet(`${base}/lastAt`, Date.now()), addUsage(uid, p.size), dbAdd(REC_BYTES, p.size)]);
  return { ok: true };
}

async function end(uid: string, b: Body) {
  const { roomId, recId, rec } = await mine(uid, b);
  if (rec.status === "rec") await dbUpdate(recPath(roomId, recId), { status: "draft" });
  return { ok: true };
}

const info = (id: string, r: Recording) => ({ id, title: r.title, at: r.at, ms: r.ms, size: r.size, /* أُغلقت الصفحة ولم يعد: التسجيل جاهز بما وصل منه */ status: r.status === "rec" && Date.now() - r.lastAt > RESUME_MS ? "draft" as const : r.status, by: r.by });

async function list(uid: string, b: Body) {
  const r = await roomAccess(uid, b.roomId), boss = r.owner || r.admin;
  if (!r.canSee) throw new HttpError(403, "التسجيلات لمن يدخل هذه الغرفة.");
  const all = Object.entries((await dbGet<Record<string, Recording>>(`roomRecordings/${b.roomId as string}`)) ?? {});
  return {
    canRecord: r.owner && teaches(r),
    list: all.filter(([, x]) => (boss ? x.size > 0 || x.status === "rec" : x.status === "published" && x.size > 0)).map(([id, x]) => info(id, x)).sort((a, z) => z.at - a.at),
  };
}

/* صفحة الشراء: يعرف التلميذ ما يشمله السعر قبل أن يدفع */
async function preview(uid: string, b: Body) {
  await roomAccess(uid, b.roomId);
  const all = Object.values((await dbGet<Record<string, Recording>>(`roomRecordings/${b.roomId as string}`)) ?? {});
  return { list: all.filter((x) => x.status === "published" && x.size > 0).sort((a, z) => z.at - a.at).map(({ title, at, ms }) => ({ title, at, ms })) };
}

async function open(uid: string, b: Body) {
  if (!isId(b.recId)) throw new HttpError(400, "طلب غير صالح.");
  const r = await roomAccess(uid, b.roomId);
  if (!r.canSee) throw new HttpError(403, "هذا التسجيل لمن يدخل هذه الغرفة.");
  const roomId = b.roomId as string, rec = await dbGet<Recording>(recPath(roomId, b.recId));
  if (!rec || (rec.status !== "published" && !r.owner && !r.admin)) throw new HttpError(404, "التسجيل غير متاح. ربّما حذفه الأستاذ أو لم ينشره بعد.");
  const parts = Object.entries(rec.parts ?? {}).map(([i, p]) => ({ i: Number(i), ...p })).filter((p) => p.ok).sort((a, z) => a.i - z.i);
  const recId = b.recId;
  return { rec: info(recId, rec), segs: await Promise.all(parts.map(async (p) => ({ i: p.i, ms: p.ms, url: await playUrl(partKey(roomId, recId, p.i)) }))) };
}

async function publish(uid: string, b: Body) {
  const { roomId, recId, rec } = await mine(uid, b);
  if (!rec.size) throw new HttpError(409, "لم يصل من هذا التسجيل شيء بعد. انتظر اكتمال الرفع.");
  await dbUpdate(recPath(roomId, recId), { status: b.on === false ? "draft" : "published" });
  return { ok: true };
}

async function rename(uid: string, b: Body) {
  const { roomId, recId } = await mine(uid, b);
  const title = String(b.title ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100);
  if (!title) throw new HttpError(400, "اكتب اسماً للتسجيل.");
  await dbUpdate(recPath(roomId, recId), { title });
  return { ok: true };
}

async function remove(uid: string, b: Body) {
  const { roomId, recId, rec } = await mine(uid, b);
  await dropRecording(roomId, recId, rec);
  return { ok: true };
}

async function admin(uid: string) {
  if ((await dbGet<string>(`users/${uid}/role`)) !== "admin") throw new HttpError(403, "هذه الصفحة للإدارة.");
}

async function all(uid: string) {
  await admin(uid);
  const [tree, used] = await Promise.all([dbGet<Record<string, Record<string, Recording>>>("roomRecordings"), dbGet<number>(REC_BYTES)]);
  const list = await Promise.all(Object.entries(tree ?? {}).map(async ([roomId, recs]) => {
    const room = await dbGet<string>(`rooms/${roomId}/name`);
    return Object.entries(recs).map(([id, r]) => ({ ...info(id, r), roomId, room }));
  }));
  return { list: list.flat().sort((a, z) => z.at - a.at), usedBytes: Math.max(0, used ?? 0), capBytes: REC_CAP };
}

/* بلا roomAccess: تسجيل غرفة حُذفت يُحذف من هنا أيضاً */
async function drop(uid: string, b: Body) {
  await admin(uid);
  if (!isId(b.roomId) || !isId(b.recId)) throw new HttpError(400, "طلب غير صالح.");
  const rec = await dbGet<Recording>(recPath(b.roomId, b.recId));
  if (!rec) return { ok: true, freedBytes: 0 };
  if (info(b.recId, rec).status === "rec") throw new HttpError(409, "الحصّة تُسجَّل الآن. احذفه بعد أن تنتهي.");
  await dropRecording(b.roomId, b.recId, rec);
  return { ok: true, freedBytes: rec.size || 0 };
}

const ACTIONS: Record<string, (uid: string, b: Body) => Promise<unknown>> = { begin, part, "part-done": partDone, end, list, preview, open, publish, rename, delete: remove, all, drop };

export async function POST(req: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  try {
    const { action } = await params;
    const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
    if (!run) return ok({ error: "طلب غير معروف." }, 404);
    const uid = await requireUid(req);
    const b = (await req.json().catch(() => null)) as Body | null;
    if (!b || typeof b !== "object") throw new HttpError(400, "طلب غير صالح.");
    return ok(await run(uid, b));
  } catch (e) {
    if (e instanceof HttpError) return ok({ error: e.message }, e.status);
    console.error("[room-recordings]", e);
    return ok({ error: "حدث خطأ في الخادم. أعد المحاولة." }, 500);
  }
}
