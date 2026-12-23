"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ExamGuardOpts } from "@/features/rooms/exam-sim/exam-session";

/* ════════════════════════════════════════════════════════════
   حارس قاعة الامتحان — منقول من `simGuard` في المحاكي

   **حراسة هادئة** (بطلب صاحب المنصّة: تمنع الغشّ ولا تزعج أحداً):

     • يُقاس الغياب بمدّته لا بحدوثه: أقلّ من 5 ثوانٍ لا يُسجَّل
       (إشعار نزل، مكالمة رُفضت، لمسة خاطئة).
     • ما طال يُسجَّل بثوانيه، ويقرؤه الأستاذ مع سبب التلميذ إن كتبه.
     • لا صفّارة ولا اهتزاز ولا شاشة حمراء: شريط صغير عند الرجوع.
     • الخروج من ملء الشاشة وحده ليس مغادرة — وعلى iPhone لا وجود له.
     • النقر داخل إطار الموضوع ليس مغادرة.
     • حجب Ctrl+C/P/U/S وقائمة السياق
     • مهلة سماح صريحة عند فتح الموضوع في تبويب جديد
     • تنبيه الدقائق الخمس الأخيرة + التكّة + جرس البداية والنهاية

   ما أُضيف: العدّاد يُرفَع مع ورقة التلميذ فيراه الأستاذ. لا حكم ولا
   منطق اتّهام جديد — رقم كما سجّله المحرّك، والقرار للأستاذ.

   وأُزيل شيء واحد عمداً: `window.onbeforeunload` من المحاكي. داخل
   الغرفة تُدار المغادرة بحالة الغرفة نفسها، وتثبيت مستمع عامّ يكسر
   تنقّل بقيّة المنصّة.
════════════════════════════════════════════════════════════ */

/** غياب أقصر من هذا لا يُحسب: إشعار أو لمسة، لا بحث عن حلّ */
export const AWAY_MIN_MS = 5000;

/* ── الصوت: نغمات مولَّدة، بلا أي ملفّ أو مكتبة ── */
let audioCtx: AudioContext | null = null;

function ctx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    return audioCtx;
  } catch { return null; }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  const c = ctx();
  if (!c) return;
  try {
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch { /* الصوت مساعد لا شرط */ }
}

function strike(delay: number, base: number) {
  tone(base, 1.1, "sine", 0.22, delay);
  tone(base * 2, 0.9, "sine", 0.10, delay);
}
export function bellStart() { strike(0, 660); strike(0.42, 660); }
export function bellEnd() { strike(0, 520); strike(0.40, 520); strike(0.80, 520); }
function tick(hi: boolean) { tone(hi ? 1500 : 1150, 0.05, "square", 0.055); }
function warn5() { tone(990, 0.20, "triangle", 0.18, 0); tone(1320, 0.28, "triangle", 0.18, 0.22); }

/** تفعيل الصوت يجب أن يقع داخل نقرة المستخدم — تقيّده كل المتصفّحات */
export function primeAudio() { ctx(); }

/* ════════════════════════════════════════════════════════════
   ملء الشاشة — لماذا لم يعد هنا شيء

   🐛 هذا الملف كان يحمل **نسخة ثانية** من منطق ملء الشاشة، منسوخةً
   عن `src/lib/fullscreen.ts` وناقصةً عنها في ثلاثة مواضع حاسمة:

   ١) لا `emit()`: البديل بالتنسيق لا يُطلق `fullscreenchange`، وهذه
      النسخة لا تُخطر أحداً. فزرّ ملء الشاشة في قاعة الامتحان كان
      يستمع لحدث لا يأتي، وتبقى أيقونته على «ادخل» بعد الدخول.
   ٢) لا حارس على السمة `class`: فأيّ إعادة رسم من React تمحو
      `bz-fullscreen` وتُسقط ملء الشاشة بلا صوت.
   ٣) لا `document.fullscreenEnabled` في الشرط: فتُحسب واجهة موجودة
      لكن معطّلة (داخل iframe مثلاً) صالحةً للاستعمال.

   ولأنّ هذه النسخة هي التي تستعملها المحاكاة، كانت هي **سبب اختلاف
   السلوك بين iPhone وAndroid**: على Android ينجح الـAPI الحقيقي
   فلا تظهر أيٌّ من العلل الثلاث، وعلى iPhone يقع الحمل كلّه على
   البديل — أي على النسخة المعطوبة وحدها.

   فحُذفت النسخة، وصارت الوحدة الواحدة مصدر الحقيقة. والتصدير هنا
   إعادة تصدير لا أكثر، حتى لا تتغيّر نداءات هذا الملف.
════════════════════════════════════════════════════════════ */
export {
  isFullscreen,
  isPseudoFullscreen,
  enterFullscreen,
  exitFullscreen,
  toggleFullscreen,
  onFullscreenChange,
  nativeFullscreenSupported,
} from "@/lib/fullscreen";

