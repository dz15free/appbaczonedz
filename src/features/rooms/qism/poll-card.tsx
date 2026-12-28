"use client";

import { useEffect, useState } from "react";
import { castVote, reopenPoll, clearPoll, showPoll, type RoomPoll } from "@/features/rooms/rooms";
import { Glyph } from "@/features/rooms/qism/glyph";
import { pollKey } from "@/features/rooms/qism/poll-new";
import { toast } from "@/components/ui/toast";

/* ════════════════════════════════════════════════════════════
   الاستطلاع فوق السبورة

   التلميذ يختار، ويغيّر اختياره ما دام التصويت مفتوحاً، ولا يرى ما اختاره
   غيره حتى لا يتبعهم. الأستاذ يرى العدد يتحرّك، ثمّ يعرض النتيجة والجواب
   الصحيح للجميع بضغطة.
   ════════════════════════════════════════════════════════════ */
export function PollCard({ roomId, poll, isOwner, myUid, present, inPanel }: { roomId: string; poll: RoomPoll; isOwner: boolean; myUid: string; present: number; inPanel?: boolean }) {
  const mine = poll.votes?.[myUid] ?? -1, voted = mine >= 0, result = !poll.open;
  const [folded, setFolded] = useState(false);
  const [right, setRight] = useState(() => { try { return Number(sessionStorage.getItem(pollKey(roomId)) ?? -1); } catch { return -1; } });
  /* أجاب: تنطوي بعد لحظة، وتعود وحدها حين تُعرض النتيجة */
  useEffect(() => {
    if (isOwner) return;
    if (result) { setFolded(false); return; }
    if (!voted) return;
    const t = window.setTimeout(() => setFolded(true), 3500);
    return () => window.clearTimeout(t);
  }, [voted, mine, result, isOwner]);

  const counts = poll.options.map((_, i) => Object.values(poll.votes ?? {}).filter((v) => v === i).length);
  const total = counts.reduce((a, b) => a + b, 0), good = result ? poll.answer ?? -1 : isOwner ? right : -1;
  const see = isOwner || result;
  const fail = () => toast.error("لم تصل. أعد المحاولة.");

  if (folded && !inPanel) {
    return (
      <button type="button" className="q-pollchip" onClick={() => setFolded(false)}>
        <Glyph name="poll" size={18} />{result ? "نتيجة الاستطلاع" : isOwner ? `الاستطلاع: ${total} من ${present}` : voted ? `اخترت «${poll.options[mine]}»` : "شارك في الاستطلاع"}
      </button>
    );
  }
  return (
    <div className="q-pollcard" data-in={inPanel || undefined}>
      {!inPanel && <header><Glyph name="poll" />{result ? "نتيجة الاستطلاع" : "استطلاع الآن"}<button type="button" className="q-x" aria-label="إخفاء" title="إخفاء" onClick={() => setFolded(true)}><Glyph name="down" size={18} /></button></header>}
      <div className="q-pv">
        <h3 dir="auto">{poll.question}</h3>
        <div className="q-pv-o" data-short={poll.options.every((o) => o.length <= 5) || undefined} data-see={see || undefined}>
          {poll.options.map((o, i) => {
            const pct = total ? Math.round((counts[i] / total) * 100) : 0;
            return (
              <button
                key={i} type="button" aria-pressed={isOwner ? right === i : mine === i} disabled={result}
                data-good={good === i || undefined} data-bad={(result && good >= 0 && mine === i && good !== i) || undefined}
                title={isOwner && !result ? "حدّده جواباً صحيحاً" : undefined}
                onClick={() => (isOwner ? setRight((r) => (r === i ? -1 : i)) : void castVote(roomId, myUid, i).catch(fail))}
              >
                {see && <i aria-hidden="true" style={{ width: `${pct}%` }} />}
                <strong dir="auto">{(good === i || (!isOwner && mine === i)) && <Glyph name={result && good >= 0 && good !== i ? "x" : "check"} size={18} />}{o}</strong>
                {see && <span>{counts[i]} <em>{pct}%</em></span>}
              </button>
            );
          })}
        </div>
        <p role="status">
          {isOwner ? (result ? "يراها الجميع الآن." : `أجاب ${total} من ${present}.${right < 0 ? " اضغط على خيار لتحدّده جواباً صحيحاً." : ""}`)
            : result ? (good < 0 ? `شارك ${total}.` : mine < 0 ? "لم تشارك هذه المرّة." : mine === good ? "جوابك صحيح." : "راجع هذه النقطة مع الأستاذ.")
              : voted ? "وصل جوابك. يمكنك تغييره حتى ينتهي التصويت." : "اضغط على جوابك."}
        </p>
        {isOwner && (
          <div className="q-pv-b">
            {result ? (
              <>
                <button type="button" className="q-btn" onClick={() => void reopenPoll(roomId, poll).catch(fail)}>إعادة التصويت</button>
                <button type="button" className="q-btn q-primary" onClick={() => void clearPoll(roomId).catch(fail)}>إغلاق</button>
              </>
            ) : (
              <>
                <button type="button" className="q-btn" onClick={() => void clearPoll(roomId).catch(fail)}>إلغاء</button>
                <button type="button" className="q-btn q-primary" onClick={() => void showPoll(roomId, right).catch(fail)}>اعرض النتيجة للجميع</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
