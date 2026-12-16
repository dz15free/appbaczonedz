"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { useScreen, dismissShareInvite, screenShareSupported, type ScreenState } from "@/features/voice/screen-store";
import type { OwnerStatus } from "@/features/rooms/rooms";

/* ════════════════════════════════════════════════════════════
   الشاشة المشارَكة على المسرح

   ── المشاهد ──
   الشاشة تعلو المسرح كلّه (السبورة والملفّات تحتها كما هي)، ويصغّرها
   ليرى ما تحتها ثمّ يعود إليها. وفي زاويتها **إطار الأستاذ**: صورته،
   اسمه، ميكروفونه (يضيء حين يتكلّم)، وحالته: حاضر · سيعود حالاً ·
   مشغول · متوقّف مؤقّتاً · قادم (يتّصل) · غائب.

   ── المشارِك (استوديو العرض) ──
   لوحة عائمة فيها معاينة حيّة لما يراه الصفّ بالضبط، وإطاره هو،
   وأزراره: الميكروفون، إيقاف الشاشة مؤقّتاً واستئنافها (بلا نافذة
   اختيار)، تغيير النافذة بلا قطع، وإنهاء المشاركة. تُكبَّر لتملأ
   المسرح أو تُطوى إلى شارة صغيرة.

   ── الشبكة الضعيفة ──
   نقيس فقد الحزم كلّ 4 ثوانٍ: فقدٌ ملحوظ ⇒ الطبقة الخفيفة «h» عند هذا
   المشاهد وحده؛ وبعد 30 ثانية مستقرّة نعود إلى الكاملة. لا نقيس عدد
   الصور: الشاشة الثابتة (شريحة) لا تُرسل صوراً جديدة أصلاً.
════════════════════════════════════════════════════════════ */

/* ════════════════════════════════════════════════════════════
   نافذة عائمة — تُسحب من رأسها وتُكبَّر وتُصغَّر من زاويتها

   الشاشة لا تغطّي السبورة رغماً عنك: تضعها حيث تريد على المسرح
   وبالحجم الذي تريد. الموضع يُحفظ على هذا الجهاز (لكلّ دور مفتاحه)،
   ويُعاد ضبطه داخل حدود المسرح كلّما تغيّر حجمه.
   ════════════════════════════════════════════════════════════ */
type Box = { x: number; y: number; w?: number };
const MIN_W = 240;
const GAP = 8;

function useFloatWindow(key: string, enabled: boolean, resizable = true) {
  const ref = useRef<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) || "null") as Box | null;
      if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) setBox(v);
    } catch { /* ignore */ }
  }, [key]);

  /** يبقي النافذة كاملةً داخل المسرح */
  const clamp = useCallback((b: Box): Box => {
    const el = ref.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return b;
    const pw = parent.clientWidth, ph = parent.clientHeight;
    const w = resizable && b.w ? Math.round(Math.min(Math.max(b.w, MIN_W), Math.max(MIN_W, pw - GAP * 2))) : undefined;
    const ew = w ?? el.offsetWidth;
    const eh = el.offsetHeight;
    return {
      x: Math.round(Math.min(Math.max(b.x, GAP), Math.max(GAP, pw - ew - GAP))),
      y: Math.round(Math.min(Math.max(b.y, GAP), Math.max(GAP, ph - eh - GAP))),
      w,
    };
  }, [resizable]);

  // بعد كلّ رسم (تغيّر الحجم يغيّر الارتفاع) وعند تغيّر حجم النافذة
  useLayoutEffect(() => {
    if (!enabled || !box) return;
    const c = clamp(box);
    if (c.x !== box.x || c.y !== box.y || c.w !== box.w) setBox(c);
  }, [enabled, box, clamp]);
  useEffect(() => {
    if (!enabled) return;
    const on = () => setBox((b) => (b ? clamp(b) : b));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [enabled, clamp]);

  const current = (): Box => {
    const el = ref.current!;
    const pr = (el.offsetParent as HTMLElement).getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - pr.left, y: r.top - pr.top, w: resizable ? r.width : undefined };
  };

  const track = (e: React.PointerEvent, next: (dx: number, dy: number, start: Box) => Box) => {
    if (!enabled || !ref.current?.offsetParent || (e.pointerType === "mouse" && e.button !== 0)) return;
    const start = current();
    const sx = e.clientX, sy = e.clientY;
    let last = start;
    moved.current = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved.current && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved.current = true;
      ev.preventDefault();
      last = clamp(next(dx, dy, start));
      setBox(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.style.userSelect = "";
      if (moved.current) { try { localStorage.setItem(key, JSON.stringify(last)); } catch { /* ignore */ } }
    };
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  /** السحب من الرأس — الأزرار فيه تبقى أزراراً */
  const onDragStart = (e: React.PointerEvent, allowButtons = false) => {
    if (!allowButtons && (e.target as HTMLElement).closest("button")) return;
    track(e, (dx, dy, st) => ({ ...st, x: st.x + dx, y: st.y + dy }));
  };
  /** الزاوية السفلى اليسرى: يكبر نحو وسط المسرح وتبقى الحافّة اليمنى في مكانها */
  const onResizeStart = (e: React.PointerEvent) => {
    e.stopPropagation();
    track(e, (dx, _dy, st) => {
      const right = st.x + (st.w ?? 0);
      const w = Math.min(Math.max(MIN_W, (st.w ?? 0) - dx), right - GAP);
      return { x: right - w, y: st.y, w };
    });
  };
  const reset = () => { setBox(null); try { localStorage.removeItem(key); } catch { /* ignore */ } };

  const style: React.CSSProperties | undefined = enabled && box
    ? { left: box.x, top: box.y, right: "auto", bottom: "auto", transform: "none", ...(box.w ? { width: box.w } : {}) }
    : undefined;

  /** هل انتهت الضغطة سحباً؟ (فلا تُعدّ نقرة) */
  const wasDragged = () => moved.current;

  return { ref, style, onDragStart, onResizeStart, wasDragged, reset };
}