import {
  enterFullscreen as fsEnter,
  exitFullscreen as fsExit,
  isFullscreen as fsIs,
} from "@/lib/fullscreen";

/* ── الحارس ── */

export interface GuardState {
  violations: number;
  lastReason: string;
  alarmOpen: boolean;
}

export function useExamGuard({
  active, opts, secondsLeft, stageRef,
}: {
  /** يعمل أثناء الامتحان الجاري فقط — وينظّف نفسه عند الخروج */
  active: boolean;
  opts: ExamGuardOpts;
  secondsLeft: number;
  /** العنصر الذي يُملأ به الشاشة */
  stageRef?: React.RefObject<HTMLElement | null>;
}) {
  const [violations, setViolations] = useState(0);
  const [lastReason, setLastReason] = useState("");
  const [alarmOpen, setAlarmOpen] = useState(false);

  const [awaySeconds, setAwaySeconds] = useState(0);
  const awayAt = useRef(0);
  const graceUntil = useRef(0);
  const warned5 = useRef(false);
  const armed = useRef(false);

  armed.current = active;

  const left = useCallback(() => {
    if (!armed.current || !opts.ac || awayAt.current) return;
    if (Date.now() < graceUntil.current) return;
    awayAt.current = Date.now();
  }, [opts.ac]);

  const back = useCallback(() => {
    const from = awayAt.current;
    awayAt.current = 0;
    if (!from || !armed.current) return;
    const ms = Date.now() - from;
    if (ms < AWAY_MIN_MS) return;
    const sec = Math.round(ms / 1000);
    setViolations((v) => v + 1);
    setAwaySeconds((v) => v + sec);
    setLastReason(awayText(sec));
    setAlarmOpen(true);
  }, []);

  /** فتح الموضوع في تبويب أو منتقي الملفّات ليس مغادرة — مهلة سماح صريحة */
  const grace = useCallback((ms = 2500) => { graceUntil.current = Date.now() + ms; awayAt.current = 0; }, []);

  /* ── المستمعات ── */
  useEffect(() => {
    if (!active) return;

    const onVis = () => { if (document.hidden) left(); else back(); };

    const onBlur = () => {
      // فقدان التركيز بسبب النقر داخل إطار الموضوع ليس مغادرة
      window.setTimeout(() => {
        const ae = document.activeElement;
        if ((ae && ae.tagName === "IFRAME") || document.hasFocus()) return;
        left();
      }, 220);
    };
    const onFocus = () => { if (!document.hidden) back(); };

    const onKey = (e: KeyboardEvent) => {
      const k = (e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["c", "p", "u", "s"].includes(k)) e.preventDefault();
    };

    const onMenu = (e: Event) => e.preventDefault();

    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    /* الرجوع بنقرة داخل الإطار لا يُطلق focus على النافذة */
    document.addEventListener("pointerdown", onFocus);
    document.addEventListener("keydown", onKey);
    document.addEventListener("contextmenu", onMenu);

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("pointerdown", onFocus);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("contextmenu", onMenu);
    };
  }, [active, left, back]);

  /* ── تنبيه الدقائق الخمس + التكّة ── */
  useEffect(() => {
    if (!active || !opts.sfx) return;
    if (secondsLeft === 300 && !warned5.current) {
      warned5.current = true;
      warn5();
    }
    if (secondsLeft <= 300 && secondsLeft > 0) tick(secondsLeft % 2 === 0);
  }, [active, opts.sfx, secondsLeft]);

  /* ── ملء الشاشة عند البدء، والخروج منه عند الانتهاء ──

     🐛 «تعمل على Android ولا تفتح تلقائياً على iPhone».

     على Android يوجد `requestFullscreen` فيُستدعى وينجح أو يُرفض
     ثمّ يسقط إلى البديل — وفي الحالتين تُملأ الشاشة.

     على iPhone لا يوجد `requestFullscreen` ولا `webkitRequestFullscreen`
     على عنصر عادي، فالبديل هو **الطريق الوحيد**. وكان البديل يُطبَّق
     على `stageRef.current` مباشرةً بشرط `if (el)`. فإن لم يكن المرجع
     جاهزاً في تلك اللحظة، لم يحدث شيء — بلا خطأ ولا أثر ولا إعادة
     محاولة. ضغطة تذهب في الهواء.

     والآن: نحاول، فإن لم نصل إلى ملء الشاشة أعدنا المحاولة في
     الإطار التالي بعد أن يستقرّ المرجع. محاولتان تكفيان — والثالثة
     تعني عطباً حقيقياً لا يُداوى بالتكرار. */
  useEffect(() => {
    if (!active || !opts.fs) return;
    let cancelled = false;
    let raf = 0;

    const attempt = async (retriesLeft: number) => {
      if (cancelled) return;
      const el = stageRef?.current ?? null;
      if (el) await fsEnter(el);
      if (cancelled || fsIs() || retriesLeft <= 0) return;
      raf = requestAnimationFrame(() => void attempt(retriesLeft - 1));
    };

    void attempt(1);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      void fsExit();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, opts.fs]);

  useEffect(() => {
    if (!active) { warned5.current = false; awayAt.current = 0; setAlarmOpen(false); }
  }, [active]);

  const resume = useCallback(() => {
    setAlarmOpen(false);
    if (opts.fs && !fsIs()) void fsEnter(stageRef?.current ?? null);
  }, [opts.fs, stageRef]);

  return { violations, awaySeconds, lastReason, alarmOpen, resume, grace };
}

