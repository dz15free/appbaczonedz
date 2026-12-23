"use client";

import { useEffect, useState } from "react";
import { RoomPollPanel } from "@/features/rooms/room-poll";
import type { RoomPoll } from "@/features/rooms/rooms";
import { Glyph } from "@/features/rooms/qism/glyph";

/* الاستطلاع فوق السبورة. بعد التصويت تبقى النتيجة لحظة ثمّ تنطوي إلى زرّ
   صغير: لا تغطّي الشرح، ومن أراد النتيجة يفتحها متى شاء. */
export function PollCard({ roomId, poll, isOwner, myUid }: { roomId: string; poll: RoomPoll; isOwner: boolean; myUid: string }) {
  const voted = (poll.votes?.[myUid] ?? -1) >= 0;
  const [folded, setFolded] = useState(voted);
  useEffect(() => {
    if (!voted) return;
    const t = window.setTimeout(() => setFolded(true), 4000);
    return () => window.clearTimeout(t);
  }, [voted]);

  if (folded) {
    const n = Object.keys(poll.votes ?? {}).length;
    return (
      <button type="button" className="q-pollchip" onClick={() => setFolded(false)}>
        <Glyph name="poll" size={18} />{voted || isOwner ? `نتيجة الاستطلاع (${n})` : "شارك في الاستطلاع"}
      </button>
    );
  }
  return (
    <div className="q-pollcard">
      <header><Glyph name="poll" />استطلاع الآن<button type="button" className="q-btn" onClick={() => setFolded(true)}>إخفاء</button></header>
      <RoomPollPanel roomId={roomId} poll={poll} isOwner={isOwner} myUid={myUid} />
    </div>
  );
}
