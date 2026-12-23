"use client";

import { type ReactNode, type RefObject } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";
import { toChalk } from "@/features/whiteboard/night";
import { cardLook } from "@/features/whiteboard/rich";

/* ════════════════════════════════════════════════════════════
   شريط الكتابة

   يحلّ محلّ حافّة الطباشير ما دام الأستاذ يكتب: ما يخصّ الكتابة وحدها،
   ولا شيء غيره. وعلى الهاتف تنزل خانة الكتابة إليه، فوق لوحة المفاتيح
   وبخطّ يُقرأ، والسبورة فوقه تُظهر ما يُكتب حرفاً بحرف.
   ════════════════════════════════════════════════════════════ */

export interface TypingArea {
  ref: RefObject<HTMLTextAreaElement | null>;
  value: string;
  placeholder: string;
  dir: "rtl" | "ltr";
  onChange: (v: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onBlur: () => void;
}
export interface TypingBarProps {
  kind: "text" | "note" | "cell";
  /** خانة الكتابة هنا (هاتف) أو في مكانها على اللوح */
  area?: TypingArea;
  title: string;
  onDone: () => void;
  onSize?: (d: 1 | -1) => void;
  colors?: { value: string; now: string; pick: (c: string) => void; list: string[] };
  cards?: { now: number; list: { bg: string }[]; pick: (i: number) => void };
  cell?: {
    onPrev?: () => void; onNext?: () => void;
    onRow?: () => void; onCol?: () => void; delRow?: () => void; delCol?: () => void;
  };
}

function B({ children, onClick, label, off }: { children: ReactNode; onClick?: () => void; label?: string; off?: boolean }) {
  return <button type="button" className="bz-ty-b" disabled={off || !onClick} aria-label={label} title={label} onClick={onClick}>{children}</button>;
}

export function TypingBar(p: TypingBarProps) {
  const c = p.cell;
  return (
    /* الضغط على الأزرار لا يسحب التركيز من الكتابة، فلا تُغلق لوحة المفاتيح */
    <div className="bz-tray bz-ty" role="toolbar" aria-label="أدوات الكتابة" onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("textarea")) e.preventDefault(); }}>
      {p.area && (
        <div className="bz-ty-in">
          <textarea
            ref={p.area.ref} value={p.area.value} rows={2} dir={p.area.dir} placeholder={p.area.placeholder} aria-label={p.title}
            enterKeyHint={p.kind === "cell" ? "next" : "enter"}
            onChange={(e) => p.area!.onChange(e.target.value)} onKeyDown={p.area.onKeyDown} onBlur={p.area.onBlur}
          />
          <button type="button" className="q-btn q-primary" onClick={p.onDone}>تمّ</button>
        </div>
      )}
      <div className="bz-ty-row">
        {!p.area && <strong>{p.title}</strong>}
        {c && (
          <>
            <B onClick={c.onPrev} label="الخانة السابقة"><Glyph name="chevR" /></B>
            <B onClick={c.onNext} label="الخانة التالية"><Glyph name="chevL" /></B>
            <i className="bz-tr-sep" aria-hidden="true" />
            <B onClick={c.onRow}><Glyph name="plus" size={17} />سطر</B>
            <B onClick={c.onCol}><Glyph name="plus" size={17} />عمود</B>
            <B onClick={c.delRow}>حذف السطر</B>
            <B onClick={c.delCol}>حذف العمود</B>
          </>
        )}
        {p.cards && (
          <div className="bz-ty-cards" role="group" aria-label="نوع البطاقة">
            {p.cards.list.map((k, i) => {
              const l = cardLook(k.bg);
              return <button key={k.bg} type="button" aria-pressed={p.cards!.now === i} style={{ background: l.bg, color: l.ink, borderColor: l.bar }} onClick={() => p.cards!.pick(i)}>{l.label}</button>;
            })}
          </div>
        )}
        {p.colors?.list.map((v) => (
          <button key={v} type="button" className="bz-chalk" aria-label="لون الكتابة" aria-pressed={p.colors!.now === v} onClick={() => p.colors!.pick(v)}><i style={{ background: toChalk(v) }} /></button>
        ))}
        {p.onSize && (
          <>
            <B onClick={() => p.onSize!(-1)} label="كتابة أصغر"><b style={{ fontSize: 14 }}>أ</b><span aria-hidden="true">−</span></B>
            <B onClick={() => p.onSize!(1)} label="كتابة أكبر"><b style={{ fontSize: 20 }}>أ</b><span aria-hidden="true">+</span></B>
          </>
        )}
        {!p.area && <button type="button" className="q-btn q-primary" onClick={p.onDone}>تمّ</button>}
      </div>
    </div>
  );
}
