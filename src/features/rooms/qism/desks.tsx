"use client";

import { useEffect, useState } from "react";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { Glyph } from "@/features/rooms/qism/glyph";
import { shortName } from "@/features/rooms/qism/short-name";
import type { PresenceMember } from "@/features/rooms/use-presence";
import type { RaisedHand } from "@/features/rooms/rooms";

/* الطاولات: القسم كما يراه الأستاذ من مكانه. رافعو الأيدي أوّلاً. */

export function Desks({
  members, hands, mics, speaking, ownerId, myUid, mods, pens, openTalk, openPen, onPen, onGrant, onRevoke, onLower, onMod, onKick, onAll, onInvite, max, peers,
}: {
  members: PresenceMember[];
  hands: RaisedHand[];
  mics: Record<string, { on: boolean; allowed: boolean }>;
  speaking: Record<string, boolean>;
  ownerId: string;
  myUid: string;
  mods: Set<string>;
  pens: Set<string>;
  /** الكلام أو الكتابة مفتوحان للجميع: لا إذن يُعطى لواحد */
  openTalk?: boolean;
  openPen?: boolean;
  onPen?: (uid: string) => void;
  onGrant?: (uid: string) => void;
  onRevoke?: (uid: string) => void;
  onLower?: (uid: string) => void;
  onMod?: (uid: string) => void;
  onKick?: (uid: string) => void;
  onAll: () => void;
  onInvite?: () => void;
  max: number;
  peers?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.("[data-desk]")) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open]);

  const order = new Map(hands.map((h, i) => [h.uid, i + 1]));
  const seated = members.filter((m) => m.uid !== ownerId);
  const rank = (m: PresenceMember) => (order.has(m.uid) ? order.get(m.uid)! : mics[m.uid]?.on ? 500 : mics[m.uid]?.allowed ? 600 : 1000);
  const list = [...seated].sort((a, b) => rank(a) - rank(b));
  const shown = list.slice(0, max);
  const rest = list.length - shown.length;

  if (list.length === 0) {
    return <div className="q-desks q-desks-empty" data-tour="desks"><span>القسم فارغ الآن.</span>{onInvite && <button type="button" className="q-btn q-soft" onClick={onInvite}><Glyph name="link" size={18} />{peers ? "أرسل الرابط إلى زملائك" : "أرسل الرابط إلى تلاميذك"}</button>}</div>;
  }
  return (
    <div className="q-desks" data-tour="desks" role="group" aria-label={`الحاضرون: ${list.length}`}>
      {shown.map((m) => {
        const h = order.get(m.uid);
        const talk = !!mics[m.uid]?.on;
        const name = m.uid === myUid ? "أنت" : shortName(m.name);
        const can = !!onGrant && m.uid !== myUid;
        return (
          <div key={m.uid} className="q-desk" data-desk data-talk={talk || undefined} data-loud={speaking[m.uid] || undefined} data-away={m.visible === false || undefined}>
            <button
              type="button"
              onClick={() => (can ? setOpen(open === m.uid ? null : m.uid) : onAll())}
              aria-expanded={can ? open === m.uid : undefined}
              aria-label={`${m.name}${h ? `، اليد مرفوعة، الترتيب ${h}` : ""}${talk ? "، يتكلّم" : ""}`}
            >
              <span className="q-desk-av">
                <LiveAvatar uid={m.uid} name={m.name} size="md" />
                {h ? <b className="q-desk-hand"><Glyph name="hand" size={15} />{hands.length > 1 ? h : ""}</b> : null}
              </span>
              <span className="q-desk-top">{name}</span>
            </button>
            {open === m.uid && can && (
              <div className="q-desk-menu" role="menu">
                <strong>{m.name}</strong>
                {openTalk ? null : mics[m.uid]?.allowed
                  ? <button type="button" role="menuitem" className="q-dm-main" onClick={() => { onRevoke?.(m.uid); setOpen(null); }}><Glyph name="micoff" />إنهاء الكلمة</button>
                  : <button type="button" role="menuitem" className="q-dm-main" onClick={() => { onGrant?.(m.uid); setOpen(null); }}><Glyph name="mic" />إعطاء الكلمة</button>}
                {h ? <button type="button" role="menuitem" onClick={() => { onLower?.(m.uid); setOpen(null); }}>إنزال اليد</button> : null}
                {!openPen && !mods.has(m.uid) && <button type="button" role="menuitem" onClick={() => { onPen?.(m.uid); setOpen(null); }}><Glyph name="pen" />{pens.has(m.uid) ? "استرجاع القلم" : "إعطاء القلم"}</button>}
                <button type="button" role="menuitem" onClick={() => { onMod?.(m.uid); setOpen(null); }}><Glyph name="shield" />{mods.has(m.uid) ? "إلغاء الإشراف" : "ترقية إلى مشرف"}</button>
                <button type="button" role="menuitem" className="q-dm-out" onClick={() => { onKick?.(m.uid); setOpen(null); }}>إخراج من القسم</button>
              </div>
            )}
          </div>
        );
      })}
      {rest > 0 && <button type="button" className="q-desk-more" onClick={onAll}>+{rest}<span>الجميع</span></button>}
    </div>
  );
}
