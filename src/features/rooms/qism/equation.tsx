"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { authHeader } from "@/lib/firebase/auth-header";
import { Glyph } from "@/features/rooms/qism/glyph";
import { MathField, MathView, type MathFieldApi } from "@/features/rooms/qism/math-field";
import { MathPad } from "@/features/rooms/qism/math-pad";
import { LAWS, LAW_NAMES, lawsFor, padFor } from "@/features/rooms/qism/laws";
import { compileFn } from "@/features/rooms/qism/plain-math";
import { toPlain, type Row } from "@/features/whiteboard/math-tree";

type Way = "type" | "laws" | "hand";

export function EquationBuilder({ subject, initial, onPut, onCurve, onClose }: {
  subject?: string | null;
  /** معادلة من السبورة تُعدَّل */
  initial?: string;
  onPut: (tex: string) => void;
  onCurve: (fn: string) => void;
  onClose: () => void;
}) {
  const [way, setWay] = useState<Way>("type");
  const [pad, setPad] = useState(() => padFor(subject));
  const [tex, setTex] = useState(initial ?? "");
  const [fn, setFn] = useState("");
  const [set, setSet] = useState(() => lawsFor(subject));
  const field = useRef<MathFieldApi>(null);
  const chem = pad === "chem" || pad === "svt";

  const onChange = (t: string, row: Row) => {
    setTex(t);
    const p = toPlain(row);
    /* ‎f(x) = …‎ أو عبارة فيها x وحدها: يمكن رسم منحناها */
    const named = /^\s*[a-zA-Z]\s*(\(x\))?\s*=/.test(p);
    const body = named ? p.slice(p.indexOf("=") + 1) : p;
    setFn(!p.includes("?") && /x/.test(body.replace(/exp/g, "")) && compileFn(body) ? (named ? t.slice(t.indexOf("=") + 1) : t) : "");
  };
  const load = (t: string) => { setWay("type"); window.setTimeout(() => field.current?.set(t), 0); };
  const groups = [...new Set(LAWS[set].map((l) => l.g))];
  const ready = !!tex.trim();
  const add = () => { if (ready) { onPut(tex); if (!initial) field.current?.clear(); } };

  return (
    <div className="q-eq">
      <div className="q-seg" role="group" aria-label="طريقة الكتابة">
        <button type="button" aria-pressed={way === "type"} onClick={() => setWay("type")}>اكتبها</button>
        <button type="button" aria-pressed={way === "laws"} onClick={() => setWay("laws")}>قوانين جاهزة</button>
        <button type="button" aria-pressed={way === "hand"} onClick={() => setWay("hand")}>بخطّ يدك</button>
      </div>

      <div className="q-eq-type" hidden={way !== "type"}>
        <MathField ref={field} initial={initial ?? ""} chem={chem} label="المعادلة" autoFocus onChange={onChange} onEnter={add} />
        <p className="q-eq-hint">{ready ? "المس أيّ جزء منها لتعدّله." : "اضغط شكلاً ثمّ املأ خاناته، أو اكتب مباشرة من لوحة المفاتيح."}</p>
        <MathPad field={field} subject={subject} pad={pad} onPad={setPad} />
      </div>

      {way === "laws" && (
        <div className="q-laws">
          <div className="q-chips" role="group" aria-label="المادّة">
            {Object.keys(LAWS).map((i) => <button key={i} type="button" aria-pressed={i === set} onClick={() => setSet(i)}>{LAW_NAMES[i]}</button>)}
          </div>
          {groups.map((g) => (
            <section key={g}>
              <h3>{g}</h3>
              {LAWS[set].filter((l) => l.g === g).map((l) => (
                <div key={l.t + l.e} className="q-law">
                  <button type="button" onClick={() => onPut(l.e)}><span>{l.t}</span><MathView tex={l.e} size={19} /></button>
                  <button type="button" className="q-law-ed" onClick={() => load(l.e)} aria-label={`تعديل: ${l.t}`}><Glyph name="pen" size={18} /></button>
                </div>
              ))}
            </section>
          ))}
          <p className="q-eq-hint">الضغط على القانون يضيفه إلى السبورة. القلم يفتحه لتعدّله قبل ذلك.</p>
        </div>
      )}

      {way === "hand" && <HandPad onTex={load} />}

      {way === "type" && (
        <div className="q-eq-foot">
          <button type="button" className="q-btn q-primary" disabled={!ready} onClick={add}><Glyph name="check" />{initial ? "حفظ التعديل" : "إضافة إلى السبورة"}</button>
          {fn && !initial && <button type="button" className="q-btn q-soft" onClick={() => onCurve(fn)}><Glyph name="graph" />منحناها</button>}
          {initial && <button type="button" className="q-btn" onClick={onClose}>إلغاء</button>}
        </div>
      )}
    </div>
  );
}

