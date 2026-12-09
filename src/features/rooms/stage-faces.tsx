"use client";

/* ════════════════════════════════════════════════════════════
   وجوه على المسرح — الإحساس بأنّك مع ناس، لا أمام شاشة

   في غرف المشاهدة الجماعية تطفو وجوه الحاضرين فوق المحتوى نفسه،
   ويضيء وجه من يتكلّم. هنا الشيء ذاته فوق السبورة أو الفيديو:
   صفّ صغير من الصور الرمزية في زاوية المسرح، حلقة خضراء نابضة
   حول المتكلّم، وشارة يد لمن رفعها.

   - من يتكلّم: من `speaking-store` (يقيسه شريط الصوت أصلاً).
   - من ميكروفونه مفتوح: `roomLive/$roomId/voice` (قراءة واحدة).
   - الترتيب: المتكلّم الآن أوّلاً، ثمّ الأستاذ، ثمّ الأيدي، ثمّ البقيّة.

   مكانه على الهاتف شريط الدردشة تحت المسرح مباشرةً — كما في تلك
   الغرف: المحتوى، ثمّ صفّ الوجوه، ثمّ الدردشة. أيّ زاوية من المسرح
   كانت ستغطّي شيئاً (أزرار الفيديو، عنوان الملاحظات). الضغط يفتح الصفّ.
════════════════════════════════════════════════════════════ */

import { useEffect, useMemo, useState } from "react";
import { ref, onValue } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { useSpeaking } from "@/features/voice/speaking-store";
import type { PresenceMember } from "@/features/rooms/use-presence";
import type { RaisedHand } from "@/features/rooms/rooms";

const SHOWN = 5;

export function StageFaces({
  roomId, members, hands, ownerId, myUid, onOpenClass,
}: {
  roomId: string;
  members: PresenceMember[];
  hands: RaisedHand[];
  ownerId: string;
  myUid?: string;
  onOpenClass: () => void;
}) {
  const speaking = useSpeaking();
  const [micOn, setMicOn] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!roomId) return;
    const unsub = onValue(ref(rtdb, `roomLive/${roomId}/voice`), (snap) => {
      const v = (snap.val() as Record<string, { micOn?: boolean }>) ?? {};
      const next: Record<string, boolean> = {};
      for (const [uid, e] of Object.entries(v)) if (e?.micOn) next[uid] = true;
      setMicOn(next);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId]);

  const handSet = useMemo(() => new Set(hands.map((h) => h.uid)), [hands]);

  const ordered = useMemo(() => {
    const rank = (m: PresenceMember) =>
      speaking[m.uid] && micOn[m.uid] ? 0 : m.uid === ownerId ? 1 : handSet.has(m.uid) ? 2 : micOn[m.uid] ? 3 : 4;
    return [...members].sort((a, b) => rank(a) - rank(b) || (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  }, [members, speaking, micOn, ownerId, handSet]);

  if (members.length === 0) return null;
  const shown = ordered.slice(0, SHOWN);
  const rest = ordered.length - shown.length;

  return (
    <button
      type="button"
      onClick={onOpenClass}
      aria-label={`الحاضرون: ${members.length} — اضغط لفتح الصفّ`}
      className="bz-stage-faces flex shrink-0 items-center rounded-full border border-border bg-background py-0.5 pe-0.5 ps-2 transition hover:border-primary/40"
    >
      {rest > 0 && (
        <span className="me-1 text-[11px] font-extrabold tabular-nums text-text-muted">+{rest}</span>
      )}
      <span className="flex flex-row-reverse items-center">
        {shown.map((m, i) => {
          const talking = !!speaking[m.uid] && !!micOn[m.uid];
          return (
            <span
              key={m.uid}
              title={m.uid === myUid ? "أنت" : m.name}
              data-talking={talking || undefined}
              className={`bz-face relative -ms-2 rounded-full ring-2 transition-transform first:ms-0 ${
                talking ? "scale-110 ring-[var(--bz-green)]" : "ring-[var(--bz-surface)]"
              }`}
              style={{ zIndex: talking ? 10 : SHOWN - i }}
            >
              <LiveAvatar uid={m.uid} name={m.name || "ط"} size="sm" />
              {handSet.has(m.uid) && (
                <span className="absolute -top-1.5 -end-1 text-[12px] leading-none" aria-label="رفع يده">✋</span>
              )}
              {micOn[m.uid] && !talking && (
                <span className="absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-[var(--bz-green)] ring-2 ring-[var(--bz-surface)]" />
              )}
            </span>
          );
        })}
      </span>
    </button>
  );
}
