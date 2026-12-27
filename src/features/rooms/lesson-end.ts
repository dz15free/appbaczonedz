import "server-only";
import { dbGet, dbUpdate } from "@/lib/firebase/server-db";
import { pushEnded, pushIndex, withdrawAll } from "@/lib/push-all";
import { BEAT_MAX, ENDED_TYPE, LESSON_TYPE, endCast, endedText, watchCast, type LessonCast } from "@/features/rooms/lesson-notice";

/* ════════════════════════════════════════════════════════════
   إشعار الحصّة ينتهي مع الحصّة

   كان «مباشر الآن» وزرّ «دخول» يبقيان ساعتين ولو حُذفت الغرفة. هنا
   تُحدَّث البطاقة من ثلاثة أبواب: حذف الغرفة أو إنهاؤها من الإدارة،
   وإلغاء الأستاذ موعده، ومراقبة كلّ 3 دقائق لمن خرج ولم يعد.
   ════════════════════════════════════════════════════════════ */

type Casts = Record<string, LessonCast>;
const casts = async () => (await dbGet<Casts>("broadcasts")) ?? {};

async function tellDevices(ended: LessonCast[]) {
  if (!ended.length) return;
  const users = await pushIndex();
  for (const c of ended) {
    await pushEnded(Object.values(users).filter((u) => u.role !== "teacher"), {
      title: "انتهت الحصّة", body: endedText(c).replace(/^انتهت الحصّة:? ?(— )?/, ""), link: `/rooms/${c.roomId}?from=notice`, tag: `room-${c.roomId}`, ttl: 600,
    });
  }
}

/** موعد أُلغي أو حُذفت غرفته: لا يبقى «حصّة جديدة» على الهاتف */
async function withdrawPlans(roomIds: string[]) {
  if (!roomIds.length) return;
  const users = Object.values(await pushIndex()).filter((u) => u.role !== "teacher");
  for (const id of new Set(roomIds)) await withdrawAll(users, `room-${id}`, 200);
}

/** غرف أُنهيت أو حُذفت: بطاقة «مباشر» تصير «انتهت»، وبطاقة موعد غرفة محذوفة تُزال */
export async function endLessons(roomIds: string[], by: "closed" | "deleted"): Promise<void> {
  const ids = new Set(roomIds), now = Date.now();
  const write: Record<string, unknown> = {};
  const ended: LessonCast[] = [], plans: string[] = [];
  for (const [id, c] of Object.entries(await casts())) {
    if (!c?.roomId || !ids.has(c.roomId)) continue;
    if (c.type === LESSON_TYPE.live && (c.expiresAt ?? 0) > now) { write[`broadcasts/${id}`] = { ...c, ...endCast(c, by, now) }; ended.push(c); }
    else if (by === "deleted" && c.type === LESSON_TYPE.plan) { write[`broadcasts/${id}`] = null; plans.push(c.roomId); }
    else if (by === "deleted" && c.type === ENDED_TYPE) write[`broadcasts/${id}/endedBy`] = by;
  }
  for (const id of ids) {
    write[`roomNotify/away/${id}`] = null;
    if (by === "deleted") write[`roomNotify/rooms/${id}`] = null;
  }
  await dbUpdate("", write);
  await tellDevices(ended);
  await withdrawPlans(plans);
}

/** ألغى الأستاذ موعده: لا يبقى إشعار بحصّة لن تكون */
export async function dropPlan(roomId: string): Promise<void> {
  const gone = Object.entries(await casts()).filter(([, c]) => c?.roomId === roomId && c.type === LESSON_TYPE.plan);
  if (!gone.length) return;
  await dbUpdate("broadcasts", Object.fromEntries(gone.map(([id]) => [id, null])));
  await withdrawPlans([roomId]);
}

/** يناديها المؤقّت. بلا حصّة مباشرة لا تقرأ إلّا سجلّ البثّ، وهو صغير */
export async function watchLessons(now = Date.now()) {
  const open = Object.entries(await casts()).filter(([, c]) =>
    c?.roomId && c.fromUid && (c.expiresAt ?? 0) > now && (c.type === LESSON_TYPE.live || (c.type === ENDED_TYPE && c.endedBy === "away")));
  if (!open.length) return { live: 0, ended: 0 };
  const away = (await dbGet<Record<string, number>>("roomNotify/away")) ?? {};
  const write: Record<string, unknown> = {};
  const ended: LessonCast[] = [];
  await Promise.all(open.map(async ([id, c]) => {
    const beat = await dbGet<number>(`presence/${c.roomId}/${c.fromUid}/lastActive`);
    const step = watchCast(c, typeof beat === "number" && now - beat < BEAT_MAX, away[c.roomId!] ?? null, now);
    for (const [k, v] of Object.entries(step.cast ?? {})) write[`broadcasts/${id}/${k}`] = v;
    if (step.away !== undefined) write[`roomNotify/away/${c.roomId}`] = step.away;
    if (step.ended) ended.push(c);
  }));
  if (Object.keys(write).length) await dbUpdate("", write);
  await tellDevices(ended);
  return { live: open.length, ended: ended.length };
}
