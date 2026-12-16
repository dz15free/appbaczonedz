"use client";

/* ════════════════════════════════════════════════════════════
   مشاركة الشاشة — حالة مشتركة صغيرة (مثل speaking-store)

   شريط الصوت يملك الاتصال، والمسرح يعرض الشاشة. بدل تمرير المدير عبر
   الصفحة كلّها، يكتب الشريط هنا: من يشارك الآن ومجراه، وما يستطيعه هذا
   الجهاز (زرّ المشاركة، الإيقاف، تبديل الطبقة). والمسرح يقرأ.
════════════════════════════════════════════════════════════ */

import { useSyncExternalStore } from "react";

export type ScreenState = {
  /** الشاشة المعروضة الآن — شاشتي أنا إن كنت أشارك، وإلّا آخر من بدأ */
  active: { uid: string; name: string; stream: MediaStream; mine: boolean } | null;
  /** هل يستطيع هذا الجهاز بدء مشاركة (حاسوب + إذن) */
  canShare: boolean;
  sharing: boolean;
  busy: boolean;
  start?: () => void;
  stop?: () => void;
  setLayer?: (uid: string, rid: "f" | "h") => void;
  /** إيقاف/استئناف شاشتي مؤقّتاً، وتبديل النافذة بلا قطع */
  paused: boolean;
  setPaused?: (p: boolean) => void;
  switchWindow?: () => void;
  /** الميكروفون — يتحكّم فيه المشارِك من لوحته دون الرجوع إلى الشريط */
  micOn: boolean;
  micBusy: boolean;
  toggleMic?: () => void;
  /** من في الصوت ومن يتكلّم — لإطار الأستاذ على الشاشة */
  people: { uid: string; name: string; micOn: boolean; screenPaused: boolean }[];
  speaking: Record<string, boolean>;
  ownerId?: string;
  /** مكان الشاشة: «main» سطح المسرح · «side» بجانب الأداة · null نافذة عائمة */
  dock?: "main" | "side" | null;
  /** يملك تغيير مكانها: المشارِك وصاحب الغرفة */
  canDock?: boolean;
  setDock?: (dock: "main" | "side" | null) => void;
  /** يبدأ المشاركة ويضعها في المكان المطلوب مباشرة */
  startWith?: (dock: "main" | "side") => void;
  /** دعوة «شارك شاشتك» عند فتح غرفة بدأت بمشاركة الشاشة */
  invite?: boolean;
  stats?: (uid: string) => Promise<{ lost: number; received: number; fps: number } | null>;
};

const EMPTY: ScreenState = {
  active: null, canShare: false, sharing: false, busy: false,
  paused: false, micOn: false, micBusy: false, people: [], speaking: {},
};
let state: ScreenState = EMPTY;
const listeners = new Set<() => void>();

export function publishScreen(next: Partial<ScreenState> | null) {
  state = next === null ? EMPTY : { ...state, ...next };
  listeners.forEach((l) => l());
}

/** يعرض دعوة المشاركة مرّة واحدة (تُطوى عند المشاركة أو الإغلاق) */
export function requestShareInvite() { publishScreen({ invite: true }); }
export function dismissShareInvite() { publishScreen({ invite: false }); }

export function useScreen(): ScreenState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => state,
    () => EMPTY,
  );
}

/** متصفّح يستطيع مشاركة الشاشة؟ (الحاسوب: Chrome / Edge / Firefox / Safari) */
export function screenShareSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  if (!navigator.mediaDevices?.getDisplayMedia) return false;
  /* الهواتف واللوحات: بعض المتصفّحات تعرّف الدالّة ثمّ ترفض دائماً */
  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches
    && !window.matchMedia?.("(any-pointer: fine)").matches;
  return !coarse;
}
