"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref, remove, set, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import type { User } from "firebase/auth";
import { useRouter } from "next/navigation";
import {
  type AnonQuestion, type OwnerStatus, type RaisedHand, type Room, type RoomPoll,
  getRoomPublic, listenAnonQuestions, listenBanned, listenKicked, listenMessages, listenMods,
  listenOwnerStatus, listenPoll, syncRoomPublic,
} from "@/features/rooms/rooms";
import { usePresence } from "@/features/rooms/use-presence";
import { useActiveTool, type RoomTool } from "@/features/rooms/use-active-tool";
import { useRoomState } from "@/features/rooms/use-room-state";
import { useStageSplit } from "@/features/rooms/use-stage-split";
import { listenExam, type ExamSession } from "@/features/rooms/exam-sim/exam-session";
import { markAttendance } from "@/features/community/teacher-rating";
import { requestShareInvite } from "@/features/voice/screen-store";
import { playHandRaiseSound } from "@/lib/sound";

/* ════════════════════════════════════════════════════════════
   منطق القسم — بلا أيّ شكل

   يقرأ العقد نفسها التي تقرؤها الغرفة القديمة (`roomLive/…`)، فيمكن
   أن يكون الأستاذ في الشكل الجديد وتلميذٌ في القديم في الحصّة نفسها.
   ════════════════════════════════════════════════════════════ */

