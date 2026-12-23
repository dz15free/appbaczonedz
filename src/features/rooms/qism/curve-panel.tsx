"use client";

import { useMemo, useRef, useState } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";
import { MathField, MathView, type MathFieldApi } from "@/features/rooms/qism/math-field";
import { MathPad } from "@/features/rooms/qism/math-pad";
import { KitView } from "@/features/rooms/qism/kit-view";
import { plotCurve } from "@/features/rooms/qism/kits";
import { padFor } from "@/features/rooms/qism/laws";
import { compileFn } from "@/features/rooms/qism/plain-math";
import { toPlain } from "@/features/whiteboard/math-tree";
import type { KitShape } from "@/features/whiteboard/night";

const USUAL: Record<string, [string, string][]> = {
  math: [["x^{2}", "x^{2}"], ["\\frac{1}{x}", "\\frac{1}{x}"], ["\\sqrt{x}", "\\sqrt{x}"], ["\\ln x", "\\ln (x)"], ["e^{x}", "e^{x}"], ["\\sin x", "\\sin (x)"], ["\\frac{2x+1}{x-1}", "\\frac{2x+1}{x-1}"], ["xe^{-x}", "xe^{-x}"]],
  phys: [["E(1-e^{-t/τ})", "6(1-e^{-t})"], ["N_{0}e^{-λt}", "8e^{-0,5t}"], ["-\\frac{1}{2}gt^{2}+v_{0}t", "-5t^{2}+10t"], ["A\\cos ωt", "3\\cos (2t)"], ["at+b", "2t+1"]],
};

const num = (s: string, d: number) => { const v = parseFloat(s.replace(",", ".").replace("−", "-")); return Number.isFinite(v) ? v : d; };

/** المنحنى يُرسم أمامك وأنت تكتب، ثمّ يُضاف كما تراه */
export function CurvePanel({ subject, initial, onInsert }: { subject?: string | null; initial?: string; onInsert: (s: KitShape[]) => void }) {
  const phys = padFor(subject) !== "math";
  const [f, setF] = useState("");
  const [g, setG] = useState("");
  const [two, setTwo] = useState(false);
  const [which, setWhich] = useState<"f" | "g">("f");
  const [pad, setPad] = useState(() => (phys ? "phys" : "math"));
  const [v, setV] = useState(phys ? { a: "0", b: "6", tan: "", c: "", d: "" } : { a: "-6", b: "6", tan: "", c: "", d: "" });
  const [norm, setNorm] = useState(!phys);
  const [open, setOpen] = useState(false);
  const ff = useRef<MathFieldApi>(null), gg = useRef<MathFieldApi>(null);

  /* t في الفيزياء هي x في الرياضيات */
  const time = /(^|[^a-z])t([^a-z]|$)/i.test(f.replace(/tan/g, "")) && !/x/.test(f.replace(/exp/g, ""));
  const ok = !!compileFn(time ? f.replace(/[a-z]+/gi, (w) => (w === "t" ? "x" : w)) : f);
  const shapes = useMemo(() => plotCurve({
    f, g: two ? g : "", time, from: num(v.a, -6), to: num(v.b, 6), norm,
    tan: v.tan.trim() ? num(v.tan, 0) : null, area: v.c.trim() && v.d.trim() ? [num(v.c, 0), num(v.d, 1)] : null,
  }), [f, g, two, time, v, norm]);
  const input = (k: keyof typeof v, label: string) => (
    <label><span>{label}</span><input dir="ltr" inputMode="text" autoComplete="off" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  );

  return (
    <div className="q-eq q-curve">
      <div className="q-curve-view">
        <KitView shapes={shapes} crop className="q-kv" />
        {!shapes && <p>{f ? (ok ? "الدالّة غير معرّفة في هذا المجال." : "أكمل كتابة الدالّة ليظهر منحناها.") : "اكتب الدالّة فيظهر منحناها هنا."}</p>}
      </div>
      <div className="q-chips q-chips-m" dir="ltr">
        {USUAL[phys ? "phys" : "math"].map(([k, t]) => <button key={k} type="button" aria-label={t} onClick={() => ff.current?.set(t)}><MathView tex={k} size={16} max={140} /></button>)}
      </div>
      <div className="q-fn" dir="ltr"><b>{time ? "f(t) =" : "f(x) ="}</b><MathField ref={ff} compact label="الدالّة f" autoFocus initial={initial ? initial : phys ? "6(1-e^{-t})" : "\\frac{2x+1}{x-1}"} onChange={(_, r) => setF(toPlain(r))} onFocus={() => setWhich("f")} /></div>
      {two && <div className="q-fn" dir="ltr"><b>{time ? "g(t) =" : "g(x) ="}</b><MathField ref={gg} compact label="الدالّة g" initial="x" onChange={(_, r) => setG(toPlain(r))} onFocus={() => setWhich("g")} /></div>}
      <div className="q-rng">{input("a", "من")}{input("b", "إلى")}</div>
      <button type="button" className="q-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "إخفاء الخيارات" : "مماس، مساحة، دالّة ثانية"}</button>
      {open && (
        <div className="q-curve-more">
          <div className="q-rng">{input("tan", "مماس عند")}{input("c", "مساحة من")}{input("d", "إلى")}</div>
          <label className="q-ck"><input type="checkbox" checked={two} onChange={(e) => setTwo(e.target.checked)} />دالّة ثانية على المعلم نفسه</label>
          <label className="q-ck"><input type="checkbox" checked={norm} onChange={(e) => setNorm(e.target.checked)} />معلم متعامد ومتجانس (وحدة واحدة للمحورين)</label>
        </div>
      )}
      <MathPad field={which === "g" && two ? gg : ff} subject={subject} pad={pad} onPad={setPad} />
      <div className="q-eq-foot">
        <button type="button" className="q-btn q-primary" disabled={!shapes} onClick={() => shapes && onInsert(shapes)}><Glyph name="graph" />إضافة المنحنى إلى السبورة</button>
      </div>
    </div>
  );
}
