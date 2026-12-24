"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/icon";
import { useSiteSubjects } from "@/features/study/subjects-store";
import { branchLabel } from "@/features/feed/targeting";
import { listUpcomingSessions, type Room, type ScheduledSession } from "@/features/rooms/rooms";
import { BriefBody, type BriefFact } from "@/features/paid/item-brief";
import { PurchaseOptions } from "@/features/paid/purchase-options";
import { previewRecordings } from "@/features/rooms/recording/client";
import { lengthText } from "@/features/rooms/recording/format";

/* ما في كلّ غرفة فعلاً — لا وعد باسم الأستاذ */
const ROOM_TOOLS: { icon: IconName; label: string }[] = [
  { icon: "mic", label: "صوت مباشر" },
  { icon: "pen", label: "سبورة مشتركة" },
  { icon: "file", label: "ملفّات الدرس" },
  { icon: "chat", label: "دردشة وأسئلة" },
  { icon: "anon", label: "سؤال مجهول" },
  { icon: "note", label: "كرّاس ونسخ السبورة" },
];

const when = (ts: number) =>
  new Date(ts).toLocaleString("ar-DZ-u-nu-latn", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

const day = (ts: number) => new Date(ts).toLocaleDateString("ar-DZ-u-nu-latn", { day: "numeric", month: "long" });
const MAX_RECS = 4;
const more = (n: number) => (n === 1 ? "وحصّة أخرى" : n === 2 ? "وحصّتان أخريان" : n <= 10 ? `و${n} حصص أخرى` : `و${n} حصّة أخرى`);

export function RoomBrief({ room }: { room: Room }) {
  const subjects = useSiteSubjects();
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  useEffect(() => {
    let alive = true;
    listUpcomingSessions().then((l) => { if (alive) setSessions(l.filter((s) => s.roomId === room.id).slice(0, 3)); }).catch(() => {});
    return () => { alive = false; };
  }, [room.id]);

  /* ما سجّله الأستاذ ونشره جزء ممّا يشتريه التلميذ. يعرف الاسم والمدّة، والمشاهدة بعد الدخول */
  const [recs, setRecs] = useState<Awaited<ReturnType<typeof previewRecordings>>["list"]>([]);
  useEffect(() => {
    let alive = true;
    previewRecordings(room.id).then((r) => { if (alive) setRecs(r.list); }).catch(() => {});
    return () => { alive = false; };
  }, [room.id]);

  const facts: BriefFact[] = [
    { icon: "book", label: "المادّة", value: room.subject ? (subjects.find((s) => s.id === room.subject)?.name ?? room.subject) : "مراجعة عامّة" },
    { icon: "graduation", label: "الشعبة", value: branchLabel(room.branches) },
    { icon: "lock", label: "الدخول", value: "دائم لهذه الغرفة بعد التفعيل" },
  ];
  return (
    <BriefBody type="room" id={room.id} facts={facts} teacher={{ uid: room.ownerId, name: room.ownerName }} includes={ROOM_TOOLS}>
      {sessions.length > 0 && (
        <section>
          <h3>الحصص القادمة</h3>
          <ul className="bz-brief-sessions">
            {sessions.map((s) => <li key={s.id}><Icon name="timer" size={17} /><span><b><bdi>{s.name}</bdi></b>{when(s.scheduledAt)}</span></li>)}
          </ul>
        </section>
      )}
      {recs.length > 0 && (
        <section>
          <h3>الحصص المسجّلة</h3>
          <ul className="bz-brief-sessions">
            {recs.slice(0, MAX_RECS).map((r, i) => <li key={i}><Icon name="play" size={17} /><span><b><bdi>{r.title}</bdi></b>{lengthText(r.ms)}، {day(r.at)}</span></li>)}
          </ul>
          <p className="bz-brief-recs">{recs.length > MAX_RECS ? `${more(recs.length - MAX_RECS)}. ` : ""}تشاهدها متى شئت بعد فتح الغرفة.</p>
        </section>
      )}
    </BriefBody>
  );
}

/* صفحة الغرفة المدفوعة لمن لم يشترِ بعد: النبذة أوّلاً، والشراء بجانبها
   على الحاسوب وتحتها على الهاتف مع شريط ثابت يصل إليه بضغطة. */
export function PaidRoomGate({ room, uid, onUnlocked }: { room: Room; uid: string; onUnlocked: () => void }) {
  const router = useRouter();
  const price = (room.price ?? 0).toLocaleString("en-US");
  const toBuy = () => document.getElementById("bz-gate-buy")?.scrollIntoView({ behavior: "smooth", block: "center" });
  return (
    <main className="bz-gate" dir="rtl">
      <button type="button" className="bz-gate-back" onClick={() => router.replace("/rooms")}><Icon name="chevRight" size={17} />كلّ الغرف</button>
      <div className="bz-gate-grid">
        <div className="bz-gate-main">
          <header>
            <span className="bz-gate-tag"><Icon name="lock" size={13} /><span data-buy-hide>غرفة مدفوعة</span><span data-buy-only>تُفتح بكود دخول</span></span>
            <h1><bdi>{room.name}</bdi></h1>
          </header>
          <RoomBrief room={room} />
        </div>
        <aside id="bz-gate-buy" className="bz-gate-buy">
          <p data-buy-hide className="bz-gate-price">{price} <small>دج</small></p>
          <PurchaseOptions itemType="room" itemId={room.id} title={room.name} price={room.price ?? 0} uid={uid} onDone={onUnlocked} action="ادخل"
            note="تُفتح الغرفة فور تأكّد الدفع، ويبقى دخولك إليها." />
        </aside>
      </div>
      <div className="bz-gate-bar">
        <span data-buy-hide>{price} <small>دج</small></span>
        <button type="button" className="bz-buy-main" onClick={toBuy}><span data-buy-hide>احصل على الدخول</span><span data-buy-only>كيف أدخل؟</span></button>
      </div>
    </main>
  );
}
