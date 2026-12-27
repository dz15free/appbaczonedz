import { ALL_SUBJECTS } from "@/lib/constants";

/* ════════════════════════════════════════════════════════════
   إشعار «أستاذ … مباشر الآن» و«حصّة جديدة»: النصوص والقواعد

   ملفّ نقيّ (لا قاعدة ولا متصفّح): الخادم يكتب به إشعار الهاتف،
   والواجهة ترسم به البطاقة، فلا يختلفان.
   ════════════════════════════════════════════════════════════ */

export type LessonKind = "live" | "plan";
export const LESSON_TYPE: Record<LessonKind, string> = { live: "room_live", plan: "room_scheduled" };

const MIN = 60_000;
export const HOUR = 60 * MIN;
/** الغرفة نفسها لا تُعلَن مرّتين قبل هذه المدّة (خروج ودخول، تحديث الصفحة) */
export const LIVE_AGAIN = 3 * HOUR;
/** بين إعلانين للأستاذ نفسه في غرفتين */
export const TEACHER_GAP = 10 * MIN;
export const TEACHER_DAY = { live: 6, plan: 8 } as const;
/** يدخل الأستاذ قبل موعده ليجهّز: لا إعلان قبل الموعد بأكثر من هذا */
export const EARLY = 10 * MIN;
/** بعدها تختفي بطاقة «مباشر» */
export const LIVE_TTL = 2 * HOUR;

/* الجزائر UTC+1 طول السنة، بلا توقيت صيفي */
const local = (ts: number) => new Date(ts + HOUR);
export const dayKey = (ts: number) => local(ts).toISOString().slice(0, 10);
/** من منتصف الليل إلى السابعة: يبقى الإشعار داخل المنصّة ولا يرنّ هاتف أحد */
export const isQuiet = (ts: number) => local(ts).getUTCHours() < 7;

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const MONTHS = ["جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** «اليوم 19:00»، «غداً 19:00»، «الاثنين 4 جانفي، 19:00» بتوقيت الجزائر */
export function whenText(ts: number, now: number): string {
  const d = local(ts);
  const time = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  if (dayKey(ts) === dayKey(now)) return `اليوم ${time}`;
  if (dayKey(ts) === dayKey(now + 24 * HOUR)) return `غداً ${time}`;
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}، ${time}`;
}

export const knownSubject = (id: unknown) => ALL_SUBJECTS.find((s) => s.id === id) ?? null;

export interface LessonNotice { title: string; body: string }

export function lessonNotice(kind: LessonKind, r: {
  subject?: string | null; teacher: string; room: string; at?: number; paid?: boolean; now: number;
}): LessonNotice {
  const subject = knownSubject(r.subject)?.name;
  const tail = `${r.teacher} · ${r.room}${r.paid ? " (بمقابل)" : ""}`;
  if (kind === "live") {
    return { title: subject ? `🔴 أستاذ ${subject} مباشر الآن` : "🔴 أستاذ مباشر الآن", body: `${tail}\nاضغط للدخول إلى الغرفة` };
  }
  return {
    title: subject ? `حصّة جديدة: ${subject}` : "حصّة جديدة مع أستاذ",
    body: `${whenText(r.at ?? r.now, r.now)}\n${tail}`,
  };
}

/** صورة الإشعار الكبيرة: جاهزة لكلّ مادّة في public/notif */
export const lessonImage = (kind: LessonKind, subject?: string | null) => `/notif/${kind}-${knownSubject(subject)?.id ?? "any"}.jpg`;

export interface RoomMark { live?: number; plan?: number; at?: number; cast?: string }
export interface TeacherMark { day?: string; live?: number; plan?: number; last?: number }

/** هل يُعلَن الآن؟ `retryIn`: دخل الأستاذ باكراً، فتُعاد المحاولة بعد هذه المدّة. */
export function mayAnnounce(kind: LessonKind, room: RoomMark | null, teacher: TeacherMark | null, now: number):
  { ok: true } | { ok: false; why: "done" | "early" | "busy" | "limit"; retryIn?: number } {
  if (kind === "plan") {
    if (room?.plan) return { ok: false, why: "done" };
  } else {
    if (room?.live && now - room.live < LIVE_AGAIN) return { ok: false, why: "done" };
    if (room?.at && room.at - now > EARLY) return { ok: false, why: "early", retryIn: room.at - EARLY - now };
    if (teacher?.last && now - teacher.last < TEACHER_GAP) return { ok: false, why: "busy", retryIn: teacher.last + TEACHER_GAP - now };
  }
  if (teacher?.day === dayKey(now) && (teacher[kind] ?? 0) >= TEACHER_DAY[kind]) return { ok: false, why: "limit" };
  return { ok: true };
}

/* ── نهاية الحصّة ──
   البطاقة لا تُمحى: تصير «انتهت الحصّة» بلا زرّ دخول، ويفهم من تأخّر ما
   حدث. النوع والنصّ يتغيّران في السجلّ نفسه، فيراهما تطبيق الهاتف أيضاً. */
export const ENDED_TYPE = "room_ended";
/** ينقطع اتّصال الأستاذ ويعود: لا تنتهي حصّته قبل هذه المدّة من غيابه */
export const AWAY_GRACE = 4 * MIN;
/** النبض كلّ 40 ث، وقد يُبطئه المتصفّح إلى دقيقة */
export const BEAT_MAX = 2.5 * MIN;
/** تبقى «انتهت الحصّة» في الإشعارات هذه المدّة ثمّ تختفي */
export const ENDED_TTL = 12 * HOUR;

export interface LessonCast {
  type?: string; roomId?: string; roomName?: string; fromUid?: string; fromName?: string; subject?: string | null;
  text?: string; expiresAt?: number; createdAt?: number;
  /** غاب الأستاذ، أو أُغلقت الغرفة، أو حُذفت */
  endedBy?: "away" | "closed" | "deleted"; endedAt?: number;
  /** ما كان قبل النهاية: يعود إن عاد الأستاذ */
  was?: { text: string; until: number } | null;
}

export function endedText(c: Pick<LessonCast, "fromName" | "subject">): string {
  const subject = knownSubject(c.subject)?.name;
  return `انتهت الحصّة${subject ? `: ${subject}` : ""} — ${c.fromName || "أستاذ"}`;
}

/** ما يُكتب فوق سجلّ «مباشر الآن» حين تنتهي حصّته */
export const endCast = (c: LessonCast, by: NonNullable<LessonCast["endedBy"]>, now: number): Partial<LessonCast> => ({
  type: ENDED_TYPE, text: endedText(c), endedBy: by, endedAt: now, expiresAt: now + ENDED_TTL,
  was: by === "away" ? { text: c.text ?? "", until: c.expiresAt ?? now } : null,
});

type Nullable<T> = { [K in keyof T]?: T[K] | null };

/** خطوة المراقبة لبطاقة واحدة: الأستاذ حاضر الآن؟ ومنذ متى غاب؟ */
export function watchCast(c: LessonCast, here: boolean, away: number | null, now: number):
  { cast?: Nullable<LessonCast>; away?: number | null; ended?: boolean } {
  if (c.type === ENDED_TYPE) {
    if (!here || c.endedBy !== "away" || !c.was || c.was.until <= now) return {};
    return { cast: { type: LESSON_TYPE.live, text: c.was.text, expiresAt: c.was.until, endedBy: null, endedAt: null, was: null }, away: null };
  }
  if (here) return away ? { away: null } : {};
  if (!away) return { away: now };
  return now - away >= AWAY_GRACE ? { cast: endCast(c, "away", now), away: null, ended: true } : {};
}