/** الكتابة بالإصبع أو القلم ثمّ تحويلها إلى معادلة */
function HandPad({ onTex }: { onTex: (tex: string) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<{ x: number; y: number }[][]>([]);
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState(false);

  const render = (cx: CanvasRenderingContext2D, k: number, color: string) => {
    cx.strokeStyle = color; cx.lineWidth = 3.4 * k; cx.lineCap = "round"; cx.lineJoin = "round";
    for (const s of strokes.current) {
      cx.beginPath();
      s.forEach((p, i) => (i ? cx.lineTo(p.x * k, p.y * k) : cx.moveTo(p.x * k, p.y * k)));
      if (s.length === 1) cx.lineTo(s[0].x * k + 0.1, s[0].y * k);
      cx.stroke();
    }
  };
  const paint = () => {
    const c = cv.current, cx = c?.getContext("2d");
    if (!c || !cx) return;
    const d = window.devicePixelRatio || 1;
    c.width = c.clientWidth * d; c.height = c.clientHeight * d;
    render(cx, d, "#F4F5FF");
  };
  useEffect(paint, []);
  const at = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const convert = async () => {
    const pts = strokes.current.flat();
    if (!pts.length || busy) return;
    const x0 = Math.min(...pts.map((p) => p.x)) - 14, y0 = Math.min(...pts.map((p) => p.y)) - 14;
    const w = Math.max(...pts.map((p) => p.x)) + 14 - x0, h = Math.max(...pts.map((p) => p.y)) + 14 - y0;
    const c = document.createElement("canvas");
    c.width = w * 2; c.height = h * 2;
    const cx = c.getContext("2d");
    if (!cx) return;
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height);
    cx.translate(-x0 * 2, -y0 * 2);
    render(cx, 2, "#111827");
    setBusy(true);
    try {
      const r = await fetch("/api/ocr-math", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ image: c.toDataURL("image/png") }) });
      const j = (await r.json()) as { latex?: string; error?: string };
      if (!r.ok || !j.latex) { toast.error(j.error ?? "لم نتعرّف على المعادلة. اكتبها أوضح ثمّ أعد المحاولة."); return; }
      onTex(j.latex.trim());
    } catch { toast.error("تعذّر الاتّصال. أعد المحاولة."); } finally { setBusy(false); }
  };

  return (
    <div className="q-hand">
      <canvas
        ref={cv} role="img" aria-label="مساحة الكتابة باليد"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); strokes.current.push([at(e)]); paint(); }}
        onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; strokes.current[strokes.current.length - 1]?.push(at(e)); paint(); }}
        onPointerUp={() => setN(strokes.current.length)}
        onPointerCancel={() => setN(strokes.current.length)}
      />
      <p className="q-eq-hint">اكتب المعادلة هنا بإصبعك أو بالقلم، ونحوّلها إلى كتابة مرتّبة. راجعها قبل إضافتها.</p>
      <div className="q-eq-foot">
        <button type="button" className="q-btn q-primary" disabled={!n || busy} onClick={() => void convert()}>{busy ? "نقرأ ما كتبته…" : "تحويل إلى معادلة"}</button>
        <button type="button" className="q-btn" disabled={!n || busy} onClick={() => { strokes.current.pop(); setN(strokes.current.length); paint(); }}>تراجع</button>
        <button type="button" className="q-btn" disabled={!n || busy} onClick={() => { strokes.current = []; setN(0); paint(); }}>مسح</button>
      </div>
    </div>
  );
}
