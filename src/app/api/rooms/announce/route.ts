import { after } from "next/server";
import { bearerUid, isDbKey, tooMany } from "@/lib/firebase/server-auth";
import { dbGet, dbGetTagged, dbPush, dbSet, dbSwap, dbUpdate, isServerDbReady } from "@/lib/firebase/server-db";
import { pushAll, pushIndex } from "@/lib/push-all";
import { dropPlan } from "@/features/rooms/lesson-end";
import {
  LESSON_TYPE, LIVE_TTL, HOUR, dayKey, isQuiet, knownSubject, lessonImage, lessonNotice, mayAnnounce,
  type LessonKind, type RoomMark, type TeacherMark,
} from "@/features/rooms/lesson-notice";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   «أستاذ … مباشر الآن» و«حصّة جديدة» لكلّ التلاميذ

   يناديه متصفّح الأستاذ حين يفتح غرفته أو يبرمجها. لا يأتي منه إلّا
   معرّف الغرفة والموعد: الدور والملكيّة والاسم والمادّة تُقرأ هنا.

   داخل المنصّة: سجلّ واحد في `broadcasts` يقرؤه الجميع، لا إشعار في
   صندوق كلّ تلميذ: كتابة واحدة مهما كبر العدد. وعلى الهاتف: إشعار لكلّ
   جهاز مسجَّل. `roomNotify` بلا قاعدة، أي للخادم وحده.
   ════════════════════════════════════════════════════════════ */

interface StoredRoom { ownerId?: string; name?: string; type?: string; subject?: string | null; isPaid?: boolean }
interface Cast { expiresAt?: number; roomId?: string }

const clean = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");

export async function POST(req: Request) {
  if (!isServerDbReady()) return Response.json({ error: "إعداد الخادم ناقص." }, { status: 503 });
  const uid = await bearerUid(req);
  if (!uid) return Response.json({ error: "انتهت جلسة الدخول. سجّل الدخول من جديد." }, { status: 401 });
  if (tooMany(`announce:${uid}`, 20, 10 * 60_000)) return Response.json({ sent: false, why: "limit" }, { status: 429 });

  let input: { roomId?: unknown; at?: unknown; cancel?: unknown } = {};
  try { input = (await req.json()) as typeof input; } catch { /* يُرفض أدناه */ }
  const { roomId } = input;
  if (!isDbKey(roomId)) return Response.json({ error: "طلب غير صالح." }, { status: 400 });
  const now = Date.now();
  const at = typeof input.at === "number" && Number.isFinite(input.at) ? input.at : 0;
  const kind: LessonKind = at ? "plan" : "live";
  if (at && (at < now || at > now + 90 * 24 * HOUR)) return Response.json({ error: "موعد غير صالح." }, { status: 400 });

  try {
    const [role, room] = await Promise.all([dbGet<string>(`users/${uid}/role`), dbGet<StoredRoom>(`rooms/${roomId}`)]);
    if (role !== "teacher") return Response.json({ sent: false, why: "role" });
    if (!room || room.ownerId !== uid) return Response.json({ sent: false, why: "room" }, { status: 403 });
    if (input.cancel) { await dropPlan(roomId); return Response.json({ sent: false, why: "cancelled" }); }
    if (room.type === "private") return Response.json({ sent: false, why: "private" });

    const [mark, tMark] = await Promise.all([
      dbGetTagged<RoomMark>(`roomNotify/rooms/${roomId}`), dbGet<TeacherMark>(`roomNotify/teachers/${uid}`),
    ]);
    /* حصّة بُرمجت قبل وجود هذا الإشعار: موعدها في قائمة المواعيد لا عندنا */
    let known = mark.value;
    if (kind === "live" && !known) {
      const planned = await dbGet<Record<string, { roomId?: string; scheduledAt?: number }>>("scheduledSessions");
      const slot = Object.values(planned ?? {}).find((p) => p?.roomId === roomId)?.scheduledAt;
      if (slot) known = { at: slot };
    }
    const verdict = mayAnnounce(kind, known, tMark, now);
    if (!verdict.ok) return Response.json({ sent: false, why: verdict.why, retryIn: verdict.retryIn });

    /* الحجز قبل الإرسال: نافذتان للأستاذ نفسه لا ترسلان إشعارين */
    const next: RoomMark = kind === "plan" ? { plan: now, at } : { ...known, live: now };
    if (!(await dbSwap(`roomNotify/rooms/${roomId}`, mark.etag, next))) return Response.json({ sent: false, why: "done" });
    const today = tMark?.day === dayKey(now) ? tMark : { live: 0, plan: 0, last: tMark?.last };
    await dbSet(`roomNotify/teachers/${uid}`, {
      day: dayKey(now), live: today.live ?? 0, plan: today.plan ?? 0, last: today.last ?? 0,
      [kind]: (today[kind] ?? 0) + 1, ...(kind === "live" ? { last: now } : {}),
    });

    const [name, taught, casts] = await Promise.all([
      dbGet<string>(`users/${uid}/name`), room.subject ? null : dbGet<string>(`users/${uid}/teachSubject`),
      dbGet<Record<string, Cast>>("broadcasts"),
    ]);
    const teacher = clean(name, 60) || "أستاذ";
    const roomName = clean(room.name, 80) || "غرفة مباشرة";
    const subject = knownSubject(room.subject)?.id ?? knownSubject(taught)?.id ?? null;
    const paid = Boolean(room.isPaid);
    const { title, body } = lessonNotice(kind, { subject, teacher, room: roomName, at, paid, now });
    /* `from=notice`: من ضغط الإشعار بعد نهاية الحصّة يرى أنّها انتهت (lesson-ended.tsx) */
    const link = `/rooms/${roomId}?from=notice`;

    /* ما انتهى وقته، وبطاقة الموعد بعد أن بدأت الحصّة: يُمسح فلا يكبر السجلّ */
    const stale = Object.entries(casts ?? {}).filter(([, c]) => c?.expiresAt && (c.expiresAt < now || c.roomId === roomId));
    if (stale.length) await dbUpdate("broadcasts", Object.fromEntries(stale.map(([id]) => [id, null])));
    await dbPush("broadcasts", {
      type: LESSON_TYPE[kind], scope: "site", audience: "students", text: `${title.replace("🔴 ", "")} — ${body.split("\n")[kind === "live" ? 0 : 1]}`,
      link, fromUid: uid, fromName: teacher, roomId, roomName, subject, paid,
      ...(kind === "plan" ? { startsAt: at } : {}), createdAt: now, expiresAt: kind === "live" ? now + LIVE_TTL : at + HOUR,
    });

    const quiet = isQuiet(now);
    if (!quiet) {
      after(async () => {
        const users = await pushIndex();
        const targets = Object.entries(users).filter(([id, u]) => id !== uid && u.role !== "teacher").map(([, u]) => u);
        const r = await pushAll(targets, {
          title, body, link, image: lessonImage(kind, subject), tag: `room-${roomId}`,
          ttl: kind === "live" ? 3600 : 12 * 3600, kind, until: kind === "live" ? now + LIVE_TTL : at + HOUR,
        });
        console.log(`[BacZone lesson notice] ${kind} ${r.sent}+${r.left}`);
      });
    }
    return Response.json({ sent: true, quiet });
  } catch (error) {
    console.error("[BacZone lesson notice]", String(error).slice(0, 200));
    return Response.json({ error: "تعذّر إرسال الإشعار." }, { status: 500 });
  }
}
