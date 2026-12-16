"use client";

import { useEffect, useRef, useState } from "react";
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

export function ScreenStage({ ownerStatus, docked }: { ownerStatus?: OwnerStatus; docked?: boolean }) {
  const sc = useScreen();
  const active = sc.active;
  if (!active) return sc.invite ? <ShareInvite sc={sc} /> : null;
  return active.mine
    ? <PresenterStudio sc={sc} ownerStatus={ownerStatus} docked={docked} />
    : <ViewerScreen sc={sc} ownerStatus={ownerStatus} docked={docked} />;
}

/** زرّ النقل بين «فوق الأداة» و«بجانبها» — للمشارِك وصاحب الغرفة */
function DockButton({ sc, docked }: { sc: ScreenState; docked?: boolean }) {
  if (!sc.canDock || !sc.setDocked) return null;
  return (
    <button type="button" className="bz-screen-dockbtn" onClick={() => sc.setDocked?.(!docked)}
      title={docked ? "اعرض الشاشة وحدها على المسرح كلّه" : "ضع الشاشة بجانب السبورة أو الأداة المفتوحة"}>
      <Icon name={docked ? "expand" : "split"} size={14} />
      <span>{docked ? "وحدها" : "بجانب الأداة"}</span>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════
   المشاهد
   ════════════════════════════════════════════════════════════ */
function ViewerScreen({ sc, ownerStatus, docked }: { sc: ScreenState; ownerStatus?: OwnerStatus; docked?: boolean }) {
  const active = sc.active!;
  const uid = active.uid;
  const [minimized, setMinimized] = useState(false);
  const [light, setLight] = useState(false);
  const [firstFrame, setFirstFrame] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const scRef = useRef(sc);
  scRef.current = sc;

  // مشاركة جديدة تظهر دائماً ولو كان المشاهد قد صغّر السابقة
  useEffect(() => { setMinimized(false); setLight(false); setFirstFrame(false); }, [uid]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.srcObject !== active.stream) { v.srcObject = active.stream; setFirstFrame(false); }
    const onFrame = () => setFirstFrame(true);
    v.addEventListener("loadeddata", onFrame);
    if (v.readyState >= 2) setFirstFrame(true);
    void v.play().catch(() => {});
    return () => v.removeEventListener("loadeddata", onFrame);
  }, [active.stream, minimized]);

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

  if (minimized && !docked) {
    return (
      <button type="button" className="bz-screen-pill" onClick={() => setMinimized(false)}>
        <span className="bz-screen-dot" aria-hidden="true" />
        <Icon name="screen" size={15} />
        <span>شاشة {active.name}</span>
        <em>عُد إليها</em>
      </button>
    );
  }

  const fullscreen = () => {
    const el = boxRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void el.requestFullscreen?.().catch(() => {});
  };

  return (
    <div ref={boxRef} className="bz-screen" data-docked={docked || undefined} role="region" aria-label={`شاشة ${active.name}`}>
      <div className="bz-screen-head">
        <span className="bz-screen-live"><span className="bz-screen-dot" aria-hidden="true" />مباشر</span>
        <b className="truncate">شاشة {active.name}</b>
        {light && <span className="bz-screen-tag" title="الصورة أقلّ وضوحاً قليلاً حتى تتحسّن شبكتك">شبكتك ضعيفة</span>}
        <span className="flex-1" />
        <DockButton sc={sc} docked={docked} />
        <button type="button" onClick={fullscreen} aria-label="ملء الشاشة" title="ملء الشاشة">
          <Icon name="expand" size={15} />
        </button>
        {!docked && (
          <button type="button" onClick={() => setMinimized(true)} aria-label="صغّر الشاشة" title="صغّر لترى السبورة">
            <Icon name="collapse" size={15} />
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
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   المشارِك — استوديو العرض
   ════════════════════════════════════════════════════════════ */
function PresenterStudio({ sc, ownerStatus, docked }: { sc: ScreenState; ownerStatus?: OwnerStatus; docked?: boolean }) {
  const active = sc.active!;
  const [ownMode, setMode] = useState<"card" | "full" | "pill">("card");
  /* بجانب الأداة: الاستوديو يملأ شاشته الثانية، فلا تكبير ولا طيّ */
  const mode = docked ? "full" : ownMode;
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
      <button type="button" className="bz-screen-pill" data-paused={sc.paused || undefined} onClick={() => setMode("card")}>
        <span className="bz-screen-dot" aria-hidden="true" />
        <span>{sc.paused ? "شاشتك متوقّفة" : "تشارك شاشتك"}</span>
        <em>افتح الاستوديو</em>
      </button>
    );
  }

  return (
    <div className="bz-studio" data-mode={mode} role="region" aria-label="استوديو العرض">
      <div className="bz-studio-head">
        <span className="bz-screen-live" data-paused={sc.paused || undefined}>
          <span className="bz-screen-dot" aria-hidden="true" />
          {sc.paused ? "متوقّفة" : "مباشر"}
        </span>
        <b className="truncate">
          {sc.paused ? "شاشتك متوقّفة مؤقّتاً" : viewers > 0 ? `يراها ${viewers} الآن` : "شاشتك جاهزة للصفّ"}
        </b>
        <span className="flex-1" />
        <DockButton sc={sc} docked={docked} />
        {!docked && (
          <>
            <button type="button" onClick={() => setMode(mode === "full" ? "card" : "full")}
              aria-label={mode === "full" ? "صغّر الاستوديو" : "كبّر الاستوديو"} title={mode === "full" ? "صغّر" : "كبّر"}>
              <Icon name={mode === "full" ? "collapse" : "expand"} size={14} />
            </button>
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
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   دعوة المشاركة — غرفة أُنشئت بـ«مشاركة الشاشة»
   ════════════════════════════════════════════════════════════ */
function ShareInvite({ sc }: { sc: ScreenState }) {
  const [supported, setSupported] = useState(true);
  useEffect(() => { setSupported(screenShareSupported()); }, []);
  return (
    <div className="bz-invite" role="dialog" aria-label="شارك شاشتك">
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
            onClick={() => { dismissShareInvite(); sc.start?.(); }}>
            <Icon name="screen" size={16} /> {sc.canShare ? "شارك شاشتك" : "لحظة… نتّصل بالصوت"}
          </button>
        )}
        <button type="button" onClick={() => dismissShareInvite()}>لاحقاً</button>
      </div>
    </div>
  );
}
