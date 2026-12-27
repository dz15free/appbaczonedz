"use client";

import { bzConfirm } from "@/components/ui/confirm";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays, faTrash, faArrowRight, faClock, faUser,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import {
  listenUpcomingSessions, deleteScheduledSession, type ScheduledSession,
} from "@/features/rooms/rooms";
import { cancelAnnounce } from "@/features/rooms/announce-room";
import { ROOM_SUBJECTS } from "@/features/rooms/create-room-dialog";

const JOIN_EARLY_MS = 10 * 60 * 1000; // يمكن الدخول 10 دقائق قبل الموعد

function formatCountdown(ms: number): string {
  if (ms <= 0) return "الآن";
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) return "أقل من دقيقة";
  if (totalMin < 60) return `بعد ${totalMin} د`;
  const hours = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  if (hours < 24) return min ? `بعد ${hours} س ${min} د` : `بعد ${hours} س`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "بعد يوم";
  if (days === 2) return "بعد يومين";
  return days <= 10 ? `بعد ${days} أيام` : `بعد ${days} يوماً`;
}

/** «اليوم» و«غداً» أوضح من التاريخ، والباقي باسم اليوم. */
function dayLabel(ts: number, now: number): string {
  const start = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const gap = Math.round((start(ts) - start(now)) / 86_400_000);
  if (gap === 0) return "اليوم";
  if (gap === 1) return "غداً";
  return new Date(ts).toLocaleDateString("ar-DZ", { weekday: "long" });
}

const timeLabel = (ts: number) =>
  new Date(ts).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" });

export function UpcomingSessions() {
  const router = useRouter();
  const { user } = useAuth();
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const unsub = listenUpcomingSessions(setSessions);
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  // تحديث العدّاد التنازلي كل 30 ثانية
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (sessions.length === 0) return null;

  return (
    <div className="mt-6">
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
        <FontAwesomeIcon icon={faCalendarDays} className="h-4 w-4 text-primary" />
        الجلسات القادمة
      </h2>
      <div className="bz-sess-grid">
        {sessions.map((s) => {
          const diff = s.scheduledAt - now;
          const canJoin = diff <= JOIN_EARLY_MS;
          const isMine = s.ownerId === user?.uid;
          const subjectLabel = s.subject ? ROOM_SUBJECTS.find((x) => x.id === s.subject)?.label : null;
          const date = new Date(s.scheduledAt);

          return (
            <article key={s.id} className="bz-sess">
              <div className="bz-sess-date" aria-hidden="true">
                <b>{date.getDate()}</b>
                <span>{date.toLocaleDateString("ar-DZ", { month: "short" })}</span>
              </div>

              <div className="bz-sess-body">
                <h3 className="bz-sess-title" title={s.name}>{s.name}</h3>
                <p className="bz-sess-line">
                  <FontAwesomeIcon icon={faClock} className="h-3 w-3" />
                  <time dateTime={date.toISOString()}>{dayLabel(s.scheduledAt, now)}، {timeLabel(s.scheduledAt)}</time>
                </p>
                <p className="bz-sess-line">
                  <FontAwesomeIcon icon={faUser} className="h-3 w-3" />
                  <span className="bz-sess-owner">{s.ownerName}</span>
                </p>
              </div>

              <div className="bz-sess-foot">
                <div className="bz-sess-tags">
                  {subjectLabel && <span className="bz-roomcard-subject">{subjectLabel}</span>}
                  {s.isPaid && (
                    <span className="bz-roomcard-paid">
                      <Icon name="lock" size={10} className="inline align-[-1px]" /> <span data-buy-hide>{s.price} دج</span><span data-buy-only>مدفوعة</span>
                    </span>
                  )}
                </div>
                <div className="bz-sess-act">
                  {isMine && (
                    <button
                      onClick={async () => { if (await bzConfirm({ title: "حذف هذه الجلسة المجدولة؟", confirmLabel: "حذف", danger: true })) { void cancelAnnounce(s.roomId); void deleteScheduledSession(s.id); } }}
                      aria-label={`حذف جلسة ${s.name}`}
                      className="bz-sess-del"
                    >
                      <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canJoin ? (
                    <button onClick={() => router.push(`/rooms/${s.roomId}`)} className="bz-sess-join">
                      دخول
                      <FontAwesomeIcon icon={faArrowRight} className="h-3 w-3 -scale-x-100" />
                    </button>
                  ) : (
                    <span className="bz-sess-count">{formatCountdown(diff)}</span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
