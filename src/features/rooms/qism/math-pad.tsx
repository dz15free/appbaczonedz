"use client";

import { useState, type RefObject } from "react";
import { MathView, type MathFieldApi } from "@/features/rooms/qism/math-field";
import { PADS, padFor } from "@/features/rooms/qism/laws";
import { Glyph } from "@/features/rooms/qism/glyph";

const NUMS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "+", "-", "×", "/", "=", "(", ")", ",", "x", "y"];
const ABC = "abcdefghijklmnopqrstuvwxyz";

/** ما يظهر على الزرّ: `□` خانة فارغة */
const face = (t: string) => t.replace(/□/g, "");

/** لوحة مفاتيح المعادلات. الأزرار لا تسرق التركيز من الخانة. */
export function MathPad({ field, subject, pad, onPad }: { field: RefObject<MathFieldApi | null>; subject?: string | null; pad: string; onPad: (id: string) => void }) {
  const [up, setUp] = useState(false);
  const mine = padFor(subject);
  /* فيزياء الجزائر فيها الكيمياء، فتبويبها التالي مباشرة */
  const rank = (id: string) => (id === mine ? 0 : (mine === "phys" && id === "chem") || (mine === "chem" && id === "phys") ? 1 : 2);
  const order = [...PADS].sort((a, b) => rank(a.id) - rank(b.id));
  const cur = PADS.find((p) => p.id === pad);
  const hold = (e: React.PointerEvent) => e.preventDefault();
  const f = () => field.current;

  return (
    <div className="q-mp" onPointerDown={hold}>
      <div className="q-mp-tabs" role="group" aria-label="لوحة المادّة">
        {order.slice(0, 1).map((p) => <button key={p.id} type="button" aria-pressed={p.id === pad} onClick={() => onPad(p.id)}>{p.name}</button>)}
        <button type="button" aria-pressed={pad === "abc"} onClick={() => onPad("abc")}>حروف</button>
        {order.slice(1).map((p) => <button key={p.id} type="button" aria-pressed={p.id === pad} onClick={() => onPad(p.id)}>{p.name}</button>)}
      </div>
      <div className="q-mp-keys" dir="ltr" data-abc={pad === "abc" || undefined}>
        {pad === "abc" ? (
          <>
            {[...ABC].map((c) => { const s = up ? c.toUpperCase() : c; return <button key={c} type="button" onClick={() => f()?.type(s)}>{s}</button>; })}
            <button type="button" aria-pressed={up} aria-label="حروف كبيرة" onClick={() => setUp((o) => !o)}>⇧</button>
            <button type="button" className="q-mp-w" onClick={() => f()?.keyboard()}>كتابة عربية</button>
          </>
        ) : cur?.keys.map((k) => (
          <button key={k.k} type="button" className={k.wide ? "q-mp-w" : undefined} aria-label={k.say ?? k.k} title={k.say} onClick={() => f()?.put(k.put ?? k.k)}>
            <MathView slots tex={face(k.k)} size={18} max={k.wide ? 92 : 44} />
          </button>
        ))}
      </div>
      <div className="q-mp-nums" dir="ltr">
        {NUMS.map((n) => <button key={n} type="button" onClick={() => f()?.type(n)}>{n === "-" ? "−" : n === "/" ? "a/b" : n}</button>)}
      </div>
      <div className="q-mp-nav" dir="ltr">
        <button type="button" onClick={() => f()?.move(-1)} aria-label="إلى اليسار"><Glyph name="chevL" /></button>
        <button type="button" onClick={() => f()?.move(1)} aria-label="إلى اليمين"><Glyph name="chevR" /></button>
        <button type="button" className="q-mp-next" onClick={() => f()?.next()}>الخانة التالية</button>
        <button type="button" onClick={() => f()?.clear()}>مسح</button>
        <button type="button" onClick={() => f()?.back()} aria-label="حذف"><Glyph name="del" /></button>
      </div>
    </div>
  );
}
