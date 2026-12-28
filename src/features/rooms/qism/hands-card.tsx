"use client";

import { useState } from "react";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { Glyph } from "@/features/rooms/qism/glyph";
import { shortName } from "@/features/rooms/qism/short-name";
import type { RaisedHand } from "@/features/rooms/rooms";

/* ════════════════════════════════════════════════════════════
   من يريد الكلام، ومن معه الكلمة

   كانت اليد المرفوعة نقطة صغيرة على صورة التلميذ، وإعطاء الكلمة ضغطتان
   في قائمة. هنا بطاقة واحدة أسفل السبورة: من رفع يده، وزرّ. وحين يأخذ
   الكلمة تبقى ظاهرة ومعها «إنهاء»، فلا يُنسى ميكروفون مفتوحاً.
   ════════════════════════════════════════════════════════════ */
export function HandsCard({ hands, talking, onGive, onEnd, onAll }: {
  hands: RaisedHand[];
  /** من أُعطي الكلمة الآن */
  talking: { uid: string; name: string; on: boolean }[];
  onGive: (uid: string) => void;
  onEnd: (uid: string) => void;
  onAll: () => void;
}) {
  /* «لاحقاً» تُخفي هذه اليد وحدها. إن أنزلها ورفعها من جديد عادت البطاقة */
  const [later, setLater] = useState<Record<string, number>>({});
  const wait = hands.filter((h) => later[h.uid] !== h.at);
  const first = wait[0], speaker = talking[0];
  if (!first && !speaker) return null;
  return (
    <section className="q-hands" role="status" data-both={(speaker && first) ? "" : undefined}>
      {speaker && (
        <div data-talk="">
          <LiveAvatar uid={speaker.uid} name={speaker.name} size="sm" />
          <p><strong><bdi>{shortName(speaker.name)}</bdi></strong><span>{speaker.on ? "الكلمة الآن" : "الميكروفون لم يُفتح بعد"}</span>{first && <button type="button" onClick={onAll}>{wait.length === 1 ? "يد مرفوعة تنتظر" : `${wait.length} في الانتظار`}</button>}</p>
          <button type="button" className="q-btn" onClick={() => onEnd(speaker.uid)}><Glyph name="micoff" size={18} />إنهاء الكلمة</button>
        </div>
      )}
      {first && (
        <div>
          <LiveAvatar uid={first.uid} name={first.name} size="sm" />
          <p><strong><bdi>{shortName(first.name)}</bdi></strong>{wait.length > 1 ? <button type="button" onClick={onAll}>و{wait.length - 1} في الانتظار</button> : <span>يد مرفوعة</span>}</p>
          <button type="button" className="q-btn q-primary" onClick={() => onGive(first.uid)}><Glyph name="mic" size={18} />إعطاء الكلمة</button>
          <button type="button" className="q-x" aria-label="لاحقاً" title="لاحقاً" onClick={() => setLater((l) => ({ ...l, [first.uid]: first.at }))}><Glyph name="x" size={18} /></button>
        </div>
      )}
    </section>
  );
}
