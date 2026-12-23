"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { onValue, ref, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { listenHasAccess } from "@/features/paid/paid-access";
import { listenMods, type Room } from "@/features/rooms/rooms";

/* متى يظهر «القسم» بدل الغرفة الحاليّة؟
     · صاحب الغرفة فعّله:   roomLive/{id}/qism/on === true
     · أو معاينة بالرابط:   ?v=2 (على هذا الجهاز وحده)
   ومن لم يدفع ثمن غرفة مدفوعة يبقى في الغرفة الحاليّة: فيها بوّابة
   الدفع والكود، فلا نكرّرها هنا. */

export function useQismGate() {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, loading } = useAuth();
  const role = useProfile(user?.uid)?.role;
  const router = useRouter();
  const [preview, setPreview] = useState(false);
  const [on, setOn] = useState<boolean | null>(null);
  const [late, setLate] = useState(false);
  const [room, setRoom] = useState<Room | null>(null);
  const [mod, setMod] = useState(false);
  const [paid, setPaid] = useState(false);

  useEffect(() => { setPreview(new URLSearchParams(window.location.search).get("v") === "2"); }, []);
  useEffect(() => {
    if (loading || !user || !roomId) return;
    const u = onValue(ref(rtdb, `roomLive/${roomId}/qism/on`), (s) => setOn(s.val() === true), () => setOn(false));
    return () => { if (typeof u === "function") u(); };
  }, [roomId, user, loading]);
  const want = !!on || preview;
  /* لا ننتظر القاعدة إلى الأبد: الغرفة الحاليّة أولى من شاشة انتظار */
  useEffect(() => { const t = setTimeout(() => setLate(true), 3000); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!want || !roomId || !user) return;
    const a = onValue(ref(rtdb, `rooms/${roomId}`), (s) => {
      const v = s.val() as Omit<Room, "id"> | null;
      setRoom(v ? ({ id: roomId, ...v } as Room) : null);
    }, () => setRoom(null));
    const b = listenMods(roomId, (m) => setMod(m.has(user.uid)));
    const c = listenHasAccess(user.uid, "room", roomId, setPaid);
    return () => { [a, b, c].forEach((u) => { if (typeof u === "function") u(); }); };
  }, [want, roomId, user]);

  const isOwner = !!room && room.ownerId === user?.uid;
  const access = !!room && (!room.isPaid || isOwner || mod || paid);
  const toClassic = useCallback(() => {
    void update(ref(rtdb, `roomLive/${roomId}/qism`), { on: false }).catch(() => {});
    setPreview(false);
    router.replace(`/rooms/${roomId}`);
  }, [roomId, router]);

  /* قبل أن يُعرف أيّ الشكلين مطلوب لا يُركّب أيّهما: تركيب الغرفة الحاليّة
     لحظةً ثمّ إزالتها يسجّل حضوراً ويحذفه ويومض الشاشة. */
  const pending = !!user && !late && (on === null || (want && !room));

  return { show: want && access, pending, room, user, role, access, isOwner, toClassic };
}
