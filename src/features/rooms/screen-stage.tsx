"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useScreen } from "@/features/voice/screen-store";

/* ════════════════════════════════════════════════════════════
   الشاشة المشارَكة على المسرح

   المشاهد: تعلو المسرح كلّه (السبورة والملفّات تحتها كما هي)، ويستطيع
   أن يصغّرها ليرى ما تحتها ثمّ يعود إليها. المشارِك نفسه لا يرى شاشته
   على المسرح — لو شارك هذه النافذة لرأى مرآةً لا نهاية لها — بل شريطاً
   صغيراً: «أنت تشارك شاشتك» وزرّ الإيقاف.

   الشبكة الضعيفة: نقيس الاستقبال كلّ 4 ثوانٍ. فقدٌ ملحوظ في الحزم ⇒
   ننزل إلى الطبقة الخفيفة «h» عند هذا المشاهد وحده؛ وبعد 30 ثانية
   مستقرّة نعود إلى الكاملة. الصوت مسارٌ مستقلّ ذو أولوية فلا يتأثّر.
════════════════════════════════════════════════════════════ */
export function ScreenStage() {
  const sc = useScreen();
  const active = sc.active;
  const [minimized, setMinimized] = useState(false);
  const [light, setLight] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const remote = active && !active.mine ? active : null;
  const uid = remote?.uid ?? "";

  // مشاركة جديدة تظهر دائماً ولو كان المشاهد قد صغّر السابقة
  useEffect(() => { setMinimized(false); setLight(false); }, [uid]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !remote) return;
    if (v.srcObject !== remote.stream) v.srcObject = remote.stream;
    void v.play().catch(() => {});
  }, [remote, minimized]);

  /* ── الطبقة الخفيفة تلقائياً عند ضعف الشبكة ──
     الدوالّ من مرجع: تُنشر من جديد مع كلّ تغيّر في الحضور، ولو كانت في
     الاعتماديات لأُعيد العدّ من الصفر وبقي المشاهد عالقاً في «h». */
  const scRef = useRef(sc);
  scRef.current = sc;
  useEffect(() => {
    if (!uid) return;
    const stats = (u: string) => scRef.current.stats?.(u) ?? Promise.resolve(null);
    const setLayer = (u: string, rid: "f" | "h") => scRef.current.setLayer?.(u, rid);
    let prev: { lost: number; received: number } | null = null;
    let bad = 0;
    let good = 0;
    let isLight = false;
    const t = setInterval(async () => {
      const s = await stats(uid);
      if (!s) return;
      if (prev) {
        const lost = Math.max(0, s.lost - prev.lost);
        const got = Math.max(0, s.received - prev.received);
        const ratio = lost + got > 0 ? lost / (lost + got) : 0;
        const poor = ratio > 0.05 || (got > 0 && s.fps > 0 && s.fps < 1.5);
        if (poor) { bad += 1; good = 0; } else { good += 1; bad = 0; }
        if (!isLight && bad >= 2) { isLight = true; setLight(true); setLayer(uid, "h"); }
        else if (isLight && good >= 8) { isLight = false; setLight(false); setLayer(uid, "f"); }
      }
      prev = { lost: s.lost, received: s.received };
    }, 4000);
    return () => clearInterval(t);
  }, [uid]);

  if (!active) return null;

  if (active.mine) {
    return (
      <div className="bz-screen-mine" role="status">
        <span className="bz-screen-dot" aria-hidden="true" />
        <span className="min-w-0">
          <b>أنت تشارك شاشتك</b>
          <span>يراها الصفّ الآن · وضع المستندات (نصّ واضح، استهلاك قليل)</span>
        </span>
        <button type="button" onClick={() => sc.stop?.()} className="bz-screen-stop">
          <Icon name="close" size={14} /> أوقف المشاركة
        </button>
      </div>
    );
  }

  if (minimized) {
    return (
      <button type="button" className="bz-screen-pill" onClick={() => setMinimized(false)}>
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
    <div ref={boxRef} className="bz-screen" role="region" aria-label={`شاشة ${active.name}`}>
      <div className="bz-screen-head">
        <span className="bz-screen-dot" aria-hidden="true" />
        <b className="truncate">شاشة {active.name}</b>
        {light && <span className="bz-screen-tag" title="شبكتك ضعيفة الآن: نعرض نسخة أخفّ والصوت أولوية">نسخة خفيفة</span>}
        <span className="flex-1" />
        <button type="button" onClick={fullscreen} aria-label="ملء الشاشة" title="ملء الشاشة">
          <Icon name="expand" size={15} />
        </button>
        <button type="button" onClick={() => setMinimized(true)} aria-label="صغّر الشاشة" title="صغّر لترى السبورة">
          <Icon name="collapse" size={15} />
        </button>
      </div>
      <video ref={videoRef} autoPlay playsInline muted className="bz-screen-video" />
    </div>
  );
}
