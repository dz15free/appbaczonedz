"use client";

import { useEffect, useState } from "react";
import { ref, onValue, onDisconnect, set, update, serverTimestamp, remove } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

export interface PresenceMember {
  uid: string;
  name: string;
  joinedAt: number;
  lastActive?: number;
  /* إشارات Teacher Radar — تُكتب مع النبض نفسه، بلا أي طلب إضافي */
  visible?: boolean;   // هل تبويب التلميذ مفتوح أمامه؟
  /** متى قال «ما فهمتش هنا». غيابه = يتابع */
  stuck?: number;
  idle?: boolean;      // لم يلمس شيئاً منذ فترة طويلة
}

/* «ما فهمتش هنا»: تبقى في بطاقة الحضور، فيعرف الأستاذ من توقّف باسمه.
   النبض يعيد كتابة البطاقة كلّها كلّ 20 ثانية، فنحفظها هنا لتُكتب معه. */
const stuckAt = new Map<string, number>();
export function setStuck(roomId: string, uid: string, on: boolean): Promise<void> {
  if (on) stuckAt.set(roomId, Date.now()); else stuckAt.delete(roomId);
  return update(ref(rtdb, `presence/${roomId}/${uid}`), { stuck: stuckAt.get(roomId) ?? null });
}

const IDLE_MS = 5 * 60 * 1000; // 5 دقائق بلا أي تفاعل

// حضور لحظي عبر RTDB (نفس فكرة الكود القديم: onDisconnect + نبض)
export function usePresence(roomId: string, uid?: string, name?: string) {
  const [members, setMembers] = useState<PresenceMember[]>([]);

  useEffect(() => {
    if (!roomId || !uid) return;
    const myRef = ref(rtdb, `presence/${roomId}/${uid}`);

    const joined = Date.now();
    let lastTouch = Date.now();
    const touched = () => { lastTouch = Date.now(); };

    // نكتب حالة الانتباه داخل نفس النبض الموجود — صفر طلبات إضافية
    const write = () => {
      set(myRef, {
        name: name ?? "تلميذ",
        joinedAt: joined,
        lastActive: serverTimestamp(),
        visible: typeof document === "undefined" || document.visibilityState === "visible",
        idle: Date.now() - lastTouch > IDLE_MS,
        ...(stuckAt.has(roomId) ? { stuck: stuckAt.get(roomId) } : {}),
      });
    };

    // سجّل حضوري + احذفه تلقائياً عند قطع الاتصال
    write();
    onDisconnect(myRef).remove();

    // تغيّر ظهور التبويب حدث نادر → كتابة فورية تجعل الرادار دقيقاً
    const onVis = () => { if (document.visibilityState === "visible") touched(); write(); };
    document.addEventListener("visibilitychange", onVis);
    const acts: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart", "wheel"];
    acts.forEach((e) => window.addEventListener(e, touched, { passive: true }));

    // نبض كل 20 ثانية — يُحدَّث lastActive فقط، لا joinedAt
    const beat = setInterval(write, 20000);

    // استمع لقائمة الحاضرين
    const roomRef = ref(rtdb, `presence/${roomId}`);
    const unsub = onValue(roomRef, (snap) => {
      const val = (snap.val() as Record<string, Omit<PresenceMember, "uid">>) ?? {};
      setMembers(Object.entries(val).map(([id, v]) => ({ uid: id, ...v })));
    });

    return () => {
      clearInterval(beat);
      document.removeEventListener("visibilitychange", onVis);
      acts.forEach((e) => window.removeEventListener(e, touched));
      unsub();
      stuckAt.delete(roomId);
      remove(myRef);
    };
  }, [roomId, uid, name]);

  return members;
}
