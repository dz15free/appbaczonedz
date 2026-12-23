"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCompress, faExpand } from "@fortawesome/free-solid-svg-icons";
import { isIosBrowser, toggleFullscreen, useFullscreenState } from "@/lib/fullscreen";
import { Clock, ExDialog, TimeCalls, TimeLine } from "@/features/exam-ui/parts";

/* ════════════════════════════════════════════════════════════
   القاعة: رأس فيه الساعة، والجسم، وشريط التسليم تحت الإبهام

   المقاس يُقاس من القاعة نفسها لا من الشاشة: في الغرفة قد تكون بجانب
   السبورة فتأخذ نصف العرض على الحاسوب.

   ⚠️ `className` ثابتة: ملء الشاشة على iPhone كلاس يُضاف باليد
   (`lib/fullscreen.ts`)، وأيّ تغيّر فيها يمحوه. المتغيّر في `data-*`.
   ════════════════════════════════════════════════════════════ */
export function Hall({ stageRef, solo, title, sub, left, total, timeUp, paused, strip, buttons, controls, foot, over, children }: {
  stageRef: RefObject<HTMLDivElement | null>; solo?: boolean; title: string; sub: string; left: number; total: number; timeUp?: boolean; paused?: boolean;
  strip?: ReactNode; buttons?: ReactNode; controls?: ReactNode; foot?: ReactNode; over?: ReactNode; children: ReactNode;
}) {
  const [box, setBox] = useState({ narrow: true, phone: true, tiny: false, flat: false });
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const read = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const next = { narrow: w < 860, phone: w < 560, tiny: w < 390, flat: h < 460 };
      setBox((b) => (b.narrow === next.narrow && b.phone === next.phone && b.tiny === next.tiny && b.flat === next.flat ? b : next));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageRef]);
  return (
    <section ref={stageRef} className={solo ? "ex ex-hall ex-hall-solo" : "ex ex-hall bz-room-exam-stage"} dir="rtl" aria-label={`قاعة الامتحان: ${title}`}
      data-narrow={box.narrow || undefined} data-phone={box.phone || undefined} data-tiny={box.tiny || undefined} data-flat={box.flat || undefined}>
      <header className="ex-head">
        <div className="ex-head-t"><h2>{title}</h2><p>{sub}</p></div>
        <Clock left={left} timeUp={timeUp} paused={paused} />
        <div className="ex-head-b"><FullBtn stageRef={stageRef} />{buttons}</div>
      </header>
      <TimeLine left={timeUp ? 0 : left} total={total} />
      <TimeCalls left={left} />
      {strip && <div className="ex-strip" role="status">{strip}</div>}
      {controls}
      {children}
      {foot && <div data-foot className="ex-foot">{foot}</div>}
      {over}
    </section>
  );
}

function FullBtn({ stageRef }: { stageRef: RefObject<HTMLDivElement | null> }) {
  const on = useFullscreenState();
  const [hint, setHint] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isIosBrowser()), []);
  const label = on ? "الخروج من ملء الشاشة" : "ملء الشاشة";
  return (
    <>
      <button type="button" className="ex-sq" aria-label={label} title={label} onClick={() => { void toggleFullscreen(stageRef.current); if (ios && !on) setHint(true); }}>
        <FontAwesomeIcon icon={on ? faCompress : faExpand} />
      </button>
      {/* على iPhone لا يُخفي أيّ موقع شريطَي Safari: نقول ذلك بدل زرّ يبدو معطّلاً */}
      {hint && (
        <ExDialog icon={faExpand} title="القاعة تملأ الصفحة الآن" onClose={() => setHint(false)}
          actions={<button type="button" className="ex-btn ex-primary" onClick={() => setHint(false)}>فهمت</button>}>
          <p>شريطا Safari يبقيان ظاهرين على iPhone. لشاشة كاملة: زرّ المشاركة، ثمّ «إضافة إلى الشاشة الرئيسية»، وافتح BacZone من أيقونته.</p>
        </ExDialog>
      )}
    </>
  );
}
