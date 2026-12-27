"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { get, limitToLast, query, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { LiveRoomCard, useRoomDiscovery } from "@/features/rooms/room-discovery";
import { BEAT_MAX, ENDED_TYPE, LESSON_TYPE, knownSubject, type LessonCast } from "@/features/rooms/lesson-notice";
import "@/features/notifications/lesson.css";

/* ════════════════════════════════════════════════════════════
   «انتهت الحصّة»: من ضغط إشعاراً قديماً، أو رابط غرفة حُذفت

   كان يصل إلى «الغرفة غير موجودة» ولا شيء بعدها. هنا يعرف حصّة من كانت،
   وموعد الأستاذ القادم بزرّ «ذكّرني»، والغرف المفتوحة الآن.
   ════════════════════════════════════════════════════════════ */

const newest = (list: LessonCast[]) => list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0] ?? null;

async function lastLesson(roomId: string): Promise<LessonCast | null> {
  const v = (await get(query(ref(rtdb, "broadcasts"), limitToLast(30)))).val() as Record<string, LessonCast> | null;
  return newest(Object.values(v ?? {}).filter((c) => c?.roomId === roomId && c.type !== LESSON_TYPE.plan));
}

/** جاء من إشعار؟ `null`: نتحقّق · `false`: يدخل الغرفة · وإلّا الحصّة التي انتهت */
export function useEndedLesson(roomId: string, uid: string | undefined): { ended: LessonCast | false | null; enter: () => void } {
  const [ended, setEnded] = useState<LessonCast | false | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("from") !== "notice") { setEnded(false); return; }
    if (!uid || !roomId) return;
    let on = true;
    /* الشبكة بطيئة: الغرفة أهمّ من هذا الفحص */
    const t = window.setTimeout(() => { if (on) setEnded((v) => v ?? false); }, 3000);
    void (async () => {
      try {
        const c = await lastLesson(roomId);
        let over = Boolean(c) && c!.fromUid !== uid && (c!.type === ENDED_TYPE || (c!.expiresAt ?? 0) < Date.now());
        /* عاد الأستاذ قبل أن يُحدَّث السجلّ: القسم مفتوح */
        if (over && c!.endedBy !== "deleted") {
          const beat = (await get(ref(rtdb, `presence/${roomId}/${c!.fromUid}/lastActive`))).val() as number | null;
          if (beat && Date.now() - beat < BEAT_MAX) over = false;
        }
        if (on) setEnded((v) => v ?? (over ? c! : false));
      } catch { if (on) setEnded((v) => v ?? false); }
    })();
    return () => { on = false; window.clearTimeout(t); };
  }, [roomId, uid]);
  return { ended, enter: () => setEnded(false) };
}

export function LessonEnded({ roomId, uid, lesson, onEnter }: {
  roomId: string; uid: string;
  /** غيابها: غرفة لم تعد موجودة، ونبحث عن آخر حصّة فيها */
  lesson?: LessonCast; onEnter?: () => void;
}) {
  const [found, setFound] = useState<LessonCast | null>(lesson ?? null);
  useEffect(() => { if (!lesson) void lastLesson(roomId).then(setFound).catch(() => {}); }, [lesson, roomId]);
  const { rooms } = useRoomDiscovery(null, found?.subject, 40);
  const others = (rooms ?? []).filter((r) => r.id !== roomId);
  const next = others.filter((r) => found && r.ownerId === found.fromUid).slice(0, 1);
  const open = others.filter((r) => r.activeCount > 0 && !next.includes(r)).slice(0, 3);
  const soon = open.length || next.length ? [] : others.slice(0, 2);
  const subject = knownSubject(found?.subject)?.name;
  const cards = (title: string, list: typeof others) => list.length > 0 && (
    <section className="bz-end-list"><h2>{title}</h2>{list.map((r) => <LiveRoomCard key={r.id} room={r} uid={uid} />)}</section>
  );

  return (
    <main className="bz-end" dir="rtl">
      <div className="bz-end-in">
        <header className="bz-end-top">
          {found?.fromUid && <LiveAvatar uid={found.fromUid} name={found.fromName ?? "أستاذ"} size="lg" className="h-16 w-16" />}
          <h1>{found ? "انتهت هذه الحصّة" : "هذه الغرفة لم تعد موجودة"}</h1>
          <p>{found ? `${found.fromName ?? "أستاذ"}${subject ? ` · ${subject}` : ""}` : "حُذفت الغرفة، أو أنّ الرابط ناقص. اطلب من صاحبها رابطاً جديداً."}</p>
        </header>
        {cards("الموعد القادم مع الأستاذ", next)}
        {cards("مفتوحة الآن", open)}
        {cards("حصص قادمة", soon)}
        <nav className="bz-end-go">
          {found?.fromUid && <Link href={`/u/${found.fromUid}`} data-main>صفحة الأستاذ</Link>}
          <Link href="/rooms" data-main={found ? undefined : true}>كلّ الغرف</Link>
          {onEnter && <button type="button" onClick={onEnter}>ادخل القسم رغم ذلك</button>}
        </nav>
      </div>
    </main>
  );
}
