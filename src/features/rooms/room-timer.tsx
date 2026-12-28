"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClock, faPlay, faPause, faRotateLeft, faXmark } from "@fortawesome/free-solid-svg-icons";
import { serverNow } from "@/features/rooms/server-now";
import { getRoomOverlayRoot } from "@/features/rooms/room-overlay";
import { setRoomTimer, listenRoomTimer, type RoomTimer as RTimer } from "@/features/rooms/rooms";

const PRESETS = [
  { label: "5 د", s: 300 }, { label: "10 د", s: 600 }, { label: "20 د", s: 1200 },
  { label: "30 د", s: 1800 }, { label: "45 د", s: 2700 }, { label: "ساعة", s: 3600 },
];

function playAlarm() {
  try {
    const ctx = new ((window as any).AudioContext || (window as any).webkitAudioContext)();
    [880, 1100, 880, 1100].forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.25 + 0.2);
      osc.start(ctx.currentTime + i * 0.25); osc.stop(ctx.currentTime + i * 0.25 + 0.2);
    });
  } catch { /* ignore */ }
}

function fmt(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}`;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

/* ─── Hook مشترك لحالة المؤقّت ─── */
export function useTimerState(roomId: string) {
  const [timer, setTimer] = useState<RTimer | null>(null);
  const [remaining, setRemaining] = useState(0);
  const alarmFired = useRef(false);

  useEffect(() => {
    const unsub = listenRoomTimer(roomId, setTimer);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId]);

  // نعتمد على القيم الأوّلية (primitives) لا على هوية الكائن — يمنع إعادة التشغيل المتكرّرة
  const active = timer?.active ?? false;
  const duration = timer?.duration ?? 0;
  const startedAt = timer?.startedAt ?? 0;

  useEffect(() => {
    if (!timer) { setRemaining(0); return; }
    if (!active) { setRemaining(Math.max(0, duration)); return; }

    /* يرنّ لمن عاش النهاية وحده: من دخل بعدها لا يفاجئه الصوت */
    alarmFired.current = true;
    const tick = () => {
      const rem = Math.max(0, duration - (serverNow() - startedAt) / 1000);
      if (rem > 0) alarmFired.current = false;
      setRemaining(Math.ceil(rem));
      if (rem <= 0 && !alarmFired.current) { alarmFired.current = true; playAlarm(); }
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, duration, startedAt]);

  return { timer, remaining };
}

/* ═══════════════════════════════════════════════
   1) زر إعداد المؤقّت — يظهر في شريط أدوات المالك فقط
═══════════════════════════════════════════════ */
export function RoomTimerButton({ roomId, onOpen, open, onOpenChange, hideTrigger }: {
  roomId: string;
  /* يمكن التحكّم فيه من الخارج: الزرّ يعيش في درج، والمؤقّت نفسه على
     مستوى الصفحة — وإلّا فُكِّك مع الدرج وضاعت حالته. */
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  /** يُخفي الزرّ ويُبقي النافذة — للاستعمال المتحكَّم فيه */
  hideTrigger?: boolean;
  /* يُستدعى قبل فتح إعداد المؤقّت. الزرّ قد يكون داخل درج آخر
     («إجراءات الحصة»)، ودرجان فوق بعضهما يربكان الإغلاق: الخروج من
     العلوي كان يُسقط الاثنين. فيُغلق المستدعي درجه أوّلاً. */
  onOpen?: () => void;
}) {
  const [ownSetup, setOwnSetup] = useState(false);
  const showSetup = open ?? ownSetup;
  const setShowSetup = (v: boolean) => (onOpenChange ? onOpenChange(v) : setOwnSetup(v));
  const [customMin, setCustomMin] = useState("15");
  const [label, setLabel] = useState("");
  const [preset, setPreset] = useState<number | null>(null);
  const { timer } = useTimerState(roomId);

  async function start(seconds: number) {
    const t: RTimer = { duration: seconds, startedAt: serverNow(), active: true };
    if (label.trim()) t.label = label.trim();
    await setRoomTimer(roomId, t);
    setShowSetup(false); setLabel("");
  }

  const portalRoot = typeof document !== "undefined" ? (getRoomOverlayRoot() ?? document.body) : null;

  return (
    <>
      {!hideTrigger && (
      <button onClick={() => { onOpen?.(); setShowSetup(true); }}
        title="مؤقّت للتلاميذ — يظهر لهم عدّاً تنازلياً لوقت التمرين"
        className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-sm font-semibold transition ${
          timer ? "border-warning/40 bg-warning/10 text-warning" : "border-border text-text-muted hover:bg-primary/10 hover:text-primary"
        }`}>
        <FontAwesomeIcon icon={faClock} className="h-4 w-4" />
        <span className="hidden sm:inline">وقت التمرين</span>
      </button>
      )}

      {showSetup && portalRoot && createPortal(
        <div className="pointer-events-auto fixed inset-0 z-[10050] flex items-center justify-center bg-black/60 p-4" onClick={() => setShowSetup(false)}>
          <div className="w-full max-w-xs rounded-2xl bg-surface p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {/* الوصف كان بين العنوان وزرّ الإغلاق في السطر نفسه فيلتفّ العنوان
                كلمةً كلمة؛ صار تحته بعرض النافذة. */}
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="font-bold">وقت التمرين</h3>
              <button onClick={() => setShowSetup(false)} aria-label="إغلاق" className="text-text-muted hover:text-danger"><FontAwesomeIcon icon={faXmark} className="h-4 w-4" /></button>
            </div>
            <p className="mb-3 text-[11px] leading-relaxed text-text-muted">اختر مدّة، فيظهر عدّ تنازلي لكل التلاميذ ويُنبَّهون عند انتهائه.</p>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="وصف المهمة (اختياري)"
              className="mb-3 h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-text-primary outline-none focus:border-primary" />
            <div className="mb-3 grid grid-cols-3 gap-2">
              {PRESETS.map((p) => (
                <button key={p.s} onClick={() => { setPreset(p.s); setCustomMin(String(p.s / 60)); }}
                  className={`rounded-lg py-2 text-sm font-bold transition ${preset === p.s ? "bg-gradient-primary text-white" : "border border-border hover:border-primary"}`}>
                  {p.label}
                </button>
              ))}
            </div>
            <div className="mb-4 flex items-center gap-2">
              <input type="number" value={customMin} onChange={(e) => { setCustomMin(e.target.value); setPreset(null); }} min="1" max="180"
                className="h-9 w-20 rounded-md border border-border bg-background px-3 text-center text-sm text-text-primary outline-none focus:border-primary" />
              <span className="text-sm text-text-muted">دقيقة مخصّصة</span>
            </div>
            {timer && (
              <button onClick={() => { setRoomTimer(roomId, null); setShowSetup(false); }}
                className="mb-2 w-full rounded-md border border-danger/30 py-2 text-sm font-bold text-danger hover:bg-danger/10">
                إيقاف المؤقّت الحالي
              </button>
            )}
            <button onClick={() => start(preset ?? (parseFloat(customMin) || 15) * 60)}
              className="w-full rounded-md bg-gradient-primary py-2.5 text-sm font-bold text-white">ابدأ للجميع</button>
          </div>
        </div>,
        portalRoot
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════
   2) عرض المؤقّت العائم — يظهر للجميع داخل لوحة المحتوى
