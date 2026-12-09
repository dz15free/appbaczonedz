"use client";

/* ════════════════════════════════════════════════════════════
   من يتكلّم الآن — حالة مشتركة صغيرة

   شريط الصوت يقيس مستوى كل ميكروفون مفتوح (`monitorLevel`) ويعرف
   من يتكلّم، لكنّ تلك الحالة كانت حبيسته. وجوه المسرح تحتاجها لتضيء
   وجه المتكلّم كما في غرف المشاهدة الجماعية. لا اتصال ولا قياس ثانٍ:
   الشريط يكتب هنا ما قاسه أصلاً، والوجوه تقرأ.
════════════════════════════════════════════════════════════ */

import { useSyncExternalStore } from "react";

type Speaking = Record<string, boolean>;
let state: Speaking = {};
const listeners = new Set<() => void>();

export function publishSpeaking(next: Speaking) {
  state = next;
  listeners.forEach((l) => l());
}

export function useSpeaking(): Speaking {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => state,
    () => state,
  );
}