/** «42 ثانية»، «3 دقائق» — للشريط وللأستاذ */
export function awayText(sec: number): string {
  if (sec < 60) return sec <= 10 ? `${sec} ثوانٍ` : `${sec} ثانية`;
  const m = Math.round(sec / 60);
  return m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m <= 10 ? `${m} دقائق` : `${m} دقيقة`;
}

/** كلمة اليوم: تُكتب بخطّ اليد أعلى الورقة، فتُثبت الصورة أنّها حُلّت الآن.
    مشتقّة من لحظة البداية، فهي نفسها عند الجميع بلا حقل جديد. */
const WORDS = ["زيتونة", "منارة", "ياسمين", "قنطرة", "نخلة", "مرجان", "سنبلة", "غزالة", "قصبة", "لؤلؤة", "ريحان", "صنوبر", "نورس", "فانوس", "مرساة", "عرعار", "بوصلة", "قافلة", "رمّانة", "شراع"];
export function wordOfDay(startedAt: number): string {
  return WORDS[Math.floor(startedAt / 1000) % WORDS.length];
}

/** نصّ تقرير الحضور في قاعة الامتحان */
export function integrityReport(violations: number, acEnabled: boolean): { tone: "ok" | "bad"; text: string } {
  if (!acEnabled) return { tone: "ok", text: "تسجيل المغادرة كان معطّلاً في هذه المحاكاة." };
  if (violations === 0) {
    return { tone: "ok", text: "بقيت مع ورقتك من البداية إلى النهاية. هذا ما يُطلب منك يوم البكالوريا." };
  }
  return {
    tone: "bad",
    text: `غادرت صفحة الامتحان ${violations === 1 ? "مرّة واحدة" : violations === 2 ? "مرّتين" : `${violations} مرّات`}. يوم البكالوريا تبقى في مكانك حتى تسلّم ورقتك.`,
  };
}
