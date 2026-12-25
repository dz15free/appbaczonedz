"use client";

import { LiveAvatar } from "@/components/ui/live-avatar";
import { Glyph } from "@/features/rooms/qism/glyph";
import { MemberRoleText } from "@/features/rooms/use-room-roles";
import type { PresenceMember } from "@/features/rooms/use-presence";
import type { RaisedHand } from "@/features/rooms/rooms";

/* الحاضرون. صاحب القسم يعطي الإذن من هنا بأزرار مكتوبة: «الكلمة» و«القلم».
   ومن صار مشرفاً يكتب أيضاً، ويحذف من الدردشة، ويُخرج من يشوّش. */
export function PeopleList({
  members, hands, mods, pens, mics, ownerId, myUid, isOwner, voiceOpen, boardOpen, onGrant, onRevoke, onPen, onMod, onKick,
}: {
  members: PresenceMember[];
  hands: RaisedHand[];
  mods: Set<string>;
  pens: Set<string>;
  mics: Record<string, { on: boolean; allowed: boolean }>;
  ownerId: string;
  myUid: string;
  isOwner: boolean;
  voiceOpen: boolean;
  boardOpen: boolean;
  onGrant: (uid: string) => void;
  onRevoke: (uid: string) => void;
  onPen: (uid: string) => void;
  onMod: (uid: string) => void;
  /** غائبة لمن لا يملك الإخراج */
  onKick?: (uid: string) => void;
}) {
  const turn = new Map(hands.map((h, i) => [h.uid, i + 1]));
  const rank = (m: PresenceMember) => (m.uid === ownerId ? -1 : turn.get(m.uid) ?? (mods.has(m.uid) ? 500 : 900));
  const list = [...members].sort((a, b) => rank(a) - rank(b));
  return (
    <>
      {isOwner && list.length > 1 && (
        <p className="q-ppl-note">«الكلمة» للكلام، و«القلم» للكتابة على السبورة. و«مشرف» يكتب أيضاً، ويحذف من الدردشة، ويُخرج من يشوّش. اضغط مرّة ثانية للإلغاء.</p>
      )}
      <ul className="q-ppl">
        {list.map((m) => {
          const own = m.uid === ownerId, mod = mods.has(m.uid), hand = turn.get(m.uid), talk = !!mics[m.uid]?.allowed;
          const note = own ? <MemberRoleText uid={m.uid} isOwner /> : hand ? (hands.length > 1 ? `اليد مرفوعة (${hand})` : "اليد مرفوعة") : mod ? "مشرف" : pens.has(m.uid) ? "يكتب على السبورة" : isOwner && m.visible === false ? "خارج الصفحة الآن" : "";
          return (
            <li key={m.uid} data-uid={m.uid}>
              <LiveAvatar uid={m.uid} name={m.name} size="sm" />
              <div><strong><bdi>{m.name}</bdi>{m.uid === myUid && " (أنت)"}</strong>{note && <span data-hand={(!!hand && !own) || undefined}>{note}</span>}</div>
              {isOwner && !own && (
                <p>
                  {!voiceOpen && <button type="button" className="q-ppl-b" aria-pressed={talk} aria-label={`الكلمة: ${m.name}`} onClick={() => (talk ? onRevoke(m.uid) : onGrant(m.uid))}><Glyph name={talk ? "mic" : "micoff"} size={18} />الكلمة</button>}
                  {!boardOpen && !mod && <button type="button" className="q-ppl-b" aria-pressed={pens.has(m.uid)} aria-label={`القلم: ${m.name}`} onClick={() => onPen(m.uid)}><Glyph name="pen" size={18} />القلم</button>}
                  <button type="button" className="q-ppl-b" aria-pressed={mod} aria-label={`مشرف: ${m.name}`} onClick={() => onMod(m.uid)}><Glyph name="shield" size={18} />مشرف</button>
                </p>
              )}
              {onKick && !own && !mod && m.uid !== myUid && <button type="button" className="q-ppl-x" aria-label={`إخراج ${m.name} من القسم`} title="إخراج من القسم" onClick={() => onKick(m.uid)}><Glyph name="x" size={16} /></button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
