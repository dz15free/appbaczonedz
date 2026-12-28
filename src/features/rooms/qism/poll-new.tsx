"use client";

import { useState } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";
import { RoomModal } from "@/features/rooms/qism/modal";
import { createPoll } from "@/features/rooms/rooms";
import { toast } from "@/components/ui/toast";

/* الاستطلاع في ضغطتين: السؤال مكتوب على السبورة أصلاً، فلا يُعاد كتابته.
   يختار الأستاذ شكل الجواب ويطلق. ومن أراد سؤالاً كاملاً كتبه. */

const LETTERS = ["أ", "ب", "ج", "د", "هـ"];
const KINDS = [
  { id: "abc", t: "أ ب ج د", d: "الخيارات على السبورة", o: LETTERS.slice(0, 4), q: "ما هو الجواب الصحيح؟" },
  { id: "tf", t: "صحيح / خطأ", d: "حكم على جملة", o: ["صحيح", "خطأ"], q: "صحيح أم خطأ؟" },
  { id: "yn", t: "نعم / لا", d: "رأي أو قرار", o: ["نعم", "لا"], q: "ما رأيك؟" },
  { id: "own", t: "خيارات أكتبها", d: "من 2 إلى 5", o: ["", ""], q: "اختر جواباً" },
];
/** الجواب الصحيح يبقى في جهاز الأستاذ حتى يعرض النتيجة */
export const pollKey = (roomId: string) => `bz-poll-key-${roomId}`;

export function PollNew({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const [kind, setKind] = useState("abc"), [opts, setOpts] = useState(LETTERS.slice(0, 4)), [q, setQ] = useState(""), [right, setRight] = useState(-1), [busy, setBusy] = useState(false);
  const k = KINDS.find((x) => x.id === kind)!, own = kind === "own";
  const pick = (id: string) => { setKind(id); setOpts([...KINDS.find((x) => x.id === id)!.o]); setRight(-1); };
  const clean = opts.map((o) => o.trim()), ok = clean.filter(Boolean).length >= 2 && (!own || clean.every(Boolean) || clean.filter(Boolean).length >= 2);
  const go = async () => {
    setBusy(true);
    try {
      const list = clean.filter(Boolean), answer = right >= 0 && clean[right] ? clean.slice(0, right).filter(Boolean).length : -1;
      try { sessionStorage.setItem(pollKey(roomId), String(answer)); } catch { /* وضع خاصّ */ }
      await createPoll(roomId, q.trim() || k.q, list);
      onClose();
    } catch { toast.error("لم يُطلق الاستطلاع. أعد المحاولة."); setBusy(false); }
  };
  return (
    <RoomModal title="استطلاع" onClose={onClose} foot={<button type="button" className="q-btn q-primary" disabled={!ok || busy} onClick={() => void go()}><Glyph name="poll" />أطلق الاستطلاع</button>}>
      <div className="q-pk" role="radiogroup" aria-label="شكل الجواب">
        {KINDS.map((x) => <button key={x.id} type="button" role="radio" aria-checked={kind === x.id} onClick={() => pick(x.id)}><strong>{x.t}</strong>{x.d}</button>)}
      </div>
      <label className="q-fld"><span>السؤال (اختياري)</span><input value={q} maxLength={160} onChange={(e) => setQ(e.target.value)} placeholder={own ? "مثال: أيّ طريقة نستعمل؟" : "اتركه فارغاً إن كان على السبورة"} /></label>
      <div className="q-po">
        <span>{own ? "الخيارات" : "الجواب الصحيح (اختياري)"}</span>
        <div data-own={own || undefined}>
          {opts.map((o, i) => (
            <div key={i}>
              {own && <input value={o} maxLength={60} aria-label={`الخيار ${i + 1}`} placeholder={`الخيار ${i + 1}`} onChange={(e) => setOpts((l) => l.map((x, j) => (j === i ? e.target.value : x)))} />}
              <button type="button" aria-pressed={right === i} aria-label={`الجواب الصحيح: ${o || i + 1}`} title="الجواب الصحيح" onClick={() => setRight((r) => (r === i ? -1 : i))}>{own ? <Glyph name="check" size={19} /> : o}</button>
            </div>
          ))}
          {kind === "abc" && <span className="q-po-n"><button type="button" aria-label="خيار أقلّ" disabled={opts.length < 3} onClick={() => { setOpts((l) => l.slice(0, -1)); setRight(-1); }}><Glyph name="minus" size={18} /></button><button type="button" aria-label="خيار أكثر" disabled={opts.length > 4} onClick={() => setOpts((l) => LETTERS.slice(0, l.length + 1))}><Glyph name="plus" size={18} /></button></span>}
          {own && opts.length < 5 && <button type="button" className="q-btn q-soft" onClick={() => setOpts((l) => [...l, ""])}><Glyph name="plus" size={18} />خيار آخر</button>}
        </div>
        <p>{own ? "علامة الصحّ بجانب الخيار تحدّد الجواب الصحيح. " : ""}لا يراه التلاميذ حتى تعرض النتيجة.</p>
      </div>
    </RoomModal>
  );
}
