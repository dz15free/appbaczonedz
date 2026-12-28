"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";

/** نافذة صغيرة في الغرفة: Esc والضغط خارجها يغلقانها، والمؤشّر يبدأ داخلها */
export function RoomModal({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut.current(); } };
    window.addEventListener("keydown", k, true);
    return () => { window.removeEventListener("keydown", k, true); back?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="q-modal" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <header><h2>{title}</h2><button type="button" className="q-x" onClick={onClose} aria-label="إغلاق"><Glyph name="x" /></button></header>
        <div className="q-modal-in">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}
