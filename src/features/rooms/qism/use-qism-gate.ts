"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { onValue, ref, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { listenHasAccess } from "@/features/paid/paid-access";
import { listenMods, type Room } from "@/features/rooms/rooms";

/* «القسم» هو الغرفة للجميع منذ 2026-12-23. والغرفة السابقة محفوظة كاملة:
     · صاحب الغرفة رجع إليها:   roomLive/{id}/qism/on === false
     · أو على هذا الجهاز وحده:  ?v=1   (و‎?v=2‎ يفرض الجديدة)
     · وللرجوع بالمنصّة كلّها:   NEW_ROOM = false
   ومن لم يدفع ثمن غرفة مدفوعة يمرّ أوّلاً ببوّابة الدفع والكود، وهي في
   الغرفة السابقة. */
const NEW_ROOM = true;

export function useQismGate() {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, loading } = useAuth();
  const role = useProfile(user?.uid)?.role;
  const router = useRouter();
  const [force, setForce] = useState<"1" | "2" | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const [late, setLate] = useState(false);
  /* undefined: لم تصل بعد · null: لا غرفة بهذا الرابط */
  const [room, setRoom] = useState<Room | null | undefined>(undefined);
  const [mod, setMod] = useState(false);
  const [paid, setPaid] = useState<boolean | null>(null);

  useEffect(() => { const v = new URLSearchParams(window.location.search).get("v"); setForce(v === "1" || v === "2" ? v : null); }, []);
  useEffect(() => {
    if (loading || !user || !roomId) return;
    const u = onValue(ref(rtdb, `roomLive/${roomId}/qism/on`), (s) => setOn(NEW_ROOM ? s.val() !== false : s.val() === true), () => setOn(NEW_ROOM));
    return () => { if (typeof u === "function") u(); };
  }, [roomId, user, loading]);
  const want = force ? force === "2" : on ?? (late && NEW_ROOM);
  /* لا ننتظر القاعدة إلى الأبد */
  useEffect(() => { const t = setTimeout(() => setLate(true), 4000); return () => clearTimeout(t); }, []);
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
  const access = !!room && (!room.isPaid || isOwner || mod || !!paid);
  const toClassic = useCallback(() => {
    void update(ref(rtdb, `roomLive/${roomId}/qism`), { on: false }).catch(() => {});
    setOn(false);
    setForce(null);
    router.replace(`/rooms/${roomId}`);
  }, [roomId, router]);

  /* قبل أن يُعرف أيّ الشكلين مطلوب لا يُركّب أيّهما: تركيب الغرفة الحاليّة
     لحظةً ثمّ إزالتها يسجّل حضوراً ويحذفه ويومض الشاشة. */
  const asking = !!room && !!room.isPaid && !access && paid === null;
  const pending = !!user && ((on === null && !force && !late) || (want && (room === undefined || (asking && !late))));

  return { show: want && access, pending, room: room ?? null, user, role, access, isOwner, toClassic };
}
