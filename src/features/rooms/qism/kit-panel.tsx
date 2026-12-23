"use client";

import { useMemo, useState } from "react";
import { Glyph } from "@/features/rooms/qism/glyph";
import { KITS, kitForSubject, type KitItem } from "@/features/rooms/qism/kits";
import type { KitShape } from "@/features/whiteboard/night";

export function KitPanel({ subject, onInsert, onEquation, onClose }: {
  subject?: string | null;
  onInsert: (s: KitShape[]) => void;
  onEquation: () => void;
  onClose: () => void;
}) {
  const [k, setK] = useState(() => kitForSubject(subject));
  const [open, setOpen] = useState<KitItem | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const kit = KITS[k];
  /* مادّة الغرفة أوّلاً، والبقيّة بترتيبها */
  const order = useMemo(() => {
    const first = kitForSubject(subject);
    return [first, ...KITS.map((_, i) => i).filter((i) => i !== first)];
  }, [subject]);

  const put = (item: KitItem, v: Record<string, string>) => {
    const s = item.build(v);
    if (!s || s.length === 0) { setErr("لم نفهم ما كُتب. تحقّق منه ثمّ أعد المحاولة."); return; }
    onInsert(s);
    setOpen(null);
    setErr("");
  };

  return (
    <aside className="q-kit" aria-label="حقيبة المادّة">
      <header>
        <strong>حقيبة المادّة</strong>
        <button type="button" className="q-x" onClick={onClose} aria-label="إغلاق الحقيبة"><Glyph name="x" /></button>
      </header>
      {open ? (
        <form
          className="q-kit-form"
          onSubmit={(e) => { e.preventDefault(); put(open, vals); }}
        >
          <button type="button" className="q-link" onClick={() => { setOpen(null); setErr(""); }}>رجوع إلى الحقيبة</button>
          <b>{open.t}</b>
          {open.fields!.map((f) => (
            <label key={f.k}>
              <span>{f.label}</span>
              {f.area
                ? <textarea rows={5} value={vals[f.k] ?? ""} dir="auto" onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} />
                : <input value={vals[f.k] ?? ""} dir={f.ltr ? "ltr" : "auto"} autoComplete="off" spellCheck={false} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} />}
            </label>
          ))}
          {err && <p role="alert">{err}</p>}
          <button type="submit" className="q-btn q-primary">إضافة إلى السبورة</button>
        </form>
      ) : (
        <>
          <div className="q-kit-tabs" role="group" aria-label="المادّة">
            {order.map((i) => (
              <button key={KITS[i].id} type="button" aria-pressed={i === k} onClick={() => setK(i)}>{KITS[i].name}</button>
            ))}
          </div>
          <div className="q-kit-items">
            {kit.items.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => {
                  if (!x.fields) { put(x, {}); return; }
                  setVals(Object.fromEntries(x.fields.map((f) => [f.k, f.value])));
                  setOpen(x);
                }}
              >
                <span dir="ltr">{x.g}</span>{x.t}
              </button>
            ))}
          </div>
          <button type="button" className="q-btn q-soft" onClick={onEquation}><Glyph name="fx" />معادلة جديدة</button>
        </>
      )}
    </aside>
  );
}
