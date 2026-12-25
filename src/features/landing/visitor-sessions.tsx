"use client";

import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClock } from "@fortawesome/free-solid-svg-icons";
import { ROOM_SUBJECTS } from "@/features/rooms/create-room-dialog";
import type { PublicSession } from "@/app/api/public/sessions/route";

const TZ = "Africa/Algiers";
const fmt = (at: number, o: Intl.DateTimeFormatOptions) => new Date(at).toLocaleString("ar-DZ", { timeZone: TZ, ...o });

/** مواعيد الحصص القادمة لمن لم يسجّل بعد. لا يظهر شيء إن لم توجد حصص. */
export function VisitorSessions() {
  const [list, setList] = useState<PublicSession[]>([]);
  useEffect(() => {
    let on = true;
    fetch("/api/public/sessions")
      .then((r) => (r.ok ? (r.json() as Promise<{ sessions?: PublicSession[] }>) : null))
      .then((d) => { if (on && d?.sessions) setList(d.sessions); })
      .catch(() => { /* الصفحة كاملة بدونها */ });
    return () => { on = false; };
  }, []);
  if (!list.length) return null;

  return (
    <section className="mt-9">
      <h2 className="bz-feature-h2">الحصص القادمة</h2>
      <p className="mt-1 text-[13px] leading-7 text-text-muted">المواعيد بتوقيت الجزائر. أنشئ حسابك قبل الموعد لتدخل مباشرة.</p>
      <div className="bz-sess-grid">
        {list.map((s) => {
          const subject = s.subject ? ROOM_SUBJECTS.find((x) => x.id === s.subject)?.label : null;
          return (
            <article key={`${s.at}-${s.name}`} className="bz-sess">
              <div className="bz-sess-date" aria-hidden="true">
                <b>{fmt(s.at, { day: "numeric" })}</b>
                <span>{fmt(s.at, { month: "short" })}</span>
              </div>
              <div className="bz-sess-body">
                <h3 className="bz-sess-title" title={s.name}>{s.name}</h3>
                <p className="bz-sess-line">
                  <FontAwesomeIcon icon={faClock} className="h-3 w-3" />
                  <time dateTime={new Date(s.at).toISOString()}>{fmt(s.at, { weekday: "long" })}، {fmt(s.at, { hour: "2-digit", minute: "2-digit" })}</time>
                </p>
              </div>
              <div className="bz-sess-foot">
                <div className="bz-sess-tags">
                  {subject && <span className="bz-roomcard-subject">{subject}</span>}
                  <span className="bz-roomcard-subject">{s.price > 0 ? <><span data-buy-hide>{s.price} دج</span><span data-buy-only>مدفوعة</span></> : "مجّانية"}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
