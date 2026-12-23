"use client";

import { useMemo, useState } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";
import { KitView } from "@/features/rooms/qism/kit-view";
import { KITS, TABLE, kitForSubject, type KitItem } from "@/features/rooms/qism/kits";
import type { KitShape } from "@/features/whiteboard/night";

const defaults = (x: KitItem) => Object.fromEntries((x.fields ?? []).map((f) => [f.k, f.value]));

export function KitPanel({ subject, start, onInsert, onEquation, onCurve, onCard, onClose }: {
  subject?: string | null;
  /** يفتح نموذج هذا الرسم مباشرة */
  start?: string;
  onInsert: (s: KitShape[]) => void;
  onEquation: () => void;
  onCurve: () => void;
  onCard: () => void;
  onClose: () => void;
}) {
  const [k, setK] = useState(() => kitForSubject(subject));
  const first0 = () => (start ? KITS[kitForSubject(subject)].items.find((x) => x.id === start && x.fields) ?? null : null);
  const [open, setOpen] = useState<KitItem | null>(first0);
  const [vals, setVals] = useState<Record<string, string>>(() => { const x = first0(); return x ? defaults(x) : {}; });
  const kit = KITS[k];
  /* مادّة الغرفة أوّلاً، والبقيّة بترتيبها */
  const order = useMemo(() => {
    const first = kitForSubject(subject);
    return [first, ...KITS.map((_, i) => i).filter((i) => i !== first)];
  }, [subject]);
  const faces = useMemo(() => kit.items.map((x) => x.build(defaults(x))), [kit]);
  const made = useMemo(() => (open ? open.build(vals) : null), [open, vals]);
  const hasMath = ["math", "physics", "chem", "svt", "eco", "tech"].includes(kit.id);

  return (
    <aside className="q-kit" aria-label="حقيبة المادّة">
      <header>
        <strong>{open ? open.t : "حقيبة المادّة"}</strong>
        <button type="button" className="q-x" onClick={open ? () => setOpen(null) : onClose} aria-label={open ? "رجوع إلى الحقيبة" : "إغلاق الحقيبة"}><Glyph name="x" /></button>
      </header>
      {open ? (
        <form className="q-kit-form" onSubmit={(e) => { e.preventDefault(); if (made?.length) { onInsert(made); setOpen(null); } }}>
          <div className="q-curve-view">
            <KitView shapes={made} crop />
            {!made?.length && <p>لم نفهم ما كُتب. راجع المثال في الخانة.</p>}
          </div>
          {open.fields!.map((f) => (
            <label key={f.k}>
              <span>{f.label}</span>
              {f.area
                ? <textarea rows={5} value={vals[f.k] ?? ""} dir="auto" onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} />
                : <input value={vals[f.k] ?? ""} dir={f.ltr ? "ltr" : "auto"} autoComplete="off" spellCheck={false} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} />}
            </label>
          ))}
          <button type="submit" className="q-btn q-primary" disabled={!made?.length}>إضافة إلى السبورة</button>
          <button type="button" className="q-btn" onClick={() => setOpen(null)}>رجوع إلى الحقيبة</button>
        </form>
      ) : (
        <>
          <label className="q-kit-sub">
            <span>المادّة</span>
            <select value={k} onChange={(e) => setK(Number(e.target.value))}>
              {order.map((i) => <option key={KITS[i].id} value={i}>{KITS[i].name}</option>)}
            </select>
          </label>
          {hasMath && (
            <div className="q-kit-top">
              <button type="button" className="q-btn q-soft" onClick={onEquation}><Glyph name="fx" />معادلة</button>
              <button type="button" className="q-btn q-soft" onClick={onCurve}><Glyph name="graph" />منحنى</button>
            </div>
          )}
          <div className="q-kit-top">
            <button type="button" className="q-btn q-soft" onClick={() => { const s = TABLE.build({}); if (s) onInsert(s); }}><Glyph name="table" />جدول</button>
            <button type="button" className="q-btn q-soft" onClick={onCard}><Glyph name="note" />بطاقة</button>
          </div>
          <div className="q-kit-items">
            {kit.items.filter((x) => !(x.curve && hasMath) && x !== TABLE).map((x) => (
              <button
                key={x.id} type="button"
                onClick={() => {
                  if (x.curve) { onCurve(); return; }
                  if (x.fields) { setVals(defaults(x)); setOpen(x); return; }
                  const s = x.build({});
                  if (s) onInsert(s);
                }}
              >
                <KitView shapes={faces[kit.items.indexOf(x)]} crop />
                <span>{x.t}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </aside>
  );
}