/** مقبض تغيير الحجم في الزاوية */
function ResizeGrip({ onPointerDown }: { onPointerDown: (e: React.PointerEvent) => void }) {
  return (
    <span className="bz-float-grip" onPointerDown={onPointerDown} role="separator" aria-label="اسحب لتكبير النافذة أو تصغيرها" title="اسحب لتكبير النافذة أو تصغيرها">
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 5 5 1M1 9 9 1M1 11.5 11.5 1" /></svg>
    </span>
  );
}

/** الشارة الصغيرة — تُسحب أيضاً، والضغطة (بلا سحب) تعيد النافذة */
function ScreenPill({ storageKey, paused, onOpen, children }: {
  storageKey: string; paused?: boolean; onOpen: () => void; children: React.ReactNode;
}) {
  const fw = useFloatWindow(storageKey, true, false);
  return (
    <button
      ref={(el) => { fw.ref.current = el; }}
      type="button"
      className="bz-screen-pill"
      data-paused={paused || undefined}
      style={fw.style}
      onPointerDown={(e) => fw.onDragStart(e, true)}
      onClick={() => { if (!fw.wasDragged()) onOpen(); }}
      title="اضغط لتعيدها، أو اسحبها إلى مكان آخر"
    >
      {children}
    </button>
  );
}

type Presence = "present" | "brb" | "busy" | "paused" | "connecting" | "absent";

const PRESENCE: Record<Presence, { label: string; tone: "ok" | "warn" | "muted" | "info" }> = {
  present: { label: "حاضر", tone: "ok" },
  brb: { label: "سيعود حالاً", tone: "warn" },
  busy: { label: "مشغول", tone: "warn" },
  paused: { label: "الشاشة متوقّفة مؤقّتاً", tone: "warn" },
  connecting: { label: "قادم · يتّصل", tone: "info" },
  absent: { label: "غائب", tone: "muted" },
};

function presenceOf(
  sc: ScreenState, uid: string, ownerStatus: OwnerStatus | undefined,
  opts: { paused: boolean; firstFrame: boolean },
): Presence {
  const person = sc.people.find((p) => p.uid === uid);
  if (!person) return "absent";
  if (opts.paused) return "paused";
  if (!opts.firstFrame) return "connecting";
  if (uid === sc.ownerId && ownerStatus === "brb") return "brb";
  if (uid === sc.ownerId && ownerStatus === "busy") return "busy";
  return "present";
}

