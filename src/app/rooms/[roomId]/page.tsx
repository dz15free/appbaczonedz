"use client";

import dynamic from "next/dynamic";
import { ClassicRoom, RoomNotice } from "@/features/rooms/classic/classic-room";
import { useQismGate } from "@/features/rooms/qism/use-qism-gate";

/* ════════════════════════════════════════════════════════════
   الغرفة: شكلان لبيانات واحدة

   الشكل الحاليّ (`ClassicRoom`) هو الافتراضيّ ولم يُمسّ. و«القسم»
   يظهر حين يفعّله صاحب الغرفة (`roomLive/{id}/qism/on`)، أو لمن يفتح
   الرابط بـ`?v=2` للمعاينة على جهازه وحده.
   ════════════════════════════════════════════════════════════ */

const QismRoom = dynamic(() => import("@/features/rooms/qism/qism-room").then((m) => m.QismRoom), {
  ssr: false,
  loading: () => <div className="grid min-h-[100dvh] place-items-center bg-[#ECEFFA] text-[15px] font-bold text-[#535B82]" role="status">نفتح القسم…</div>,
});

export default function RoomPage() {
  const g = useQismGate();
  if (g.show && g.room && g.user) {
    return <QismRoom room={g.room} user={g.user} role={g.role} access={g.access} onClassic={g.isOwner ? g.toClassic : undefined} />;
  }
  if (g.pending) return <RoomNotice busy title="جارٍ فتح الغرفة…" />;
  return <ClassicRoom />;
}
