import { NextRequest } from "next/server";
import { dbGet, dbSet, dbUpdate } from "@/lib/firebase/server-db";
import { tooMany } from "@/lib/firebase/server-auth";
import { STUDENT_LIMIT, HttpError, addUsage, fileUrl, headObject, isId, newVid, presignPut, quotaOf, requireUid } from "@/lib/video/server";
import { roomAccess as room } from "@/lib/storage/room-access";
import { WORK_TTL, dropUpload, type Upload } from "@/lib/storage/uploads";
import { MAX_GROUP_FILE, MAX_ROOM_FILE, MAX_WORK_FILE, ROOM_VIDEO_UPLOAD, isVideoFile, isWorkType, roomFileType, sizeText } from "@/lib/room-file-types";

/* ════════════════════════════════════════════════════════════
   /api/room-files/<action> — ما يُرفع من الجهاز مباشرة

   كان الرفع يمرّ بربط حساب Google في نافذة منبثقة: Google تمنعها داخل
   التطبيق، واللوحيّات تحجبها. الآن يختار الملفّ فيُرفع إلى تخزيننا (R2)
   برابط موقّع لهذا الملفّ وحده وبحجمه.

     POST start    يتحقّق من الصلاحية والنوع والمساحة، ويُرجع رابط الرفع
     POST finish   يتحقّق من وصول الملفّ بحجمه، ثمّ يضيفه إلى قائمته
     POST open     رابط مؤقّت للعرض أو التنزيل، لمن له حقّ رؤيته وحده
     POST delete   يحذفه: صاحب المكان، أو من رفعه، أو admin
     POST drive    هل يفتح رابط Drive هذا لأيّ شخص؟ وما اسم الملفّ

   الأنواع (`kind`) وما يراه كلّ واحد: انظر lib/storage/uploads.ts
   ════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ok = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function group(uid: string, groupId: unknown) {
  if (!isId(groupId)) throw new HttpError(400, "طلب غير صالح.");
  const [ownerId, member, role] = await Promise.all([
    dbGet<string>(`groups/${groupId}/ownerId`), dbGet(`groupMembers/${groupId}/${uid}`), dbGet<string>(`users/${uid}/role`),
  ]);
  if (!ownerId) throw new HttpError(404, "المجموعة غير موجودة.");
  const admin = role === "admin", owner = ownerId === uid, inside = owner || Boolean(member);
  return { owner, admin, role, canAdd: inside, canSee: inside || admin };
}

const NOT_ADD = {
  room: "إضافة الملفّات لصاحب الغرفة ومشرفيها.",
  task: "إضافة الملفّات لصاحب الغرفة ومشرفيها.",
  work: "ادخل الغرفة أوّلاً ثمّ أضف ورقتك.",
  group: "انضمّ إلى المجموعة لترفع فيها.",
} as const;

/** هل لصاحب الطلب أن يضيف هذا النوع في هذا المكان؟ */
async function mayAdd(uid: string, o: Pick<Upload, "kind" | "roomId" | "groupId">) {
  if (o.kind === "group") return group(uid, o.groupId);
  const r = await room(uid, o.roomId);
  if (o.kind !== "work") return r;
  /* ورقة تلميذ: فقط وفي الغرفة محاكاة أو تحدٍّ */
  if (r.canSee && !(await dbGet(`roomLive/${o.roomId}/exam/startedAt`)) && !(await dbGet(`roomLive/${o.roomId}/challenge/createdAt`)))
    throw new HttpError(409, "لا يوجد امتحان أو تحدٍّ مفتوح الآن.");
  return { ...r, canAdd: r.canSee };
}

