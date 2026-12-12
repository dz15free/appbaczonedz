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
  stats?: (uid: string) => Promise<{ lost: number; received: number; fps: number } | null>;
};

const EMPTY: ScreenState = { active: null, canShare: false, sharing: false, busy: false };
let state: ScreenState = EMPTY;
const listeners = new Set<() => void>();

export function publishScreen(next: Partial<ScreenState> | null) {
  state = next === null ? EMPTY : { ...state, ...next };
  listeners.forEach((l) => l());
}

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
