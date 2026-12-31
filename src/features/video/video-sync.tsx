"use client";

import { toast } from "@/components/ui/toast";
import { useEffect, useRef, useState } from "react";
import { ref, onValue, set, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { VideoPicker, rememberVideo } from "./video-picker";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner, faVolumeHigh, faVolumeXmark } from "@fortawesome/free-solid-svg-icons";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window { YT: any; onYouTubeIframeAPIReady?: () => void; }
}

import { isAppMode } from "@/lib/app-mode";
import { detectSource, videoStateFor, type VideoState } from "@/features/video/video-url";

/* واجهة BacZone Player للمالك — أزرارنا فوق المشغّل، والتزامن أدناه كما هو */
import { PlayerChrome, youtubeAdapter, html5Adapter, type MediaAdapter } from "@/components/player/bz-player";
import { DEFAULT_LOGO } from "@/lib/brand-assets";

/** هل يسمح المتصفّح بالصوت دون لمسة على الفيديو؟ التطبيق نعم. والمتصفّح إن
    لمس التلميذ الصفحة قبلها (دخل من الباب). iPhone يشترط لمسة في كلّ مرّة. */
function soundAllowed(): boolean {
  if (typeof navigator === "undefined") return false;
  if (isAppMode()) return true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return !ios && !!(navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
}

export function VideoSync({ roomId, isOwner, onEnded, onPicking }: {
  roomId: string;
  isOwner: boolean;
  /** انتهى الفيديو عند المالك — تُشغَّل به قائمة الانتظار */
  onEnded?: () => void;
  /** المنتقي مفتوح: يحتاج مساحة أكبر من إطار الفيديو على الهاتف */
  onPicking?: (open: boolean) => void;
}) {
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
  /* بعد تشغيل فيديو يُطوى حقل الرابط إلى سطر واحد: على الهاتف كان الحقل
     والزرّ والنصيحة يأخذون المسرح كلّه فلا يظهر من الفيديو إلّا أزراره. */
  const [editingUrl, setEditingUrl] = useState(false);
  const [state, setState] = useState<VideoState | null>(null);
  /* صوت التلميذ حالة واحدة يُشتقّ منها الزرّ. كان الزرّ يظهر عند تحميل فيديو
     يعمل فقط: من دخل والفيديو متوقّف بقي بلا صوت وبلا زرّ. */
  const [heard, setHeard] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const statePath = `roomLive/${roomId}/videoState`;

  /*
   * ─── نهج معزول للـ YouTube ───────────────────────────────────────────────
   * نُنشئ حاوية ثابتة (stableWrapRef) لا يُعيد React رسمها أبداً.
   * ثم نُلصق بداخلها <div> يُنشئه YouTube ويحوّله إلى <iframe>.
   * هكذا تختفي أخطاء insertBefore لأن React لا يعرف بالـ <div> الداخلي.
   */
  const stableWrapRef = useRef<HTMLDivElement>(null); // حاوية React مستقرة
  const ytPlayerRef = useRef<any>(null);
  const ytReady = useRef(false);
  const applyingRemote = useRef(false);
  const stateRef = useRef<VideoState | null>(null);
  const mp4Ref = useRef<HTMLVideoElement>(null);
  const studentUnmuted = useRef(false); // هل صوت التلميذ مفتوح؟
  const refused = useRef(false);        // جرّبنا الصوت بلا لمسة فرفضه المتصفّح
  const guard = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setSound = (on: boolean) => { studentUnmuted.current = on; setHeard(on); };
  const stageRef = useRef<HTMLDivElement>(null);
  const [ytAdapter, setYtAdapter] = useState<MediaAdapter | null>(null);
  const [mp4Adapter, setMp4Adapter] = useState<MediaAdapter | null>(null);

  /* ── استمع لتغيّرات الحالة ── */
  useEffect(() => {
    const unsub = onValue(ref(rtdb, statePath), (snap) => {
      const raw = snap.val() as any;
      /* 🐛 حالة محذوفة كانت تُهمَل: يوقف المالك ويُزيل الفيديو فيبقى
         عند المنضمّ يعمل إلى الأبد. الإزالة أمرٌ أيضاً — وأصرحها. */
      if (!raw) {
        stateRef.current = null;
        try { ytPlayerRef.current?.pauseVideo?.(); } catch { /* ignore */ }
        try { mp4Ref.current?.pause(); } catch { /* ignore */ }
        return;
      }
      if (!raw.sourceType) raw.sourceType = raw.videoId ? "youtube" : "direct";
      const s = raw as VideoState;
      const prev = stateRef.current;
      stateRef.current = s;
      setState(s);

      /* ════════════════════════════════════════════════════════
         🐛 المالك كان يعطّل نفسه كل خمس ثوانٍ.

         الدفع الدوري (كل 5000ms) يكتب في RTDB، فيعود الصدى إلى
         المالك نفسه، فيمرّ من `syncToPlayer` التي ترفع
         `applyingRemote` لمدّة 1600ms. وفي تلك النافذة يتجاهل
         `onStateChange` كل شيء:

             if (!isOwner || applyingRemote.current || destroyed) return;

         أي أنّ **الأستاذ لو أوقف الفيديو خلالها لم يُبثّ إيقافه
         إطلاقاً**. نافذة 1.6 ثانية من كل 5 ⇒ نحو ثلث الأوامر يضيع
         عشوائياً. وهذا بالضبط شكل «أحياناً يتوقّف عندهم وأحياناً لا».

         والمالك مصدر الحقيقة أصلاً: مشغّله هو الذي وَلَّد هذه الحالة،
         فإعادة تطبيقها عليه لا تضيف شيئاً وتُحدث الضرر وحده. يبقى
         عليه تطبيق ما قد يأتي من غير مشغّله — الفيديو الجديد والكتم
         العامّ — ولا شيء غيره.
         ════════════════════════════════════════════════════════ */
      const sameMedia =
        prev && prev.sourceType === s.sourceType &&
        prev.videoId === s.videoId && prev.videoUrl === s.videoUrl;
      if (isOwner && sameMedia) {
        if ((prev?.muted ?? false) !== (s.muted ?? false)) applyMute(s.muted ?? false);
        return;
      }

      syncToPlayer(s, prev);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  function syncToPlayer(s: VideoState, prev: VideoState | null) {
    if (s.sourceType === "youtube") {
      const p = ytPlayerRef.current;
      /* 🐛 هنا كان يضيع الأمر. المشغّل غير جاهز ⇒ خروج صامت، والمستمع
         لا يُطلق إلّا عند **تغيّر** الحالة — فلا فرصة ثانية. لكنّ
         `stateRef.current` مُحدَّثة دائماً (تُضبط قبل النداء)،
         و`onReady` يُعيد تطبيقها عبر هذه الدالة نفسها. */
      if (!p || !ytReady.current) return;
      applyingRemote.current = true;
      trySound(s);
      if (!prev || prev.videoId !== s.videoId) {
        // التلاميذ: ابدأ مكتوماً ليسمح iOS بالتشغيل التلقائي
        if (!isOwner && !studentUnmuted.current) { try { p.mute?.(); } catch { /* ignore */ } }

        /* 🐛 **سبب «المالك يوقف الفيديو ولا يتوقف عند المنضمّ».**

           كان هذا الفرع ينادي `loadVideoById` دائماً — و`loadVideoById`
           **يشغّل الفيديو فوراً** بحكم تعريفها في واجهة YouTube، مهما
           كانت `isPlaying`. ثمّ لا يُطفئه شيء: الشرط بعده
           `if (s.isPlaying) playVideo()` يعالج التشغيل ولا يعالج
           التوقّف إطلاقاً.

           ومتى يقع هذا الفرع عند المنضمّ؟ كلّما كان `prev` فارغاً —
           أي عند أوّل حالة تصله. وهو ما يحدث بالضبط حين يصل أمر
           الإيقاف قبل أن يجهز مشغّله (فيُهمَل الأمر في السطر أعلاه)،
           ثمّ يجهز فيطبّق `onReady` آخر حالة معروفة: إيقاف. فتُحمّل
           و**تُشغَّل**. النتيجة: الأستاذ موقف والتلميذ يشاهد.

           `cueVideoById` تُحمّل بلا تشغيل — وهي الصحيحة حين تكون
           الحالة موقوفة. ونؤكّد التوقّف بعد التحميل لأنّ المشغّل قد
           يكون بدأ قبل أن تصل التهيئة. */
        if (s.isPlaying) {
          p.loadVideoById({ videoId: s.videoId, startSeconds: s.currentTime });
          setTimeout(() => {
            if (stateRef.current?.isPlaying) p.playVideo?.();
          }, 1200);
        } else {
          p.cueVideoById?.({ videoId: s.videoId, startSeconds: s.currentTime });
          setTimeout(() => { try { p.pauseVideo?.(); } catch { /* ignore */ } }, 400);
        }
      } else {
        const local = p.getCurrentTime?.() ?? 0;
        /* 🐛 كان يُقارَن بوقت المالك **لحظة الكتابة**، فيبقى التلميذ
           متأخّراً بقدر زمن الشبكة دائماً — ويقفز كلّما لامس الفرقُ
           الحدَّ فيتقطّع العرض بلا سبب مفهوم.
           `updatedAt` موجودة في الحالة أصلاً ولم تكن تُستعمل: الفارق
           الزمني منذ الكتابة يُضاف إلى الهدف حين يكون الفيديو يعمل. */
        const drift = s.isPlaying ? (Date.now() - (s.updatedAt ?? Date.now())) / 1000 : 0;
        const target = s.currentTime + Math.min(drift, 10);
        if (Math.abs(local - target) > 2.5) p.seekTo(target, true);
        if (s.isPlaying) p.playVideo?.(); else p.pauseVideo?.();
      }
      // تطبيق الكتم: مكتوم إذا كتم المالك للكل، أو إذا لم يفعّل التلميذ الصوت بعد
      applyMute(s.muted ?? false);
      /* المهلة تغطّي أطول مسار أعلاه (1200ms + هامش)، وإلّا رُفع
         الحارس قبل أن ينتهي التطبيق فحُسبت أحداث المشغّل الناتجة عن
         الأمر البعيد كأنّها فعلُ مستخدم — فيُعيد المالك بثّها. */
      setTimeout(() => { applyingRemote.current = false; }, 1600);
    } else if (s.sourceType === "direct") {
      const v = mp4Ref.current;
      if (!v) return;
      trySound(s);
      if (!prev || prev.videoUrl !== s.videoUrl) v.src = s.videoUrl ?? "";
      // المالك مصدر الحقيقة — لا يُعيد تطبيق حالته على نفسه (يمنع التقطيع)
      if (isOwner) { v.muted = s.muted ?? false; return; }
      // التلاميذ: مكتوم إذا كتم المالك أو لم يفعّل التلميذ الصوت
      v.muted = (s.muted ?? false) || !studentUnmuted.current;
      const local = v.currentTime ?? 0;
      if (Math.abs(local - s.currentTime) > 3) v.currentTime = s.currentTime;
      if (s.isPlaying && v.paused) v.play().catch(() => {
        /* رُفض الصوت بلا لمسة: يعمل مكتوماً ويظهر الزرّ */
        refused.current = true; setSound(false); v.muted = true; v.play().catch(() => {});
      });
      else if (!s.isPlaying && !v.paused) v.pause();
    }
  }

  /** الصوت من أوّل لحظة حيث يُسمح به. وإن أوقف المتصفّح الفيديو بسببه
      نعود إلى التشغيل المكتوم مع الزرّ، فلا يبقى التلميذ أمام صورة ساكنة. */
  function trySound(s: VideoState) {
    if (isOwner || !s.isPlaying || s.muted || studentUnmuted.current || refused.current || !soundAllowed()) return;
    setSound(true);
    if (s.sourceType !== "youtube") return;
    if (guard.current) clearTimeout(guard.current);
    guard.current = setTimeout(() => {
      const p = ytPlayerRef.current;
      const st = p?.getPlayerState?.();
      if (!stateRef.current?.isPlaying || st === 1 || st === 3) return;
      refused.current = true;
      setSound(false);
      try { p?.mute?.(); p?.playVideo?.(); } catch { /* ignore */ }
    }, 4500);
  }

  /** زرّ الصوت عند التلميذ: لجهازه وحده */
  function toggleSound() {
    const on = !studentUnmuted.current;
    if (guard.current) clearTimeout(guard.current);
    setSound(on);
    const s = stateRef.current;
    if (s?.sourceType === "youtube") {
      const p = ytPlayerRef.current;
      try {
        if (on && !s.muted) { p?.unMute?.(); if ((p?.getVolume?.() ?? 100) < 5) p?.setVolume?.(100); } else p?.mute?.();
        if (s.isPlaying) p?.playVideo?.();
      } catch { /* ignore */ }
    } else if (s?.sourceType === "direct" && mp4Ref.current) {
      mp4Ref.current.muted = !on || (s.muted ?? false);
      if (s.isPlaying) mp4Ref.current.play().catch(() => {});
    }
  }

  // تطبيق حالة الكتم على مشغّل YouTube حسب الدور وحالة التلميذ
  function applyMute(ownerMuted: boolean) {
    const p = ytPlayerRef.current;
    if (!p) return;
    try {
      if (isOwner) {
        if (ownerMuted) p.mute?.(); else p.unMute?.();
      } else {
        // التلميذ: مكتوم إذا كتم المالك للكل، أو إذا لم يفعّل الصوت بعد
        if (ownerMuted || !studentUnmuted.current) p.mute?.();
        else p.unMute?.();
      }
    } catch { /* ignore */ }
  }

  /* ── تهيئة YouTube Player مرّة واحدة فقط ── */
  useEffect(() => {
    let destroyed = false;

    function initPlayer() {
      if (destroyed || !stableWrapRef.current || ytPlayerRef.current) return;

      // أنشئ div داخلي خارج سيطرة React
      const host = document.createElement("div");
      host.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
      stableWrapRef.current.appendChild(host);

      ytPlayerRef.current = new window.YT.Player(host, {
        height: "100%",
        width: "100%",
        playerVars: {
          /* أزرار YouTube مخفيّة للجميع: المالك يتحكّم من واجهة المنصّة
             (PlayerChrome) التي تنادي الدوال نفسها، فلا يتغيّر التزامن. */
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (destroyed) return;
            ytReady.current = true;
            if (isOwner) setYtAdapter(youtubeAdapter(ytPlayerRef.current));
            const s = stateRef.current;
            // التلاميذ: نبدأ مكتومين ليسمح iOS بالتشغيل التلقائي، ثم زر لفك الكتم
            if (!isOwner) {
              try { ytPlayerRef.current?.mute?.(); } catch { /* ignore */ } 
            }
            if (!s?.videoId) return;
            /* 🐛 كان هذا يُكرّر منطق التحميل بيده — ويُكرّر معه الخطأ
               نفسه: `loadVideoById` تُشغّل دائماً، والشرط بعدها يعالج
               التشغيل لا التوقّف. فمن جهز مشغّله بعد وصول أمر الإيقاف
               كان يبدأ المشاهدة بينما الأستاذ موقف.

               الآن يمرّ من `syncToPlayer` كأيّ حالة قادمة: مسار واحد
               للتطبيق، فلا يفترق نسخةٌ عن أخرى مع الوقت. و`prev = null`
               صادقة هنا: هذا أوّل تطبيق فعليّ على هذا المشغّل. */
            syncToPlayer(s, null);
          },
          onStateChange: (e: any) => {
            if (!isOwner || applyingRemote.current || destroyed) return;
            const YT = window.YT;
            if (e.data === YT.PlayerState.PLAYING) pushYTState(true);
            else if (e.data === YT.PlayerState.PAUSED) pushYTState(false);
            else if (e.data === YT.PlayerState.ENDED) endedRef.current?.();
          },
        },
      });
    }

    function loadYTApi() {
      if (window.YT?.Player) {
        initPlayer();
        return;
      }
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        initPlayer();
      };
      if (!document.getElementById("yt-api-script")) {
        const tag = document.createElement("script");
        tag.id = "yt-api-script";
        tag.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(tag);
      }
    }

    loadYTApi();

    return () => {
      destroyed = true;
      if (guard.current) clearTimeout(guard.current);
      ytReady.current = false;
      setYtAdapter(null);
      try { ytPlayerRef.current?.destroy?.(); } catch { /* ignore */ }
      ytPlayerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  function pushYTState(isPlaying: boolean) {
    const s = stateRef.current;
    const vid = ytPlayerRef.current?.getVideoData?.()?.video_id ?? s?.videoId;
    if (!vid) return;
    const title = (ytPlayerRef.current?.getVideoData?.()?.title || s?.title || "").slice(0, 160);
    set(ref(rtdb, statePath), {
      ...(title ? { title } : {}),
      sourceType: "youtube", videoId: vid, isPlaying,
      currentTime: ytPlayerRef.current?.getCurrentTime?.() ?? 0,
      muted: s?.muted ?? false,
      updatedAt: Date.now(),
    });
  }

  function pushMP4State(isPlaying: boolean) {
    const v = mp4Ref.current;
    const s = stateRef.current;
    if (!s?.videoUrl) return;
    set(ref(rtdb, statePath), {
      ...(s.title ? { title: s.title } : {}),
      sourceType: "direct", videoUrl: s.videoUrl,
      isPlaying, currentTime: v?.currentTime ?? 0,
      muted: s.muted ?? false,
      updatedAt: Date.now(),
    });
  }

  // المالك يكتم/يفعّل الصوت للجميع
  function toggleMuteForAll() {
    const s = stateRef.current;
    if (!s) return;
    /* 🐛 كانت `set({ ...s, muted })` — أي إعادة كتابة `currentTime`
       المحفوظة من آخر دفعة. فكتمُ الصوت كان **يُرجع الصفّ كلّه إلى
       الوراء** إلى تلك اللحظة. الكتم لا علاقة له بموضع التشغيل،
       فيُحدَّث وحده. */
    update(ref(rtdb, statePath), { muted: !s.muted, updatedAt: Date.now() });
  }

  /* دفع دوري لتصحيح انحراف الوقت */
  useEffect(() => {
    if (!isOwner) return;
    const t = setInterval(() => {
      const s = stateRef.current;
      if (s?.sourceType === "youtube" && ytReady.current) {
        if (ytPlayerRef.current?.getPlayerState?.() === window.YT?.PlayerState?.PLAYING)
          pushYTState(true);
      } else if (s?.sourceType === "direct" && mp4Ref.current && !mp4Ref.current.paused) {
        pushMP4State(true);
      }
    }, 5000);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  function loadNewVideo(picked: string, title?: string) {
    const next = videoStateFor(picked, title);
    if (!next) { if (picked.trim()) toast.error("رابط YouTube غير صالح"); return; }
    rememberVideo(picked.trim(), detectSource(picked), next.videoId);
    void set(ref(rtdb, statePath), next);
  }

  const src = state?.sourceType;
  /* الفيديو يعمل والتلميذ لا يسمعه: الزرّ كبير ووسط الصورة */
  const asksSound = !isOwner && !!state?.isPlaying && !state.muted && !heard && src !== "gdrive";
  const hasVideo = !!state;
  const picking = isOwner && (!hasVideo || editingUrl);
  const pickingRef = useRef(onPicking);
  pickingRef.current = onPicking;
  useEffect(() => { pickingRef.current?.(picking); }, [picking]);
  const showYT = src === "youtube" || !hasVideo;
  const showGD = src === "gdrive" && !!state?.videoUrl;
  const showMP4 = src === "direct" && !!state?.videoUrl;

  return (
    <div className="flex h-full flex-col">
      {isOwner && hasVideo && !editingUrl && (
        <div className="bz-video-edit flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
          <button
            type="button"
            onClick={() => setEditingUrl(true)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-border px-3 py-2 text-start text-sm font-semibold text-text-muted hover:bg-primary/10 hover:text-primary"
          >
            <span className="truncate">تغيير الفيديو</span>
          </button>
          <button
            onClick={toggleMuteForAll}
            title={state?.muted ? "تفعيل الصوت للجميع" : "كتم الصوت للجميع"}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-semibold transition ${
              state?.muted ? "border-danger/40 bg-danger/10 text-danger" : "border-border text-text-muted hover:bg-primary/10 hover:text-primary"
            }`}
          >
            <FontAwesomeIcon icon={state?.muted ? faVolumeXmark : faVolumeHigh} className="h-4 w-4" />
            <span>{state?.muted ? "مكتوم" : "كتم للجميع"}</span>
          </button>
        </div>
      )}
      <div ref={stageRef} className="bzp-root relative flex-1 overflow-hidden bg-black">
        {hasVideo && (
          <span className="absolute left-2 top-2 z-20 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
            {src === "youtube" ? "▶ YouTube" : src === "gdrive" ? "🔗 Google Drive" : "🎬 مباشر"}
          </span>
        )}

        {/* حاوية YouTube المستقرة — React لا يُعدَّل داخلها */}
        <div
          ref={stableWrapRef}
          className="absolute inset-0 h-full w-full"
          style={{
            display: showYT ? "block" : "none",
            /* قبل أيّ فيديو يبقى المشغّل مُهيّأً لكن مخفيّاً: كان زرّه الأحمر
               يظهر فوق عبارة «الصق رابط…» في غرفة جديدة.
               🐛 لا `"visible"` صريحة أبداً: اللوحة المخفيّة (حين ينتقل
               الأستاذ إلى الملفّات مثلاً) تُخفى بـ`visibility: hidden`،
               والابن الذي يقول `visible` يظهر رغم أبيه — فكان الفيديو يطلّ
               من تحت الملفّات. `undefined` = يرث ظهور اللوحة. */
            visibility: hasVideo ? undefined : "hidden",
            /* ════════════════════════════════════════════════
               🐛 **أيّ منضمّ على iPhone كان يوقف الفيديو للجميع.**

               كان فوق الإطار حاجبٌ شفّاف بـ`z-10` — وهو يكفي على
               الحاسوب ولا يكفي على iOS: اللمس على محتوى `iframe`
               يصل إليه بمعزل عن ترتيب الطبقات في كثير من الحالات،
               ومشغّل YouTube يفهم اللمسة على الصورة أمرَ إيقاف حتى
               مع `controls: 0` — «اضغط على الصورة لتوقف» إيماءة
               أصيلة فيه لا تُلغيها إخفاءُ الأزرار.

               فيضغط التلميذ ظنّاً أنّه يكبّر اللوحة فيتوقّف عرضه. وهو
               توقّفٌ **داخل الإطار** لا يمرّ بـRTDB: لا الأستاذ يعلم،
               ولا بقيّة الصفّ يتأثّرون — يبقى وحده أمام صورة ساكنة
               يحسب الاتصال انقطع.

               `pointer-events: none` على الحاوية نفسها يقطع الطريق من
               أصله: لا لمسة تصل الإطار إطلاقاً. وهو يوافق نموذج
               الصلاحيات لا يناقضه — التشغيل يُدار من RTDB، والمالك
               وحده يكتب فيها. والمالك يبقى بلا قيد.
               ════════════════════════════════════════════════ */
            pointerEvents: isOwner ? "auto" : "none",
          }}
        />

        {showGD && (
          <iframe
            src={state?.videoUrl}
            className="absolute inset-0 h-full w-full border-0"
            allow="autoplay"
            title="فيديو من Google Drive"
          />
        )}

        {showMP4 && (
          <video
            ref={mp4Ref}
            src={state?.videoUrl}
            className="absolute inset-0 h-full w-full"
            controls={false}
            playsInline
            preload="metadata"
            onLoadedMetadata={() => isOwner && setMp4Adapter(html5Adapter(mp4Ref.current))}
            onWaiting={() => setBuffering(true)}
            onPlaying={() => setBuffering(false)}
            onCanPlay={() => setBuffering(false)}
            onPlay={() => isOwner && !applyingRemote.current && pushMP4State(true)}
            onPause={() => isOwner && !applyingRemote.current && pushMP4State(false)}
            onEnded={() => isOwner && endedRef.current?.()}
            onSeeked={() => isOwner && !applyingRemote.current && pushMP4State(!mp4Ref.current?.paused)}
          />
        )}
        {showMP4 && buffering && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
            <div className="flex flex-col items-center gap-2">
              <FontAwesomeIcon icon={faSpinner} className="h-8 w-8 animate-spin text-white" />
              <span className="text-xs text-white/70">جارٍ التحميل...</span>
            </div>
          </div>
        )}

        {/* واجهة المالك: أزرار المنصّة. القفز يُبثّ للصفّ فوراً — حتى والفيديو
            متوقّف، حيث لا يُطلق YouTube أيّ حدث (كان التلاميذ يبقون في موضعهم). */}
        {isOwner && hasVideo && (src === "youtube" || src === "direct") && (
          <PlayerChrome
            adapter={src === "youtube" ? ytAdapter : mp4Adapter}
            containerRef={stageRef}
            allowSpeed={false}
            onSeekCommit={() => {
              if (src === "youtube") {
                setTimeout(() => pushYTState(ytPlayerRef.current?.getPlayerState?.() === window.YT?.PlayerState?.PLAYING), 300);
              }
            }}
          />
        )}

        {/* علامة المنصّة للتلاميذ — لا تمسّ التحكّم */}
        {/* متوقّف: YouTube يعرض عنوانه وأزراره مكانها، فلا نكتب فوقها */}
        {!isOwner && hasVideo && (state?.isPlaying || src !== "youtube") && (
          <span className="pointer-events-none absolute right-2 top-2 z-20 flex items-center gap-1.5 rounded-full bg-black/45 py-1 pe-2.5 ps-1 backdrop-blur-sm" dir="rtl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEFAULT_LOGO} alt="" width={18} height={18} className="h-[18px] w-[18px] rounded-full" />
            <span className="text-[10px] font-extrabold text-white/90">BacZone</span>
          </span>
        )}

        {isOwner && (!hasVideo || editingUrl) && (
          <VideoPicker
            onPick={(u, title) => { loadNewVideo(u, title); setEditingUrl(false); }}
            onCancel={hasVideo ? () => setEditingUrl(false) : undefined}
          />
        )}
        {!hasVideo && !isOwner && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center p-4 text-center text-sm text-white/70">
            في انتظار المعلّم لمشاركة فيديو...
          </div>
        )}

        {/* حاجب تفاعل التلاميذ، وفوقه زرّ الصوت */}
        {/* مشغّل Drive لا يُدار من عندنا: بلا حاجب، يضغط التلميذ ▶ بنفسه */}
        {!isOwner && src !== "gdrive" && <div className="absolute inset-0 z-10" style={{ touchAction: "none" }} onClick={() => { if (asksSound) toggleSound(); }} onContextMenu={(e) => e.preventDefault()} />}
        {!isOwner && hasVideo && src !== "gdrive" && (state?.muted ? (
          <span className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white" dir="rtl">
            <FontAwesomeIcon icon={faVolumeXmark} className="h-3.5 w-3.5" />الصوت مغلق للجميع
          </span>
        ) : asksSound ? (
          <button type="button" onClick={toggleSound} dir="rtl" className="absolute inset-x-0 bottom-4 z-20 mx-auto flex min-h-11 w-max items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-gray-900 shadow-xl">
            <FontAwesomeIcon icon={faVolumeHigh} className="h-4 w-4" />تشغيل صوت الفيديو
          </button>
        ) : !state?.isPlaying && src === "youtube" ? null : (
          <button type="button" onClick={toggleSound} aria-label={heard ? "كتم صوت الفيديو عندي" : "تشغيل صوت الفيديو"} title={heard ? "كتم الصوت عندي" : "تشغيل الصوت"} className="absolute bottom-3 left-3 z-20 grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white">
            <FontAwesomeIcon icon={heard ? faVolumeHigh : faVolumeXmark} className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  );
}
