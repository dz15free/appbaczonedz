"use client";

/* ميكروفون الأستاذ يفتحه ويغلقه محرّك الصوت. المسجّل يقرأ منه مجراه الحاليّ
   ولا يفتح ميكروفوناً ثانياً: مغلق في الحصّة يعني صامتاً في التسجيل. */
let from: (() => MediaStream | null) | null = null;
export function setMicSource(f: (() => MediaStream | null) | null) { from = f; }
export const micStream = () => from?.() ?? null;
