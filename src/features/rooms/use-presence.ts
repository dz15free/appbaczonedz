"use client";

import { useEffect, useRef, useState } from "react";
import { ref, onValue, onDisconnect, set, update, serverTimestamp, remove } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

export interface PresenceMember {
  uid: string;
  name: string;
  joinedAt: number;
  lastActive?: number;
  /** أستاذ أو إدارة؛ غيابه = تلميذ */
  role?: string;
  /* إشارات Teacher Radar — تُكتب مع النبض نفسه، بلا أي طلب إضافي */
  visible?: boolean;   // هل تبويب التلميذ مفتوح أمامه؟
  /** متى قال «ما فهمتش هنا». غيابه = يتابع */
  stuck?: number;
  idle?: boolean;      // لم يلمس شيئاً منذ فترة طويلة
}

/* «ما فهمتش هنا»: تبقى في بطاقة الحضور، فيعرف الأستاذ من توقّف باسمه.
   النبض يعيد كتابة البطاقة كلّها كلّ 40 ثانية، فنحفظها هنا لتُكتب معه. */
const stuckAt = new Map<string, number>();
export function setStuck(roomId: string, uid: string, on: boolean): Promise<void> {
  if (on) stuckAt.set(roomId, Date.now()); else stuckAt.delete(roomId);
  return update(ref(rtdb, `presence/${roomId}/${uid}`), { stuck: stuckAt.get(roomId) ?? null });
}

/** النبض كلّ 40 ث، وقد يُبطئه المتصفّح إلى دقيقة في تبويب مخفيّ */
const GONE_MS = 100 * 1000;
const IDLE_MS = 5 * 60 * 1000; // 5 دقائق بلا أي تفاعل

// حضور لحظي عبر RTDB (نفس فكرة الكود القديم: onDisconnect + نبض)
export function usePresence(roomId: string, uid?: string, name?: string, role?: string) {
  const [members, setMembers] = useState<PresenceMember[]>([]);
  /* الدور يصل بعد الدخول أحياناً: يُحدَّث وحده ولا يُعيد الدخول */
  const staff = role === "teacher" || role === "admin" ? role : null;
  const staffRef = useRef(staff);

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
        ...(staffRef.current ? { role: staffRef.current } : {}),
        ...(stuckAt.has(roomId) ? { stuck: stuckAt.get(roomId) } : {}),
      });
    };

    /* سجّل حضوري + احذفه تلقائياً عند قطع الاتصال. الحذف التلقائي يعمل مرّة
       واحدة لكلّ اتصال، فيُسجَّل مع **كلّ عودة**: كان من انقطع مرّة ثمّ أغلق
       الصفحة يبقى «في القسم» وهو غائب. */
    const unsubConn = onValue(ref(rtdb, ".info/connected"), (snap) => {
      if (snap.val() !== true) return;
      onDisconnect(myRef).remove().then(write, write);
    });

    // تغيّر ظهور التبويب حدث نادر → كتابة فورية تجعل الرادار دقيقاً
    const onVis = () => { if (document.visibilityState === "visible") touched(); write(); };
    document.addEventListener("visibilitychange", onVis);
    const acts: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart", "wheel"];
    acts.forEach((e) => window.addEventListener(e, touched, { passive: true }));

    /* نبض كل 40 ثانية (الغياب بعد 100): كلّ نبضة تصل إلى كلّ حاضر، فالكلفة
       مربّع عدد الحاضرين، وكانت كلّ 20 */
    const beat = setInterval(write, 40000);

    // استمع لقائمة الحاضرين
    const roomRef = ref(rtdb, `presence/${roomId}`);
    const unsub = onValue(roomRef, (snap) => {
      const val = (snap.val() as Record<string, Omit<PresenceMember, "uid">>) ?? {};
      /* من توقّف نبضه غائب ولو بقيت بطاقته: صفحة الهاتف تتجمّد في الخلفية
         ولا تُمحى بطاقتها، فكان الأستاذ يظهر «في القسم» ربع ساعة بعد خروجه.
         المقارنة بأحدث نبض في الغرفة لا بساعة الجهاز (قد تكون خاطئة). */
      const newest = Math.max(0, ...Object.values(val).map((v) => v.lastActive ?? 0));
      setMembers(Object.entries(val)
        .filter(([id, v]) => id === uid || !v.lastActive || newest - v.lastActive < GONE_MS)
        .map(([id, v]) => ({ uid: id, ...v })));
    });

    return () => {
      clearInterval(beat);
      document.removeEventListener("visibilitychange", onVis);
      acts.forEach((e) => window.removeEventListener(e, touched));
      unsub();
      unsubConn();
      stuckAt.delete(roomId);
      remove(myRef);
    };
  }, [roomId, uid, name]);

  useEffect(() => {
    if (staffRef.current === staff) return;
    staffRef.current = staff;
    if (roomId && uid) void update(ref(rtdb, `presence/${roomId}/${uid}`), { role: staff }).catch(() => {});
  }, [roomId, uid, staff]);

  return members;
}
