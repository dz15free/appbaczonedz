import { NextRequest } from "next/server";
import { dbGet, dbSet, dbUpdate } from "@/lib/firebase/server-db";
import { tooMany } from "@/lib/firebase/server-auth";
import { HttpError, addUsage, deleteObject, fileUrl, headObject, isId, newVid, presignPut, quotaOf, requireUid } from "@/lib/video/server";
import { MAX_ROOM_FILE, roomFileType } from "@/lib/room-file-types";

/* ════════════════════════════════════════════════════════════
   /api/room-files/<action> — ملفّات الغرفة، من الجهاز مباشرة

   كان الرفع يمرّ بربط حساب Google في نافذة منبثقة: Google تمنعها داخل
   التطبيق، واللوحيّات تحجبها، فلا يستطيع الأستاذ رفع شيء. الآن يختار
   الملفّ فيُرفع إلى تخزيننا (R2) برابط موقّع لهذا الملفّ وحده.

     POST start    يتحقّق من الصلاحية والنوع والمساحة، ويُرجع رابط الرفع
     POST finish   يتحقّق من وصول الملفّ بحجمه، ثمّ يضيفه إلى الغرفة
     POST open     رابط مؤقّت للعرض أو التنزيل، لمن له دخول الغرفة وحده
     POST delete   يحذفه: صاحب الغرفة، أو من رفعه، أو admin

   `roomObjects/$id` يكتبها الخادم وحده (لا قاعدة لها، فالعملاء ممنوعون).
   ════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RoomObject { uid: string; roomId: string; key: string; name: string; size: number; status: "uploading" | "done"; createdAt: number }

const STALE = 2 * 3600 * 1000;
const ok = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function room(uid: string, roomId: unknown) {
  if (!isId(roomId)) throw new HttpError(400, "طلب غير صالح.");
  const [ownerId, paid, mod, role, banned, access] = await Promise.all([
    dbGet<string>(`rooms/${roomId}/ownerId`),
    dbGet<boolean>(`rooms/${roomId}/isPaid`),
    dbGet<unknown>(`roomLive/${roomId}/mods/${uid}`),
    dbGet<string>(`users/${uid}/role`),
    dbGet(`bannedUsers/${roomId}/${uid}`),
    dbGet(`userAccess/${uid}/room/${roomId}`),
  ]);
  if (!ownerId) throw new HttpError(404, "الغرفة غير موجودة.");
  const admin = role === "admin", owner = ownerId === uid, isMod = Boolean(mod);
  return {
    roomId, owner, admin,
    /* «القلم» يكتب على السبورة ولا يضيف ملفّات */
    canAdd: owner || admin || (mod === true && !banned),
    /* شرط قراءة الغرفة نفسه في القواعد، وبلا المطرودين */
    canSee: owner || admin || (!banned && (paid !== true || isMod || Boolean(access))),
  };
}

async function drop(id: string, o: RoomObject) {
  await deleteObject(o.key);
  await dbSet(`roomObjects/${id}`, null);
  await addUsage(o.uid, -o.size);
}

/** يحرّر ما تُرك: رفع لم يكتمل، أو ملفّ حُذف من غرفته أو حُذفت غرفته */
async function sweep(uid: string) {
  const all = await dbGet<Record<string, RoomObject>>("roomObjects");
  let left = 8;
  for (const [id, o] of Object.entries(all ?? {})) {
    if (o.uid !== uid || Date.now() - o.createdAt < STALE) continue;
    if (left-- <= 0) break;
    if (o.status === "uploading" || !(await dbGet(`rooms/${o.roomId}/files/${id}/r2`))) await drop(id, o);
  }
}