export function useRoomLogic({
  room, user, role, access, entered,
}: {
  room: Room;
  user: User;
  role?: string;
  access: boolean;
  entered: boolean;
}) {
  const roomId = room.id;
  const router = useRouter();
  const isOwner = room.ownerId === user.uid;
  const [mods, setMods] = useState<Set<string>>(new Set());
  const isMod = mods.has(user.uid);
  const isPrivileged = isOwner || isMod;
  /* المحتوى لا يُقرأ قبل أن تُحسم الأهليّة، ولا قبل الدخول من الباب */
  const live = entered && (!room.isPaid || isOwner || isMod || access);

  const members = usePresence(entered ? roomId : "", user.uid, user.displayName ?? undefined);
  const { tool, setTool } = useActiveTool(roomId, isOwner, live);
  const { state: roomState, setRoomState } = useRoomState(roomId, isOwner, live);
  const { split, openSecond, closeSecond, setRatio } = useStageSplit(roomId, isOwner, live);

  const swapPanes = useCallback(() => {
    if (!isOwner || !split.b) return;
    const a = tool;
    setTool(split.b);
    openSecond(a);
  }, [isOwner, split.b, tool, setTool, openSecond]);
  const pickTool = useCallback((t: RoomTool) => {
    if (!isOwner) return;
    if (split.b === t) closeSecond();
    setTool(t);
  }, [isOwner, split.b, closeSecond, setTool]);
  const expandPane = useCallback((t: RoomTool) => {
    if (!isOwner) return;
    if (t !== tool) setTool(t);
    closeSecond();
  }, [isOwner, tool, setTool, closeSecond]);

  const [banned, setBanned] = useState<Set<string>>(new Set());
  const [exam, setExam] = useState<ExamSession | null>(null);
  const [poll, setPoll] = useState<RoomPoll | null>(null);
  const [anon, setAnon] = useState<AnonQuestion[]>([]);
  const [hands, setHands] = useState<RaisedHand[]>([]);
  const [ownerStatus, setOwnerStatus] = useState<OwnerStatus>("available");
  const [voiceOpen, setVoiceOpenState] = useState(false);
  const [unread, setUnread] = useState(0);
  const chatOpen = useRef(false);
  const seen = useRef(-1);
  const anonSeen = useRef(0);
  const handSeen = useRef(0);

  useEffect(() => {
    const u = listenMods(roomId, setMods);
    return () => { if (typeof u === "function") u(); };
  }, [roomId]);

  useEffect(() => {
    if (!live) return;
    const offs = [
      listenExam(roomId, setExam),
      listenPoll(roomId, setPoll),
      listenOwnerStatus(roomId, setOwnerStatus),
      listenKicked(roomId, user.uid, (k) => { if (k) router.replace("/rooms"); }),
      listenMessages(roomId, (msgs) => {
        const n = msgs.length;
        const last = msgs[n - 1];
        if (seen.current >= 0 && n > seen.current && last?.userId !== user.uid && !chatOpen.current) {
          setUnread((c) => c + n - seen.current);
        }
        seen.current = n;
      }),
      onValue(ref(rtdb, `roomLive/${roomId}/voiceOpen`), (s) => setVoiceOpenState(s.val() === true), () => {}),
      onValue(ref(rtdb, `roomLive/${roomId}/hands`), (s) => {
        const v = (s.val() as Record<string, { name: string; ts?: number; at?: number }>) ?? {};
        const list = Object.entries(v)
          .map(([uid, x]) => ({ uid, name: x.name, at: x.at ?? x.ts ?? 0 }))
          .sort((a, b) => a.at - b.at);
        if (isOwner && list.length > handSeen.current) { try { playHandRaiseSound(); } catch { /* الصوت مساعد */ } }
        handSeen.current = list.length;
        setHands(list);
      }, () => {}),
    ];
    return () => { offs.forEach((u) => { if (typeof u === "function") u(); }); };
  }, [roomId, live, isOwner, user.uid, router]);

  useEffect(() => {
    if (!isOwner || !live) return;
    const a = listenBanned(roomId, setBanned);
    const b = listenAnonQuestions(roomId, (qs) => {
      const n = qs.filter((q) => !q.answered).length;
      if (n > anonSeen.current) { try { playHandRaiseSound(); } catch { /* الصوت مساعد */ } }
      anonSeen.current = n;
      setAnon(qs);
    });
    return () => { if (typeof a === "function") a(); if (typeof b === "function") b(); };
  }, [roomId, isOwner, live]);

  useEffect(() => {
    if (!live || isOwner) return;
    markAttendance(room.ownerId, user.uid).catch(() => {});
  }, [live, isOwner, room.ownerId, user.uid]);

  /* مرآة الغرفة العامّة تُصلَح من عند صاحبها، كما في الغرفة القديمة */
  const synced = useRef("");
  useEffect(() => {
    if (!isOwner) return;
    const key = `${room.id}:${role ?? ""}`;
    if (synced.current === key) return;
    synced.current = key;
    const ownerRole = !role ? room.ownerRole : role === "teacher" || role === "admin" ? ("teacher" as const) : undefined;
    void getRoomPublic(room.id).then((m) => {
      const stale = !m || m.name !== room.name || m.type !== room.type
        || (m.isPaid ?? null) !== (room.isPaid ?? null) || (m.price ?? null) !== (room.price ?? null)
        || (m.ownerRole ?? null) !== (ownerRole ?? null);
      if (!stale) return;
      const { id: _id, ...rest } = room;
      void _id;
      void syncRoomPublic(room.id, { ...rest, ownerRole }).catch(() => {});
    }).catch(() => {});
  }, [room, isOwner, role]);

  /* `?start=` من نافذة الإنشاء — مرّة واحدة ثمّ يُحذف من الرابط */
  const started = useRef(false);
  const [startExam, setStartExam] = useState(false);
  useEffect(() => {
    if (started.current || !isOwner || !live) return;
    const url = new URL(window.location.href);
    const s = url.searchParams.get("start");
    if (!s) return;
    started.current = true;
    if (s === "exam") setStartExam(true);
    else if (s === "whiteboard" || s === "video" || s === "notes" || s === "files") setTool(s);
    else if (s === "screen") { setTool("whiteboard"); requestShareInvite(); }
    url.searchParams.delete("start");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, [isOwner, live, setTool]);

  const myHand = useMemo(() => hands.findIndex((h) => h.uid === user.uid) + 1, [hands, user.uid]);
  const toggleHand = useCallback(() => {
    const r = ref(rtdb, `roomLive/${roomId}/hands/${user.uid}`);
    if (myHand) { void remove(r); return; }
    void set(r, { name: user.displayName || "تلميذ", at: Date.now() });
    /* إذن الميكروفون يُطلب هنا: التلميذ متطوّع للكلام، فالسؤال مفهوم،
       ويُفتح صوته فوراً حين يأذن الأستاذ. الرفض لا يمنع رفع اليد. */
    void navigator.mediaDevices?.getUserMedia({ audio: true })
      .then((st) => st.getTracks().forEach((t) => t.stop())).catch(() => {});
  }, [roomId, user, myHand]);

  const grant = useCallback((uid: string) => {
    void remove(ref(rtdb, `roomLive/${roomId}/hands/${uid}`));
    void update(ref(rtdb, `roomLive/${roomId}/voice/${uid}`), { allowed: true });
  }, [roomId]);
  const revoke = useCallback((uid: string) => {
    void update(ref(rtdb, `roomLive/${roomId}/voice/${uid}`), { allowed: false });
  }, [roomId]);
  const lower = useCallback((uid: string) => { void remove(ref(rtdb, `roomLive/${roomId}/hands/${uid}`)); }, [roomId]);
  const setVoiceOpen = useCallback((o: boolean) => { void set(ref(rtdb, `roomLive/${roomId}/voiceOpen`), o); }, [roomId]);

  const onChat = useCallback((open: boolean) => { chatOpen.current = open; if (open) setUnread(0); }, []);

  return {
    roomId, isOwner, isMod, isPrivileged, live, mods, members, tool, pickTool, setTool, roomState, setRoomState,
    split, openSecond, closeSecond, setRatio, swapPanes, expandPane, banned, exam, poll, anon, hands, ownerStatus,
    voiceOpen, setVoiceOpen, unread, onChat, startExam, setStartExam, myHand, toggleHand, grant, revoke, lower,
  };
}

export type RoomLogic = ReturnType<typeof useRoomLogic>;
