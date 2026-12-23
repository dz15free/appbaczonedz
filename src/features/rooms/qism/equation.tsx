"use client";

import { useEffect, useRef, useState } from "react";
import { drawMath, measureMath } from "@/features/whiteboard/math-render";
import { Glyph } from "@/features/rooms/qism/glyph";
import { plainToTex } from "@/features/rooms/qism/plain-math";

/* المعادلة تُكتب كما في الهاتف وتُرسم فوراً بمحرّك السبورة نفسه،
   فما يظهر هنا هو ما سيظهر هناك. */

const KEYS: [string, string, number?][] = [
  ["x/y", "()/()", 4], ["√", "sqrt()", 1], ["x²", "^2"], ["xⁿ", "^()", 1], ["xₙ", "_()", 1], ["∞", "∞"], ["≤", "≤"], ["≥", "≥"], ["≠", "≠"], ["π", "π"],
  ["∫", "∫ "], ["∑", "∑ "], ["Δ", "Δ"], ["λ", "λ"], ["Ω", "Ω"], ["θ", "θ"], ["→", " → "], ["⇌", " ⇌ "], ["⇒", " ⇒ "], ["ℝ", "ℝ"], ["∈", " ∈ "], ["±", "±"],
];
const READY: { t: string; e: string; s: string[] }[] = [
  { t: "مشتقّة حاصل القسمة", e: "(u/v)' = (u'v - uv')/(v^2)", s: ["math"] },
  { t: "حلول معادلة الدرجة الثانية", e: "x = (-b ± sqrt(Δ))/(2a)", s: ["math"] },
  { t: "المميّز", e: "Δ = b^2 - 4ac", s: ["math"] },
  { t: "الحدّ العام لمتتالية هندسية", e: "U_n = U_0 × q^n", s: ["math"] },
  { t: "شحن مكثّفة", e: "u_C(t) = E(1 - e^(-t/τ))", s: ["physics"] },
  { t: "التناقص الإشعاعي", e: "N(t) = N_0 e^(-λt)", s: ["physics"] },
  { t: "القانون الثاني لنيوتن", e: "∑F = m a", s: ["physics"] },
  { t: "ثابت الحموضة", e: "K_a = ([A^-][H_3O^+])/([AH])", s: ["physics", "process-eng"] },
];

export function EquationBuilder({ subject, onPut, onClose }: { subject?: string | null; onPut: (tex: string) => void; onClose: () => void }) {
  const [v, setV] = useState("f(x) = (2x+1)/(x-1)");
  const input = useRef<HTMLInputElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);

  useEffect(() => {
    const c = cv.current;
    const cx = c?.getContext("2d");
    if (!c || !cx) return;
    const paint = () => {
      const d = window.devicePixelRatio || 1;
      const w = c.clientWidth, h = c.clientHeight;
      c.width = w * d; c.height = h * d;
      const tex = plainToTex(v.trim());
      cx.clearRect(0, 0, c.width, c.height);
      if (!tex) return;
      let px = 46 * d;
      let m = measureMath(cx, tex, px);
      while ((m.w > c.width * 0.92 || m.h > c.height * 0.86) && px > 12 * d) { px *= 0.9; m = measureMath(cx, tex, px); }
      cx.fillStyle = "#F4F5FF";
      drawMath(cx, tex, (c.width - m.w) / 2, (c.height - m.h) / 2, px);
    };
    paint();
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, [v]);

  const add = (ins: string, back = 0) => {
    const el = input.current;
    const a = el?.selectionStart ?? v.length, b = el?.selectionEnd ?? v.length;
    setV(v.slice(0, a) + ins + v.slice(b));
    requestAnimationFrame(() => { el?.focus(); const p = a + ins.length - back; el?.setSelectionRange(p, p); });
  };
  const ready = [...READY].sort((a, b) => Number(b.s.includes(subject ?? "")) - Number(a.s.includes(subject ?? "")));

  return (
    <div className="q-eq">
      <canvas ref={cv} className="q-eq-view" role="img" aria-label={`معاينة: ${v}`} />
      <label className="q-eq-l" htmlFor="q-eq-in">اكتبها بشكل عادي، وستتشكّل وحدها</label>
      <div className="q-eq-row">
        <input
          id="q-eq-in" ref={input} dir="ltr" value={v} autoComplete="off" autoCapitalize="off" spellCheck={false}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && v.trim()) onPut(plainToTex(v.trim())); }}
        />
        <button type="button" className="q-btn" onClick={() => { setV(""); input.current?.focus(); }}>مسح</button>
      </div>
      <div className="q-eq-keys" dir="ltr">
        {KEYS.map(([g, i, b]) => <button key={g} type="button" onClick={() => add(i, b)}>{g}</button>)}
      </div>
      <details className="q-eq-ready">
        <summary>قوانين جاهزة</summary>
        <div>{ready.map((r) => <button key={r.t} type="button" onClick={() => setV(r.e)}><span>{r.t}</span><code dir="ltr">{r.e}</code></button>)}</div>
      </details>
      <div className="q-eq-foot">
        <button type="button" className="q-btn q-primary" disabled={!v.trim()} onClick={() => onPut(plainToTex(v.trim()))}><Glyph name="check" />إضافة إلى السبورة</button>
        <button type="button" className="q-btn" onClick={onClose}>إلغاء</button>
      </div>
    </div>
  );
}
