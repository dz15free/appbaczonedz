"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarCheck, faXmark } from "@fortawesome/free-solid-svg-icons";
import { LiveAvatar } from "@/components/ui/live-avatar";
import type { AppNotification } from "@/features/community/social";
import { markBroadcastRead } from "@/features/notifications/broadcast";
import { ENDED_TYPE, knownSubject, whenText } from "@/features/rooms/lesson-notice";
import "./lesson.css";

/* ════════════════════════════════════════════════════════════
   بطاقة تنزل من أعلى الشاشة حين يفتح أستاذ غرفة أو يبرمج حصّة

   تظهر مرّة لكلّ إعلان وفي أوّل وقته، وتُرفع بالإصبع أو تذهب وحدها.
   ليست داخل الغرف: من في حصّة لا يُقاطَع.
   ════════════════════════════════════════════════════════════ */

const FRESH = { room_live: 20 * 60_000, room_scheduled: 10 * 60_000 } as Record<string, number>;
const STAY = 14_000;
const KEY = "bz-lesson-seen";

const seenList = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]; } catch { return []; } };
const remember = (id: string) => { try { localStorage.setItem(KEY, JSON.stringify([...seenList(), id].slice(-40))); } catch { /* تخزين مغلق: تظهر مرّة أخرى لا أكثر */ } };

export function LessonHeadsUp({ uid, casts }: { uid: string; casts: AppNotification[] }) {
  const router = useRouter();
  const [show, setShow] = useState<AppNotification | null>(null);
  const [out, setOut] = useState(false);
  const [drag, setDrag] = useState(0);
  const from = useRef<number | null>(null);
  const held = useRef(false);

  useEffect(() => {
    if (show) return;
    const seen = seenList();
    const next = casts.find((n) => n.lesson && !n.read && !seen.includes(n.id) && Date.now() - n.createdAt < (FRESH[n.type] ?? 0));
    if (!next) return;
    remember(next.id);
    setOut(false); setDrag(0); setShow(next);
  }, [casts, show]);

  /* انتهت الحصّة والبطاقة أمامه: ترتفع وحدها، فلا زرّ «دخول» إلى غرفة ذهب أستاذها */
  useEffect(() => {
    if (show && !casts.some((n) => n.id === show.id && n.type === show.type)) setOut(true);
  }, [casts, show]);
  /* وإشعارها في هذا المتصفّح يُسحب أيضاً (ومنه آيفون، ولا يصله تحديث الخادم) */
  useEffect(() => {
    const over = new Set(casts.filter((n) => n.type === ENDED_TYPE).map((n) => `room-${n.lesson?.roomId}`));
    if (!over.size || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.getRegistration()
      .then((r) => r?.getNotifications?.()).then((list) => list?.forEach((x) => { if (over.has(x.tag)) x.close(); })).catch(() => {});
  }, [casts]);

  useEffect(() => {
    if (!show) return;
    const t = window.setInterval(() => { if (!held.current) { window.clearInterval(t); setOut(true); } }, STAY);
    return () => window.clearInterval(t);
  }, [show]);
  useEffect(() => {
    if (!out) return;
    const t = window.setTimeout(() => setShow(null), 260);
    return () => window.clearTimeout(t);
  }, [out]);

  const l = show?.lesson;
  if (!show || !l) return null;
  const live = show.type === "room_live";
  const subject = knownSubject(l.subject)?.name;
  const open = () => { void markBroadcastRead(uid, show.id).catch(() => {}); setShow(null); router.push(show.link || "/rooms"); };
  const close = () => { void markBroadcastRead(uid, show.id).catch(() => {}); setOut(true); };

  return createPortal(
    <div className="bz-lesson" role="status" dir="rtl" data-kind={live ? "live" : "plan"} data-out={out || undefined}
      style={drag ? { transform: `translateY(${drag}px)`, opacity: Math.max(0.3, 1 + drag / 160), transition: "none" } : undefined}
      onPointerDown={(e) => { from.current = e.clientY; held.current = true; }}
      onPointerMove={(e) => { if (from.current !== null) setDrag(Math.min(0, e.clientY - from.current)); }}
      onPointerUp={() => { from.current = null; held.current = false; if (drag < -36) close(); else setDrag(0); }}
      onPointerCancel={() => { from.current = null; held.current = false; setDrag(0); }}
      onPointerLeave={() => { held.current = false; }}>
      <span className="bz-lesson-face">
        <LiveAvatar uid={l.teacherUid} name={l.teacher} size="md" className="h-12 w-12" />
        {live ? <i>مباشر</i> : <em><FontAwesomeIcon icon={faCalendarCheck} /></em>}
      </span>
      <div className="bz-lesson-say">
        <strong>{live ? (subject ? `أستاذ ${subject} مباشر الآن` : "أستاذ مباشر الآن") : subject ? `حصّة جديدة: ${subject}` : "حصّة جديدة مع أستاذ"}</strong>
        <span>{l.teacher}{live ? ` · ${l.room}` : l.startsAt ? ` · ${whenText(l.startsAt, Date.now())}` : ""}</span>
      </div>
      <button type="button" className="bz-lesson-go" onClick={open}>{live ? "دخول" : "الموعد"}</button>
      <button type="button" className="bz-lesson-x" onClick={close} aria-label="إخفاء"><FontAwesomeIcon icon={faXmark} /></button>
    </div>,
    document.body,
  );
}
