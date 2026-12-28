"use client";

import { useEffect, useState } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";
import { RoomModal } from "@/features/rooms/qism/modal";
import { minutes } from "@/features/rooms/qism/minutes";
import { useTimerState } from "@/features/rooms/room-timer";
import { serverNow } from "@/features/rooms/server-now";
import { setRoomTimer } from "@/features/rooms/rooms";
import { toast } from "@/components/ui/toast";

/* المؤقّت: رقم صغير في رأس الغرفة (أو فوق السبورة في الهاتف وملء الشاشة).
   ضغطة عليه تفتح أزرار الأستاذ. لا يغطّي ما كُتب. */

const say = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${String(m).padStart(2, "0")}:${r}`;
};

export function Clock({ roomId, isOwner, float }: { roomId: string; isOwner: boolean; float?: boolean }) {
  const { timer, remaining } = useTimerState(roomId);
  const [open, setOpen] = useState(false);
  const done = !!timer && remaining === 0;
  const [old, setOld] = useState(false);
  useEffect(() => {
    setOld(false);
    if (!done) return;
    const t = window.setTimeout(() => setOld(true), 25_000);
    return () => window.clearTimeout(t);
  }, [done]);
  if (!timer || (old && !isOwner)) return null;
  const save = (p: Partial<typeof timer>) => void setRoomTimer(roomId, { ...timer, ...p }).catch(() => toast.error("لم يُحفظ. أعد المحاولة."));
  const more = () => save(done || !timer.active ? { duration: remaining + 60, startedAt: serverNow(), active: timer.active || done } : { duration: timer.duration + 60 });
  const pct = done ? 100 : Math.max(0, Math.min(100, (remaining / timer.duration) * 100));
  return (
    <div className="q-clock" data-float={float || undefined} data-s={done ? "done" : !timer.active ? "pause" : remaining <= 60 ? "end" : undefined} data-open={open || undefined}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`المؤقّت: ${done ? "انتهى الوقت" : say(remaining)}`}>
        <i aria-hidden="true" style={{ ["--p" as string]: `${pct}%` }} />
        <strong>{done ? "انتهى الوقت" : say(remaining)}</strong>
        {(timer.label || !timer.active) && !done && <span>{!timer.active ? "متوقّف" : timer.label}</span>}
      </button>
      {open && (
        <div>
          {timer.label && <p>{timer.label}</p>}
          {isOwner ? (
            <>
              {!done && <button type="button" className="q-btn" onClick={() => (timer.active ? save({ active: false, duration: remaining }) : save({ active: true, startedAt: serverNow() }))}><Glyph name={timer.active ? "pause" : "play"} size={18} />{timer.active ? "إيقاف مؤقّت" : "استئناف"}</button>}
              <button type="button" className="q-btn" onClick={more}><Glyph name="plus" size={18} />دقيقة أخرى</button>
              <button type="button" className="q-btn q-danger" onClick={() => { setOpen(false); void setRoomTimer(roomId, null); }}>{done ? "إخفاء المؤقّت" : "إنهاء المؤقّت"}</button>
            </>
          ) : <p>{done ? "انتهى وقت التمرين." : `بقي ${minutes(Math.max(1, Math.round(remaining / 60)))} تقريباً.`}</p>}
        </div>
      )}
    </div>
  );
}

const TIMES = [2, 5, 10, 15, 20, 30, 45, 60];
export function ClockSetup({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const [min, setMin] = useState(10), [label, setLabel] = useState(""), [busy, setBusy] = useState(false);
  const step = (d: number) => setMin((m) => Math.max(1, Math.min(180, m + d)));
  const start = async () => {
    setBusy(true);
    try { await setRoomTimer(roomId, { duration: min * 60, startedAt: serverNow(), active: true, ...(label.trim() ? { label: label.trim() } : {}) }); onClose(); }
    catch { toast.error("لم يبدأ المؤقّت. أعد المحاولة."); setBusy(false); }
  };
  return (
    <RoomModal title="مؤقّت" onClose={onClose} foot={<button type="button" className="q-btn q-primary" disabled={busy} onClick={() => void start()}><Glyph name="clock" />ابدأ {minutes(min)}</button>}>
      <p>يظهر العدّ عند الجميع، وينبّههم صوت حين ينتهي.</p>
      <div className="q-ck-big">
        <button type="button" className="q-btn q-sq" onClick={() => step(-1)} aria-label="دقيقة أقلّ"><Glyph name="minus" /></button>
        <strong aria-live="polite">{min}<span>{min >= 3 && min <= 10 ? "دقائق" : "دقيقة"}</span></strong>
        <button type="button" className="q-btn q-sq" onClick={() => step(1)} aria-label="دقيقة أكثر"><Glyph name="plus" /></button>
      </div>
      <div className="q-ck-times" role="group" aria-label="أوقات جاهزة">{TIMES.map((t) => <button key={t} type="button" aria-pressed={min === t} onClick={() => setMin(t)}>{t}</button>)}</div>
      <label className="q-fld"><span>لماذا؟ (اختياري)</span><input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="مثال: حلّ السؤال 2" /></label>
    </RoomModal>
  );
}
