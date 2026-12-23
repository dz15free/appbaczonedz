"use client";

import { shortName } from "@/features/rooms/qism/short-name";
import { useEffect, useState } from "react";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { Glyph } from "@/features/rooms/qism/glyph";
import { useAdvice, type HalqaWay, type QismState } from "@/features/rooms/qism/use-qism";
import type { PresenceMember } from "@/features/rooms/use-presence";
import type { RaisedHand } from "@/features/rooms/rooms";

/* ════════════════════════════════════════════════════════════
   الجلسة — السبورة تُطوى ويجلس الجميع في حلقة

   ثلاث طرق: بالدور (الكلمة تنتقل وحدها)، نقاش مفتوح، أو نصائح مكتوبة
   تبقى على الطاولة.
   ════════════════════════════════════════════════════════════ */

const WAYS: { id: HalqaWay; t: string; d: string }[] = [
  { id: "turn", t: "بالدور", d: "لكلّ واحد دقيقة ونصف، ثمّ تنتقل الكلمة إلى من بعده." },
  { id: "free", t: "نقاش مفتوح", d: "كلّ الميكروفونات متاحة. يتكلّم من يريد." },
  { id: "advice", t: "نصائح", d: "كلّ واحد يكتب نصيحة قصيرة فتظهر على الطاولة." },
];
const QUESTIONS = ["ما أهمّ شيء فهمته اليوم؟", "ما النقطة التي بقيت غامضة؟", "كيف تنظّم مراجعتك هذا الأسبوع؟", "ما الخطأ الذي لن نكرّره في الامتحان؟"];
export const TURN_SEC = 90;

export function HalqaSetup({ onOpen }: { onOpen: (q: string, way: HalqaWay) => void }) {
  const [q, setQ] = useState(QUESTIONS[0]);
  const [way, setWay] = useState<HalqaWay>("turn");
  return (
    <form className="q-form" onSubmit={(e) => { e.preventDefault(); onOpen(q.trim(), way); }}>
      <label><span>موضوع الجلسة</span><input value={q} maxLength={140} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="q-chips">{QUESTIONS.map((x) => <button key={x} type="button" aria-pressed={q === x} onClick={() => setQ(x)}>{x}</button>)}</div>
      <fieldset className="q-ways">
        <legend>طريقة الكلام</legend>
        {WAYS.map((w) => (
          <label key={w.id} data-on={way === w.id || undefined}>
            <input type="radio" name="way" checked={way === w.id} onChange={() => setWay(w.id)} />
            <span><strong>{w.t}</strong>{w.d}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className="q-btn q-primary" disabled={!q.trim()}><Glyph name="ring" />افتح الجلسة</button>
    </form>
  );
}

export function Halqa({
  roomId, halqa, members, hands, mics, speaking, myUid, isHost, ownerId, onNext, onGive, onEnd,
}: {
  roomId: string;
  halqa: NonNullable<QismState["halqa"]>;
  members: PresenceMember[];
  hands: RaisedHand[];
  mics: Record<string, { on: boolean; allowed: boolean }>;
  speaking: Record<string, boolean>;
  myUid: string;
  isHost: boolean;
  ownerId: string;
  onNext: () => void;
  onGive: (uid: string) => void;
  onEnd: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const { list: advice, add, del } = useAdvice(roomId, myUid, halqa.way === "advice");
  const [mine, setMine] = useState("");
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (halqa.way !== "turn") return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [halqa.way]);

  const sec = halqa.sec ?? TURN_SEC;
  const left = halqa.turnAt ? Math.max(0, Math.ceil(sec - (now - halqa.turnAt) / 1000)) : sec;
  /* المنظّم وحده ينقل الدور عند انتهاء الوقت، فلا يكتب جهازان معاً */
  const over = halqa.way === "turn" && !!halqa.turnAt && left === 0;
  useEffect(() => { if (over && isHost) onNext(); }, [over, isHost, onNext]);

  const seats = members.slice(0, 14);
  const extra = members.length - seats.length;
  const who = members.find((m) => m.uid === halqa.turn);
  const handSet = new Set(hands.map((h) => h.uid));

  return (
    <section className="q-halqa" aria-label="الجلسة">
      <div className="q-hq-light" aria-hidden="true" />
      <div className="q-hq-ring">
        <div className="q-hq-table">
          <h2>{halqa.q}</h2>
          {halqa.way === "turn" && who && <p>{who.uid === myUid ? "الكلمة لك" : `الكلمة عند ${shortName(who.name)}`} <b dir="ltr">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b></p>}
          {halqa.way === "free" && <p>الكلام مفتوح للجميع</p>}
          {halqa.way === "advice" && <p>{advice.length === 0 ? "اكتب أوّل نصيحة" : `${advice.length} نصائح على الطاولة`}</p>}
        </div>
        {seats.map((m, i) => {
          const a = (i / seats.length) * Math.PI * 2 - Math.PI / 2;
          const on = halqa.turn === m.uid && halqa.way === "turn";
          return (
            <button
              key={m.uid}
              type="button"
              className="q-hq-seat"
              data-on={on || undefined}
              data-loud={speaking[m.uid] || undefined}
              style={{ left: `${50 + 42 * Math.cos(a)}%`, top: `${50 + 41 * Math.sin(a)}%` }}
              disabled={!isHost || halqa.way !== "turn"}
              onClick={() => onGive(m.uid)}
              aria-label={isHost && halqa.way === "turn" ? `أعط الكلمة إلى ${m.name}` : m.name}
            >
              <span><LiveAvatar uid={m.uid} name={m.name} size="lg" />{handSet.has(m.uid) && <b className="q-desk-hand"><Glyph name="hand" size={15} /></b>}</span>
              <em>{m.uid === myUid ? "أنت" : shortName(m.name)}{m.uid === ownerId ? " ★" : ""}{mics[m.uid]?.on ? <Glyph name="mic" size={13} /> : null}</em>
            </button>
          );
        })}
      </div>
      {extra > 0 && <p className="q-hq-extra">و{extra} آخرون يستمعون</p>}
      {halqa.way === "advice" && (
        <div className="q-hq-advice">
          <ul>{advice.slice(-8).map((x) => (
            <li key={x.id}>{x.t}{(isHost || x.uid === myUid) && <button type="button" onClick={() => del(x.id)} aria-label="حذف النصيحة"><Glyph name="x" size={14} /></button>}</li>
          ))}</ul>
          <form onSubmit={(e) => { e.preventDefault(); if (!mine.trim()) return; add(mine).then(() => { setMine(""); setErr(false); }).catch(() => setErr(true)); }}>
            <input value={mine} maxLength={140} placeholder="نصيحتي لزملائي…" aria-label="نصيحتك" onChange={(e) => setMine(e.target.value)} />
            <button type="submit" className="q-btn q-amber" disabled={!mine.trim()}>أضفها</button>
          </form>
          {err && <p role="alert">لم تُرسل النصيحة. أعد المحاولة.</p>}
        </div>
      )}
      {isHost && (
        <div className="q-hq-host">
          {halqa.way === "turn" && <button type="button" className="q-btn q-amber" onClick={onNext}>الكلمة لمن بعده</button>}
          <button type="button" className="q-btn q-ghost" onClick={onEnd}>العودة إلى السبورة</button>
        </div>
      )}
    </section>
  );
}