async function start(uid: string, b: Record<string, unknown>) {
  const r = await room(uid, b.roomId);
  if (!r.canAdd) throw new HttpError(403, "إضافة الملفّات لصاحب الغرفة ومشرفيها.");
  if (tooMany(`room-file:${uid}`, 60, 10 * 60_000)) throw new HttpError(429, "ملفّات كثيرة في وقت قصير. انتظر بضع دقائق.");
  const name = String(b.name ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(-140);
  const type = roomFileType(name);
  if (!type) throw new HttpError(415, "هذا النوع من الملفّات غير مقبول. ارفع PDF أو صورة أو Word أو PowerPoint أو Excel أو صوتاً أو فيديو.");
  const size = Math.floor(Number(b.size));
  if (!(size > 0)) throw new HttpError(400, "الملفّ فارغ.");
  if (size > MAX_ROOM_FILE) throw new HttpError(413, "أكبر حجم للملفّ الواحد 50 ميغابايت.");

  await sweep(uid).catch((e) => console.error("[room-files] sweep", e));
  const q = await quotaOf(uid);
  if (q.usedBytes + size > q.limitBytes) throw new HttpError(413, "امتلأت مساحتك. احذف ملفّات قديمة من غرفك ثمّ أعد المحاولة.");
  if (q.platformUsedBytes + size > q.platformLimitBytes) throw new HttpError(507, "مساحة المنصّة ممتلئة حالياً. راسل الإدارة.");

  const id = newVid(), key = `room-files/${r.roomId}/${id}.${type.ext}`;
  const url = await presignPut(key);
  await dbSet(`roomObjects/${id}`, { uid, roomId: r.roomId, key, name, size, status: "uploading", createdAt: Date.now() } satisfies RoomObject);
  await addUsage(uid, size);
  return { id, url };
}

async function own(uid: string, id: unknown): Promise<[string, RoomObject]> {
  const o = isId(id) ? await dbGet<RoomObject>(`roomObjects/${id}`) : null;
  if (!o) throw new HttpError(404, "الملفّ غير موجود. ربّما حُذف.");
  return [id as string, o];
}

async function finish(uid: string, b: Record<string, unknown>) {
  const [id, o] = await own(uid, b.id);
  if (o.uid !== uid) throw new HttpError(403, "هذا الملفّ ليس لك.");
  if (o.status === "done") return { id };
  const head = await headObject(o.key);
  if (!head) throw new HttpError(409, "لم يصل الملفّ كاملاً. أعد المحاولة.");
  /* الرابط الموقّع لا يحدّ الحجم، فنقارنه هنا بما حُجز له */
  if (head.size !== o.size) { await drop(id, o); throw new HttpError(409, "وصل الملفّ ناقصاً. أعد رفعه."); }
  if (!(await room(uid, o.roomId)).canAdd) { await drop(id, o); throw new HttpError(403, "إضافة الملفّات لصاحب الغرفة ومشرفيها."); }
  const by = await dbGet<string>(`users/${uid}/name`);
  await dbSet(`rooms/${o.roomId}/files/${id}`, { name: o.name, uploaderId: uid, uploaderName: by || "أستاذ", kind: "upload", r2: true, size: o.size, createdAt: Date.now() });
  await dbUpdate(`roomObjects/${id}`, { status: "done" });
  return { id };
}

async function open(uid: string, b: Record<string, unknown>) {
  const [, o] = await own(uid, b.id);
  if (o.status !== "done") throw new HttpError(404, "الملفّ لم يكتمل رفعه.");
  if (!(await room(uid, o.roomId)).canSee) throw new HttpError(403, "هذا الملفّ لمن يدخل الغرفة.");
  const type = roomFileType(o.name)?.mime ?? "application/octet-stream";
  const [url, download] = await Promise.all([fileUrl(o.key, type), fileUrl(o.key, type, o.name)]);
  return { url, download };
}

async function remove(uid: string, b: Record<string, unknown>) {
  const [id, o] = await own(uid, b.id);
  const r = await room(uid, o.roomId).catch((e) => { if (o.uid === uid) return null; throw e; });
  if (o.uid !== uid && !r?.owner && !r?.admin) throw new HttpError(403, "الحذف لصاحب الغرفة أو لمن رفع الملفّ.");
  await dbSet(`rooms/${o.roomId}/files/${id}`, null);
  await drop(id, o);
  return { ok: true };
}

const ACTIONS: Record<string, (uid: string, b: Record<string, unknown>) => Promise<unknown>> = { start, finish, open, delete: remove };

export async function POST(req: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  try {
    const { action } = await params;
    const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
    if (!run) return ok({ error: "طلب غير معروف." }, 404);
    const uid = await requireUid(req);
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b || typeof b !== "object") throw new HttpError(400, "طلب غير صالح.");
    return ok(await run(uid, b));
  } catch (e) {
    if (e instanceof HttpError) return ok({ error: e.message }, e.status);
    console.error("[room-files]", e);
    return ok({ error: "حدث خطأ في الخادم. أعد المحاولة." }, 500);
  }
}