async function start(uid: string, b: Record<string, unknown>) {
  const kind = b.groupId ? "group" : b.kind === "work" || b.kind === "task" ? b.kind : "room";
  const place = kind === "group" ? { groupId: b.groupId as string } : { roomId: b.roomId as string };
  const r = await mayAdd(uid, { kind, ...place });
  if (!r.canAdd) throw new HttpError(403, NOT_ADD[kind]);
  if (tooMany(`room-file:${uid}`, 60, 10 * 60_000)) throw new HttpError(429, "ملفّات كثيرة في وقت قصير. انتظر بضع دقائق.");
  const name = String(b.name ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(-140);
  const type = roomFileType(name), paper = kind === "work" || kind === "task";
  /* التطبيق يعرض هذه الرسالة كما هي */
  if (kind === "room" && !ROOM_VIDEO_UPLOAD && isVideoFile(name)) throw new HttpError(415, "الفيديو يُضاف برابط: ارفعه إلى Google Drive، اجعله متاحاً «لأيّ شخص لديه الرابط»، ثمّ ألصق رابطه هنا.");
  if (!type || (paper && !isWorkType(name))) throw new HttpError(415, paper ? "أرفق صورة أو PDF أو Word." : "هذا النوع من الملفّات غير مقبول. ارفع PDF أو صورة أو Word أو PowerPoint أو Excel أو صوتاً أو فيديو.");
  const size = Math.floor(Number(b.size)), max = paper ? MAX_WORK_FILE : kind === "group" ? MAX_GROUP_FILE : MAX_ROOM_FILE;
  if (!(size > 0)) throw new HttpError(400, "الملفّ فارغ.");
  if (size > max) throw new HttpError(413, `أكبر حجم للملفّ الواحد ${sizeText(max)}.`);

  const q = await quotaOf(uid);
  /* الحصّة الكبيرة للأساتذة. التلميذ يكفيه القليل، وأوراقه تُحذف بعد شهر */
  const limit = r.role === "teacher" || r.role === "admin" ? q.limitBytes : Math.min(q.limitBytes, STUDENT_LIMIT);
  if (q.usedBytes + size > limit) throw new HttpError(413, "امتلأت مساحتك. احذف ملفّات قديمة ثمّ أعد المحاولة.");
  if (q.platformUsedBytes + size > q.platformLimitBytes) throw new HttpError(507, "مساحة المنصّة ممتلئة حالياً. راسل الإدارة.");

  const id = newVid(), now = Date.now();
  const key = `${kind === "group" ? `group-files/${place.groupId}` : `${paper ? "room-work" : "room-files"}/${place.roomId}`}/${id}.${type.ext}`;
  const url = await presignPut(key, size);
  await dbSet(`roomObjects/${id}`, { uid, kind, ...place, key, name, size, status: "uploading", createdAt: now, ...(paper ? { expiresAt: now + WORK_TTL } : {}) } satisfies Upload);
  await addUsage(uid, size);
  return { id, url };
}

async function own(uid: string, id: unknown): Promise<[string, Upload]> {
  const o = isId(id) ? await dbGet<Upload>(`roomObjects/${id}`) : null;
  if (!o) throw new HttpError(404, "الملفّ غير موجود. ربّما حُذف أو انتهت مدّته.");
  return [id as string, o];
}

async function finish(uid: string, b: Record<string, unknown>) {
  const [id, o] = await own(uid, b.id);
  if (o.uid !== uid) throw new HttpError(403, "هذا الملفّ ليس لك.");
  if (o.status === "done") return { id };
  const head = await headObject(o.key);
  if (!head) throw new HttpError(409, "لم يصل الملفّ كاملاً. أعد المحاولة.");
  if (head.size !== o.size) { await dropUpload(id, o); throw new HttpError(409, "وصل الملفّ ناقصاً. أعد رفعه."); }
  /* ورقة بدأ رفعها قبل نهاية الوقت بلحظات: تُقبل ولو أُغلق الامتحان أثناءه */
  if (o.kind !== "work" && !(await mayAdd(uid, o)).canAdd) { await dropUpload(id, o); throw new HttpError(403, NOT_ADD[o.kind ?? "room"]); }
  if (!o.kind || o.kind === "room" || o.kind === "group") {
    const by = await dbGet<string>(`users/${uid}/name`);
    const row = { name: o.name, uploaderId: uid, r2: true, size: o.size, createdAt: Date.now() };
    if (o.kind === "group") await dbSet(`groupFiles/${o.groupId}/${id}`, { ...row, uploaderName: by || "تلميذ" });
    else await dbSet(`rooms/${o.roomId}/files/${id}`, { ...row, uploaderName: by || "أستاذ", kind: "upload" });
  }
  await dbUpdate(`roomObjects/${id}`, { status: "done" });
  return { id };
}

async function open(uid: string, b: Record<string, unknown>) {
  const [, o] = await own(uid, b.id);
  if (o.status !== "done") throw new HttpError(404, "الملفّ لم يكتمل رفعه.");
  if (o.expiresAt && o.expiresAt < Date.now()) throw new HttpError(404, "انتهت مدّة هذا الملفّ (30 يوماً).");
  if (o.uid !== uid || !o.kind || o.kind === "room" || o.kind === "group") {
    const r = o.kind === "group" ? await group(uid, o.groupId) : await room(uid, o.roomId);
    /* ورقة التلميذ لصاحبها ولصاحب الغرفة: لا يراها زملاؤه */
    if (o.kind === "work" ? !r.owner && !r.admin : !r.canSee) throw new HttpError(403, o.kind === "group" ? "هذا الملفّ لأعضاء المجموعة. انضمّ إليها لتفتحه." : o.kind === "work" ? "هذه الورقة لصاحبها وللأستاذ." : "هذا الملفّ لمن يدخل الغرفة.");
  }
  const type = roomFileType(o.name)?.mime ?? "application/octet-stream";
  const [url, download] = await Promise.all([fileUrl(o.key, type), fileUrl(o.key, type, o.name)]);
  return { url, download };
}

async function remove(uid: string, b: Record<string, unknown>) {
  const [id, o] = await own(uid, b.id);
  const r = await (o.kind === "group" ? group(uid, o.groupId) : room(uid, o.roomId)).catch((e) => { if (o.uid === uid) return null; throw e; });
  const boss = Boolean(r?.owner || r?.admin);
  if (o.uid !== uid && !boss) throw new HttpError(403, "الحذف لصاحب المكان أو لمن رفع الملفّ.");
  /* ورقة سُلّمت لا يسحبها صاحبها: الأستاذ يصحّحها */
  if (o.kind === "work" && !boss && JSON.stringify((await dbGet(`roomExamPapers/${o.roomId}/${uid}/attachments`)) ?? "").includes(id))
    throw new HttpError(403, "سُلّمت هذه الورقة، فلا تُحذف.");
  if (o.kind === "group") await dbSet(`groupFiles/${o.groupId}/${id}`, null);
  else if (!o.kind || o.kind === "room") await dbSet(`rooms/${o.roomId}/files/${id}`, null);
  await dropUpload(id, o);
  return { ok: true };
}

const plainText = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** نفتح صفحة الملفّ بلا حساب، كما يفتحها التلميذ. تعثّر الفحص لا يمنع الإضافة: `unknown` */
async function drive(uid: string, b: Record<string, unknown>) {
  const id = String(b.id ?? "");
  if (!/^[\w-]{20,120}$/.test(id)) throw new HttpError(400, "رابط غير صالح.");
  if (tooMany(`drive-check:${uid}`, 40, 10 * 60_000)) return { state: "unknown" };
  try {
    const r = await fetch(`https://drive.google.com/file/d/${id}/view`, { redirect: "manual", signal: AbortSignal.timeout(7000), cache: "no-store" });
    if (r.status === 404 || r.status === 400) return { state: "missing" };
    if (r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400 && /accounts\.google\.com/.test(r.headers.get("location") ?? ""))) return { state: "private" };
    if (r.status !== 200) return { state: "unknown" };
    const name = /<meta property="og:title" content="([^"]{1,300})"/.exec(await r.text())?.[1];
    return name ? { state: "ok", name: plainText(name).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 140) } : { state: "unknown" };
  } catch { return { state: "unknown" }; }
}

const ACTIONS: Record<string, (uid: string, b: Record<string, unknown>) => Promise<unknown>> = { start, finish, open, delete: remove, drive };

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