/** إطار الأستاذ: صورة بحلقة تضيء مع صوته، اسم، ميكروفون، وحالة */
function PresenterFrame({
  uid, name, micOn, speaking, presence, role, compact,
}: {
  uid: string; name: string; micOn: boolean; speaking: boolean; presence: Presence;
  role: string; compact?: boolean;
}) {
  const p = PRESENCE[presence];
  return (
    <div className="bz-presenter" data-compact={compact || undefined} data-speaking={(speaking && micOn) || undefined}>
      <span className="bz-presenter-av">
        <LiveAvatar uid={uid} name={name || "أ"} size="md" className="h-full w-full" />
        <span className="bz-presenter-mic" data-on={micOn || undefined} title={micOn ? "الميكروفون مفتوح" : "الميكروفون مغلق"}>
          <Icon name={micOn ? "mic" : "micOff"} size={10} />
        </span>
      </span>
      <span className="min-w-0">
        <b className="bz-presenter-name">{name}</b>
        <span className="bz-presenter-meta">
          <span className="bz-presenter-role">{role}</span>
          <span className="bz-presenter-chip" data-tone={p.tone}><i aria-hidden="true" />{p.label}</span>
        </span>
      </span>
      {speaking && micOn && <span className="bz-presenter-bars" aria-label="يتكلّم الآن"><i /><i /><i /></span>}
    </div>
  );
}

/** مكان الشاشة: «main» سطح المسرح نفسه (مثل السبورة) · «side» شاشة ثانية
    بجانب الأداة · بلا قيمة: نافذة عائمة فوق المسرح تُحرَّك وتُكبَّر */
export type ScreenPlace = "main" | "side";

export function ScreenStage({ ownerStatus, place, slot }: { ownerStatus?: OwnerStatus; place?: ScreenPlace; slot?: boolean }) {
  const sc = useScreen();
  const active = sc.active;
  if (!active) return sc.invite ? <ShareInvite sc={sc} slot={slot} /> : null;
  return active.mine
    ? <PresenterStudio sc={sc} ownerStatus={ownerStatus} place={place} />
    : <ViewerScreen sc={sc} ownerStatus={ownerStatus} place={place} />;
}

/** أزرار المكان — للمشارِك وصاحب الغرفة: في المسرح · بجانب الأداة · نافذة عائمة */
function PlaceButtons({ sc, place }: { sc: ScreenState; place?: ScreenPlace }) {
  if (!sc.canDock || !sc.setDock) return null;
  const btn = (to: ScreenPlace | null, icon: "split" | "square" | "pip", label: string, title: string) => (
    <button type="button" className="bz-screen-dockbtn" onClick={() => sc.setDock?.(to)} title={title}>
      <Icon name={icon} size={14} />
      <span>{label}</span>
    </button>
  );
  return (
    <>
      {place !== "side" && btn("side", "split", "بجانب الأداة", "ضع الشاشة بجانب السبورة أو الأداة المفتوحة")}
      {place !== "main" && btn("main", "square", "في المسرح", "اجعل الشاشة سطح المسرح نفسه، مثل السبورة")}
      {place && btn(null, "pip", "نافذة عائمة", "نافذة تنقلها وتكبّرها وتصغّرها فوق المسرح")}
    </>
  );
}

/* ════════════════════════════════════════════════════════════
   المشاهد
   ════════════════════════════════════════════════════════════ */