═══════════════════════════════════════════════ */
/* نص مختصر للمؤقّت — يُستعمل في الأشرطة المصغّرة (وضع التركيز) */
export function useTimerLabel(roomId: string): string | null {
  const { timer, remaining } = useTimerState(roomId);
  if (!timer) return null;
  return remaining === 0 ? "انتهى" : fmt(remaining);
}

export function RoomTimerDisplay({ roomId, isOwner, hidden = false }: { roomId: string; isOwner: boolean; hidden?: boolean }) {
  const { timer, remaining } = useTimerState(roomId);
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);
  /* على الهاتف كان المؤقّت (٣٠٠×١٥٠) يغطّي رأس المسرح: عنوان الملاحظات،
     وحقل رابط الفيديو. يبدأ هناك حبّةً صغيرة في الزاوية تتّسع بلمسة. */
  const [mini, setMini] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) setMini(true);
  }, []);

  // حاوية العرض: مسرح الغرفة (ليظهر داخل الشاشة الكاملة) وإلا body
  useEffect(() => {
    const pick = () => setPortalEl(document.getElementById("bz-room-stage") ?? document.body);
    pick();
    const stage = document.getElementById("bz-room-stage");
    const obs = new MutationObserver(pick);
    if (stage) obs.observe(stage, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const doneNow = !!timer && remaining === 0;
  /* انتهى الوقت: تُعرض «انتهى الوقت!» كبيرةً لحظات ثمّ تنطوي حبّةً في
     الزاوية — كانت على الحاسوب تبقى مربّعاً أخضر فوق المسرح حتى يُصفَّر. */
  useEffect(() => {
    if (!doneNow) return;
    const t = setTimeout(() => setMini(true), 5000);
    return () => clearTimeout(t);
  }, [doneNow]);

  if (!timer || !portalEl || hidden) return null;

  const pct = Math.min(100, (remaining / timer.duration) * 100);
  const danger = remaining > 0 && remaining <= 60;
  const done = remaining === 0;
  const R = 26; const C = 2 * Math.PI * R;

  async function pause() { if (timer) await setRoomTimer(roomId, { ...timer, active: false, duration: remaining }); }
  async function resume() { if (timer) await setRoomTimer(roomId, { ...timer, active: true, startedAt: serverNow() }); }
  async function reset() { await setRoomTimer(roomId, null); }

  if (mini) {
    return createPortal(
      <button
        type="button"
        onClick={() => setMini(false)}
        aria-label="مؤقّت الدرس — اضغط للتفاصيل"
        className={`pointer-events-auto fixed end-3 top-[4.5rem] z-[10050] flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-bold tabular-nums text-white shadow-lg backdrop-blur-md ${
          done ? "border-secondary bg-secondary/80" : danger ? "border-danger bg-danger/85" : "border-white/10 bg-black/70"}`}
      >
        <span aria-hidden="true">⏱</span>
        {done ? "انتهى" : fmt(remaining)}
      </button>,
      portalEl
    );
  }

  return createPortal(
    <div onClick={(e) => { if (e.target === e.currentTarget) setMini(true); }} title="اضغط للتصغير" className={`pointer-events-auto fixed left-1/2 top-16 z-[10050] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-2xl border px-3 py-2 shadow-xl backdrop-blur-md sm:top-20 ${
      done ? "border-secondary bg-secondary/20" : danger ? "border-danger bg-danger/15" : "border-white/10 bg-black/70"}`}>
      <svg width="56" height="56" viewBox="0 0 64 64" className="shrink-0">
        <circle cx="32" cy="32" r={R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="5" />
        <circle cx="32" cy="32" r={R} fill="none" stroke={done ? "#10b981" : danger ? "#ef4444" : "#3b82f6"}
          strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 0.5s linear", transform: "rotate(-90deg)", transformOrigin: "center" }} />
        <text x="32" y="38" textAnchor="middle" fontSize="15" fontWeight="bold" fill="white">{done ? "✓" : fmt(remaining)}</text>
      </svg>
      <div className="min-w-0">
        {timer.label && <p className="truncate text-xs font-semibold text-white/90 max-w-[120px]">{timer.label}</p>}
        <p onClick={() => setMini(true)} className={`text-[11px] font-bold ${done ? "text-secondary" : "text-white/60"}`}>
          {done ? "انتهى الوقت!" : danger ? "الوقت ينفد!" : "مؤقّت الدرس"}
        </p>
        {isOwner && (
          <div className="mt-1 flex gap-1">
            {timer.active && !done && <button onClick={pause} className="grid h-6 w-6 place-items-center rounded bg-white/10 text-white hover:bg-white/20"><FontAwesomeIcon icon={faPause} className="h-2.5 w-2.5" /></button>}
            {!timer.active && !done && <button onClick={resume} className="grid h-6 w-6 place-items-center rounded bg-white/10 text-white hover:bg-white/20"><FontAwesomeIcon icon={faPlay} className="h-2.5 w-2.5" /></button>}
            <button onClick={reset} className="grid h-6 w-6 place-items-center rounded bg-white/10 text-white hover:bg-white/20"><FontAwesomeIcon icon={faRotateLeft} className="h-2.5 w-2.5" /></button>
          </div>
        )}
      </div>
    </div>,
    portalEl
  );
}
