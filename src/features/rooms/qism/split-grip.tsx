"use client";

import { useEffect, useRef } from "react";

/* المقبض بين الورقة والدردشة على هاتف التلميذ.
   ثلاث وقفات: ورقة كبيرة، ومتوازن (الافتراضي، من الأنماط)، ودردشة كبيرة.
   السحب يكتب الارتفاع على العنصر مباشرة: لا يُعاد رسم القسم مع كلّ حركة إصبع. */

const MIN_PAGE = 136;
const MIN_UNDER = 124;

export function SplitGrip() {
  const el = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const swallow = useRef(false);

  const parts = () => {
    const room = el.current?.closest<HTMLElement>(".q-room");
    const body = room?.querySelector<HTMLElement>(":scope > .q-body");
    const under = room?.querySelector<HTMLElement>(":scope > .q-under");
    if (!room || !body || !under) return null;
    const h = body.offsetHeight, total = h + under.offsetHeight;
    return { room, h, lo: Math.min(MIN_PAGE, total * 0.4), hi: Math.max(MIN_PAGE, total - MIN_UNDER) };
  };
  const put = (room: HTMLElement, h: number | null) => {
    if (h === null) { room.style.removeProperty("--q-split"); delete room.dataset.split; return; }
    room.style.setProperty("--q-split", `${Math.round(h)}px`);
    room.dataset.split = "";
  };

  /* تغيّر المعروض أو انقلب الهاتف: نعود إلى التوازن */
  useEffect(() => {
    const room = el.current?.closest<HTMLElement>(".q-room");
    const reset = () => room && put(room, null);
    window.addEventListener("orientationchange", reset);
    return () => { window.removeEventListener("orientationchange", reset); reset(); };
  }, []);

  const end = () => {
    const d = drag.current, p = parts();
    drag.current = null;
    if (el.current) delete el.current.dataset.drag;
    if (!p) return;
    delete p.room.dataset.dragging;
    if (!d?.moved) return;
    /* النقرة التي يرسلها المتصفّح بعد السحب ليست ضغطة */
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 80);
    const span = p.hi - p.lo, at = (p.h - p.lo) / (span || 1);
    put(p.room, at < 0.22 ? p.lo : at > 0.82 ? p.hi : Math.abs(at - 0.55) < 0.1 ? null : p.h);
  };

  /* ضغطة: دردشة كبيرة، ثمّ عودة */
  const tap = () => {
    if (swallow.current) return;
    const p = parts();
    if (p) put(p.room, p.room.dataset.split === undefined ? p.lo : null);
  };

  return (
    <button
      ref={el} type="button" className="q-grip" aria-label="اسحب لتكبير الورقة أو الدردشة"
      onPointerDown={(e) => {
        const p = parts();
        if (!p) return;
        drag.current = { y: e.clientY, h: p.h, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dy = e.clientY - d.y;
        if (!d.moved && Math.abs(dy) < 5) return;
        const p = parts();
        if (!p) return;
        if (!d.moved) { d.moved = true; e.currentTarget.dataset.drag = ""; p.room.dataset.dragging = ""; }
        put(p.room, Math.min(p.hi, Math.max(p.lo, d.h + dy)));
      }}
      onPointerUp={end} onPointerCancel={end} onClick={tap}
      onKeyDown={(e) => {
        const p = parts();
        if (!p || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        put(p.room, Math.min(p.hi, Math.max(p.lo, p.h + (e.key === "ArrowDown" ? 48 : -48))));
      }}
    ><i /></button>
  );
}