function ViewerScreen({ sc, ownerStatus, place }: { sc: ScreenState; ownerStatus?: OwnerStatus; place?: ScreenPlace }) {
  const docked = !!place;
  const active = sc.active!;
  const uid = active.uid;
  /* «full» تعلو المسرح · «float» نافذة تُحرَّك · «min» شارة صغيرة.
     الاختيار يُحفظ على الجهاز: من فضّلها نافذةً يجدها نافذةً في الحصّة التالية. */
  const [view, setViewState] = useState<"full" | "float" | "min">("full");
  useEffect(() => {
    try { const v = localStorage.getItem("bz-screen-view"); if (v === "float") setViewState("float"); } catch { /* ignore */ }
  }, []);
  const setView = (v: "full" | "float" | "min") => {
    setViewState(v);
    if (v !== "min") { try { localStorage.setItem("bz-screen-view", v); } catch { /* ignore */ } }
  };
  const minimized = view === "min" && !docked;
  const floating = view === "float" && !docked;
  const fw = useFloatWindow("bz-screen-float-viewer", floating);
  const [light, setLight] = useState(false);
  const [firstFrame, setFirstFrame] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const scRef = useRef(sc);
  scRef.current = sc;

  // مشاركة جديدة تظهر دائماً ولو كان المشاهد قد صغّر السابقة
  useEffect(() => { setViewState((v) => (v === "min" ? "full" : v)); setLight(false); setFirstFrame(false); }, [uid]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.srcObject !== active.stream) { v.srcObject = active.stream; setFirstFrame(false); }
    const onFrame = () => setFirstFrame(true);
    v.addEventListener("loadeddata", onFrame);
    if (v.readyState >= 2) setFirstFrame(true);
    void v.play().catch(() => {});
    return () => v.removeEventListener("loadeddata", onFrame);
  }, [active.stream, minimized, floating]);

  /* الدوالّ من مرجع: تُنشر من جديد مع كلّ تغيّر في الحضور، ولو كانت في
     الاعتماديات لأُعيد العدّ من الصفر وبقي المشاهد عالقاً في «h». */
  useEffect(() => {
    let prev: { lost: number; received: number } | null = null;
    let bad = 0;
    let good = 0;
    let isLight = false;
    const t = setInterval(async () => {
      const s = await (scRef.current.stats?.(uid) ?? Promise.resolve(null));
      if (!s) return;
      if (prev) {
        const lost = Math.max(0, s.lost - prev.lost);
        const got = Math.max(0, s.received - prev.received);
        const poor = lost + got > 20 && lost / (lost + got) > 0.05;
        if (poor) { bad += 1; good = 0; } else { good += 1; bad = 0; }
        if (!isLight && bad >= 2) { isLight = true; setLight(true); scRef.current.setLayer?.(uid, "h"); }
        else if (isLight && good >= 8) { isLight = false; setLight(false); scRef.current.setLayer?.(uid, "f"); }
      }
      prev = { lost: s.lost, received: s.received };
    }, 4000);
    return () => clearInterval(t);
  }, [uid]);

  const person = sc.people.find((p) => p.uid === uid);
  const paused = !!person?.screenPaused;
  const presence = presenceOf(sc, uid, ownerStatus, { paused, firstFrame });
  const isHost = uid === sc.ownerId;

  if (minimized) {
    return (
      <ScreenPill storageKey="bz-screen-pill-viewer" onOpen={() => setView("full")}>
        <span className="bz-screen-dot" aria-hidden="true" />
        <Icon name="screen" size={15} />
        <span>شاشة {active.name}</span>
        <em>عُد إليها</em>
      </ScreenPill>
    );
  }

  const fullscreen = () => {
    const el = boxRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void el.requestFullscreen?.().catch(() => {});
  };

  return (
    <div
      ref={(el) => { boxRef.current = el; fw.ref.current = el; }}
      className="bz-screen"
      data-docked={docked || undefined}
      data-float={floating || undefined}
      style={fw.style}
      role="region"
      aria-label={`شاشة ${active.name}`}
    >
      <div className="bz-screen-head" onPointerDown={floating ? fw.onDragStart : undefined}
        title={floating ? "اسحب من هنا لتنقل النافذة" : undefined}>
        <span className="bz-screen-live"><span className="bz-screen-dot" aria-hidden="true" />مباشر</span>
        <b className="truncate">شاشة {active.name}</b>
        {light && <span className="bz-screen-tag" title="الصورة أقلّ وضوحاً قليلاً حتى تتحسّن شبكتك">شبكتك ضعيفة</span>}
        <span className="flex-1" />
        {!floating && <PlaceButtons sc={sc} place={place} />}
        {!docked && (
          floating ? (
            <button type="button" onClick={() => setView("full")} aria-label="كبّر على المسرح كلّه" title="كبّر على المسرح كلّه">
              <Icon name="square" size={14} />
            </button>
          ) : (
            <button type="button" onClick={() => setView("float")} aria-label="نافذة صغيرة تُحرَّك" title="نافذة صغيرة تنقلها حيث تريد">
              <Icon name="pip" size={15} />
            </button>
          )
        )}
        <button type="button" onClick={fullscreen} aria-label="ملء الشاشة" title="ملء الشاشة">
          <Icon name="expand" size={15} />
        </button>
        {!docked && (
          <button type="button" onClick={() => setView("min")} aria-label="اطوِ الشاشة" title="اطوِ إلى شارة لترى السبورة كاملة">
            <Icon name="minus" size={15} />
          </button>
        )}
      </div>
      <div className="bz-screen-body">
        <video ref={videoRef} autoPlay playsInline muted className="bz-screen-video" />
        {(paused || !firstFrame) && (
          <div className="bz-screen-veil">
            <span className="bz-screen-veil-av">
              <LiveAvatar uid={uid} name={active.name || "أ"} size="xl" className="h-full w-full" />
            </span>
            <b>{paused ? "أوقف الشاشة مؤقّتاً" : "الشاشة في الطريق…"}</b>
            <span>{paused ? "ستعود هنا فور استئنافها. الصوت مستمرّ." : "لحظات ويظهر ما يعرضه."}</span>
          </div>
        )}
        <div className="bz-screen-frame">
          <PresenterFrame
            uid={uid}
            name={active.name}
            micOn={!!person?.micOn}
            speaking={!!sc.speaking[uid]}
            presence={presence}
            role={isHost ? "الأستاذ" : "يعرض الآن"}
          />
        </div>
      </div>
      {floating && <ResizeGrip onPointerDown={fw.onResizeStart} />}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   المشارِك — استوديو العرض
   ════════════════════════════════════════════════════════════ */
function PresenterStudio({ sc, ownerStatus, place }: { sc: ScreenState; ownerStatus?: OwnerStatus; place?: ScreenPlace }) {
  const active = sc.active!;
  const docked = !!place;
  const [ownMode, setMode] = useState<"card" | "full" | "pill">("card");
  /* في المسرح أو بجانب الأداة: الاستوديو يملأ إطاره، فلا تكبير ولا طيّ */
  const mode = docked ? "full" : ownMode;
  const fw = useFloatWindow("bz-screen-float-studio", mode === "card");
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.srcObject !== active.stream) v.srcObject = active.stream;
    void v.play().catch(() => {});
  }, [active.stream, mode]);

  const viewers = Math.max(0, sc.people.length - 1);
  const presence = presenceOf(sc, active.uid, ownerStatus, { paused: sc.paused, firstFrame: true });
  const isHost = active.uid === sc.ownerId;

  if (mode === "pill") {
    return (
      <ScreenPill storageKey="bz-screen-pill-studio" paused={sc.paused} onOpen={() => setMode("card")}>
        <span className="bz-screen-dot" aria-hidden="true" />
        <span>{sc.paused ? "شاشتك متوقّفة" : "تشارك شاشتك"}</span>
        <em>افتح الاستوديو</em>
      </ScreenPill>
    );
  }

  return (
    <div ref={(el) => { fw.ref.current = el; }} className="bz-studio" data-mode={mode} style={fw.style} role="region" aria-label="استوديو العرض">
      <div className="bz-studio-head" onPointerDown={mode === "card" ? fw.onDragStart : undefined}
        title={mode === "card" ? "اسحب من هنا لتنقل الاستوديو" : undefined}>
        <span className="bz-screen-live" data-paused={sc.paused || undefined}>
          <span className="bz-screen-dot" aria-hidden="true" />
          {sc.paused ? "متوقّفة" : "مباشر"}
        </span>
        <b className="truncate">
          {sc.paused ? "شاشتك متوقّفة مؤقّتاً" : viewers > 0 ? `يراها ${viewers} الآن` : "شاشتك جاهزة للصفّ"}
        </b>
        <span className="flex-1" />
        <PlaceButtons sc={sc} place={place} />
        {!docked && (
          <>
            {/* «في المسرح» يغني عن «كبّر» لمن يملك تغيير المكان */}
            {!(sc.canDock && sc.setDock) && <button type="button" onClick={() => setMode(mode === "full" ? "card" : "full")}
              aria-label={mode === "full" ? "نافذة صغيرة تُحرَّك" : "كبّر على المسرح كلّه"}
              title={mode === "full" ? "نافذة صغيرة تنقلها حيث تريد" : "كبّر على المسرح كلّه"}>
              <Icon name={mode === "full" ? "pip" : "square"} size={14} />
            </button>}
            <button type="button" onClick={() => setMode("pill")} aria-label="اطوِ الاستوديو" title="اطوِ إلى شارة">
              <Icon name="minus" size={14} />
            </button>
          </>
        )}
      </div>

      <div className="bz-studio-preview">
        <video ref={videoRef} autoPlay playsInline muted />
        {sc.paused && (
          <div className="bz-studio-paused">
            <Icon name="pause" size={22} />
            <b>الصفّ لا يرى شيئاً الآن</b>
            <span>اضغط «استأنف» لتعود الشاشة فوراً</span>
          </div>
        )}
        <span className="bz-studio-badge">ما يراه الصفّ</span>
      </div>

      <div className="bz-studio-me">
        <PresenterFrame
          uid={active.uid}
          name={active.name}
          micOn={sc.micOn}
          speaking={!!sc.speaking[active.uid]}
          presence={presence}
          role={isHost ? "الأستاذ · أنت" : "أنت تعرض"}
          compact
        />
      </div>

      <div className="bz-studio-controls">
        <button type="button" className="bz-studio-btn" data-on={sc.micOn || undefined} disabled={sc.micBusy}
          onClick={() => sc.toggleMic?.()} aria-pressed={sc.micOn}>
          <Icon name={sc.micOn ? "mic" : "micOff"} size={16} />
          <span>{sc.micOn ? "الميكروفون" : sc.micBusy ? "لحظة…" : "افتح الميكروفون"}</span>
        </button>
        <button type="button" className="bz-studio-btn" data-warn={sc.paused || undefined}
          onClick={() => sc.setPaused?.(!sc.paused)} aria-pressed={sc.paused}>
          <Icon name={sc.paused ? "play" : "pause"} size={16} />
          <span>{sc.paused ? "استأنف الشاشة" : "أوقف مؤقّتاً"}</span>
        </button>
        <button type="button" className="bz-studio-btn" onClick={() => sc.switchWindow?.()}>
          <Icon name="screen" size={16} />
          <span>غيّر النافذة</span>
        </button>
        <button type="button" className="bz-studio-btn is-stop" onClick={() => sc.stop?.()}>
          <Icon name="close" size={16} />
          <span>أنهِ المشاركة</span>
        </button>
      </div>
      <p className="bz-studio-tip">نصيحة: شارك نافذة الدرس (الشرائح أو البرنامج) بدل هذه الصفحة.</p>
      {mode === "card" && <ResizeGrip onPointerDown={fw.onResizeStart} />}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   دعوة المشاركة — غرفة أُنشئت بـ«مشاركة الشاشة»
   ════════════════════════════════════════════════════════════ */
function ShareInvite({ sc, slot }: { sc: ScreenState; slot?: boolean }) {
  const [supported, setSupported] = useState(true);
  useEffect(() => { setSupported(screenShareSupported()); }, []);
  return (
    <div className="bz-invite" data-slot={slot || undefined} role={slot ? "region" : "dialog"} aria-label="شارك شاشتك">
      <span className="bz-invite-ic"><Icon name="screen" size={26} /></span>
      <b>شارك شاشتك مع الصفّ</b>
      <span>
        {supported
          ? "اختر نافذة الدرس (شرائح، برنامج، تصحيح) ويراها الجميع فوراً، على الحاسوب والهاتف."
          : "تبدأ مشاركة الشاشة من متصفّح الحاسوب. افتح هذه الغرفة على حاسوبك، والتلاميذ يشاهدون من أيّ جهاز."}
      </span>
      <div className="bz-invite-actions">
        {supported && (
          <button type="button" className="is-primary" disabled={!sc.canShare || sc.busy}
            onClick={() => { if (sc.startWith) sc.startWith("main"); else { dismissShareInvite(); sc.start?.(); } }}>
            <Icon name="screen" size={16} /> {sc.canShare ? "شارك شاشتك" : "لحظة… نتّصل بالصوت"}
          </button>
        )}
        <button type="button" onClick={() => dismissShareInvite()}>لاحقاً</button>
      </div>
    </div>
  );
}
