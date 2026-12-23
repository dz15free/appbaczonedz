"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { layoutRow, type RowBox } from "@/features/whiteboard/math-render";
import { BIG, FUNCS, kids, parseTex, toTex, type MNode, type Row } from "@/features/whiteboard/math-tree";

/* ════════════════════════════════════════════════════════════
   خانة المعادلة — الكتابة داخل المعادلة المرسومة نفسها

   لا صيغة تُحفظ ولا رموز برمجة: كلّ زرّ يضع شكله، والخانات الفارغة
   تُملأ واحدة بعد أخرى بـ«التالي» أو بلمسها. ومن له لوحة مفاتيح يكتب
   كما في الهاتف: ‎(2x+1)/(x-1)‎ فتتشكّل وهو يكتب.
   ════════════════════════════════════════════════════════════ */

export interface MathFieldApi {
  put: (tex: string) => void;
  set: (tex: string) => void;
  back: () => void;
  move: (d: -1 | 1) => void;
  next: () => void;
  clear: () => void;
  /** يفتح لوحة مفاتيح الهاتف نفسها */
  keyboard: () => void;
  focus: () => void;
  type: (s: string) => void;
}

interface Caret { row: Row; i: number }
interface Parent { row: Row; i: number; node: MNode; k: number }

const WORDS: Record<string, string> = {
  pi: "π", alpha: "α", beta: "β", gamma: "γ", theta: "θ", lambda: "λ", omega: "ω", Omega: "Ω", tau: "τ", phi: "φ", delta: "δ", Delta: "Δ", sigma: "σ", mu: "μ", rho: "ρ", eta: "η", inf: "∞",
};
const PAIRS: Record<string, string> = { "->": "→", "=>": "⇒", "<=": "≤", ">=": "≥", "!=": "≠", "+-": "±", "≤>": "⇔", "⇒>": "⇔" };

const ch = (r: Row, i: number) => { const n = r[i]; return n?.t === "c" ? n.s : ""; };
const alnum = (s: string) => /^[\p{L}\p{N}.,'′°%!]+$/u.test(s);

function findParent(root: Row, target: Row): Parent | null {
  for (let i = 0; i < root.length; i++) {
    const ks = kids(root[i]);
    for (let k = 0; k < ks.length; k++) {
      if (ks[k] === target) return { row: root, i, node: root[i], k };
      const d = findParent(ks[k], target);
      if (d) return d;
    }
  }
  return null;
}

/** أوّل خانة فارغة، بترتيب القراءة */
function firstSlot(r: Row): Row | null {
  for (const n of r) for (const c of kids(n)) { if (c.length === 0) return c; const d = firstSlot(c); if (d) return d; }
  return null;
}

/** كلّ الصفوف بترتيب القراءة */
function rowsOf(r: Row, out: Row[] = []): Row[] {
  for (const n of r) for (const c of kids(n)) { rowsOf(c, out); out.push(c); }
  return out;
}

export const MathField = forwardRef<MathFieldApi, {
  initial?: string;
  chem?: boolean;
  /** سطر واحد قصير بدل المعاينة الكبيرة */
  compact?: boolean;
  label: string;
  autoFocus?: boolean;
  onChange: (tex: string, row: Row) => void;
  onEnter?: () => void;
  onFocus?: () => void;
}>(function MathField({ initial = "", chem, compact, label, autoFocus, onChange, onEnter, onFocus }, api) {
  const root = useRef<Row>([]);
  const caret = useRef<Caret>({ row: root.current, i: 0 });
  const cv = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const boxes = useRef<RowBox[]>([]);
  const scroll = useRef(0);
  const all = useRef(false);
  const undo = useRef<string[]>([]);
  const last = useRef("..");
  const chemRef = useRef(chem);
  chemRef.current = chem;
  const change = useRef(onChange);
  change.current = onChange;
  const [soft, setSoft] = useState(false);
  const [on, setOn] = useState(false);

  /* ── الرسم ── */
  const paint = useCallback(() => {
    const c = cv.current, cx = c?.getContext("2d");
    if (!c || !cx) return;
    const d = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.clearRect(0, 0, w, h);
    cx.fillStyle = "#F4F5FF";
    const pad = 16;
    let px = compact ? 25 : 38;
    let l = layoutRow(cx, root.current, px, true);
    while (px > (compact ? 17 : 20) && (l.w > w - pad * 2 || l.up + l.down > h - 12)) { px -= 1.5; l = layoutRow(cx, root.current, px, true); }
    const over = l.w - (w - pad * 2);
    const y = (h - l.up - l.down) / 2 + l.up;
    let x = over > 0 ? pad - scroll.current : compact ? pad : (w - l.w) / 2;
    const at = (x0: number) => {
      boxes.current = l.draw(x0, y);
      const b = boxes.current.find((k) => k.row === caret.current.row);
      return b ? { b, cx: b.stops[Math.min(caret.current.i, b.stops.length - 1)] ?? b.x } : null;
    };
    let p = at(x);
    if (over > 0 && p) {
      const s = Math.max(0, Math.min(over, scroll.current + (p.cx > w - pad ? p.cx - (w - pad) : p.cx < pad ? p.cx - pad : 0)));
      if (s !== scroll.current) { scroll.current = s; x = pad - s; cx.clearRect(0, 0, w, h); p = at(x); }
    } else if (over <= 0) scroll.current = 0;
    if (all.current && root.current.length) {
      cx.save(); cx.globalAlpha = 0.28; cx.fillStyle = "#8FA0FF"; cx.fillRect(x - 4, y - l.up - 3, l.w + 8, l.up + l.down + 6); cx.restore();
    } else if (p && p.b.row !== root.current && p.b.row.length) {
      cx.save(); cx.globalAlpha = 0.12; cx.fillStyle = "#fff"; cx.fillRect(p.b.x - 3, p.b.y - p.b.up - 2, p.b.w + 6, p.b.up + p.b.down + 4); cx.restore();
    }
    const el = bar.current;
    if (el && p) {
      const s = p.b.px;
      el.style.transform = `translate(${p.cx - 1}px, ${p.b.y - s * 0.78}px)`;
      el.style.height = `${s * 1.02}px`;
      el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
    }
  }, [compact]);

  const emit = useCallback(() => { paint(); change.current(toTex(root.current), root.current); }, [paint]);

  const load = useCallback((tex: string) => {
    root.current = tex ? parseTex(tex) : [];
    const slot = firstSlot(root.current);
    caret.current = slot ? { row: slot, i: 0 } : { row: root.current, i: root.current.length };
    scroll.current = 0;
    all.current = false;
  }, []);

  useEffect(() => {
    load(initial);
    emit();
    if (autoFocus) input.current?.focus({ preventScroll: true });
    const c = cv.current;
    if (!c) return;
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    document.fonts?.ready.then(paint).catch(() => {});
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── التحرير ── */
  const save = () => { const t = toTex(root.current); if (undo.current[undo.current.length - 1] !== t) undo.current.push(t); if (undo.current.length > 60) undo.current.shift(); };
  const ins = (...n: MNode[]) => { const c = caret.current; c.row.splice(c.i, 0, ...n); c.i += n.length; };
  const wipeAll = () => { if (all.current) { root.current.length = 0; caret.current = { row: root.current, i: 0 }; all.current = false; } };
  const exit = (): boolean => {
    const p = findParent(root.current, caret.current.row);
    if (!p) return false;
    caret.current = { row: p.row, i: p.i + 1 };
    return true;
  };
  const parent = () => findParent(root.current, caret.current.row);

  const script = (k: "sup" | "sub", auto: boolean) => {
    const c = caret.current, prev = c.row[c.i - 1];
    const slot: Row = [];
    if (prev?.t === "big") {
      const f = k === "sup" ? "hi" : "lo";
      prev[f] = prev[f] ?? slot;
      caret.current = { row: prev[f]!, i: prev[f]!.length };
      return;
    }
    if (prev?.t === "ss" && (!prev[k] || prev[k]!.length === 0)) { prev[k] = slot; prev.auto = auto; }
    else ins({ t: "ss", [k]: slot, auto });
    caret.current = { row: slot, i: 0 };
  };

  /** ما قبل المؤشّر حتى يصير بسطاً: قوس كامل، أو حدّ واحد بأسّه */
  const operand = (): Row => {
    const c = caret.current;
    let a = c.i;
    while (a > 0) {
      const n = c.row[a - 1];
      if (n.t === "ss") { a--; continue; }
      if (n.t === "c" && n.s === ")") {
        let d = 0, j = a - 1;
        for (; j >= 0; j--) { if (ch(c.row, j) === ")") d++; else if (ch(c.row, j) === "(" && --d === 0) break; }
        if (j < 0) break;
        const whole = j === 0 || !(alnum(ch(c.row, j - 1)) || FUNCS.includes(ch(c.row, j - 1)));
        if (whole && a === c.i) { const cut = c.row.splice(j, c.i - j); c.i = j; return cut.slice(1, -1); }
        a = j;
        if (j > 0 && (FUNCS.includes(ch(c.row, j - 1)) || /^\p{L}$/u.test(ch(c.row, j - 1)))) a = j - 1;
        break;
      }
      if (n.t === "c" ? alnum(n.s) && !FUNCS.includes(n.s) : n.t !== "big" && n.t !== "arr") { a--; if (n.t !== "c") break; continue; }
      break;
    }
    const cut = c.row.splice(a, c.i - a);
    c.i = a;
    return cut;
  };

  const typeOne = (s: string) => {
    const c = caret.current;
    const p = parent();
    const inScript = p?.node.t === "ss";
    if (s === "/" && !chemRef.current) {
      const a = operand();
      const f: MNode = { t: "frac", a, b: [] };
      ins(f);
      caret.current = a.length ? { row: f.b, i: 0 } : { row: f.a, i: 0 };
      return;
    }
    if (s === "^" || s === "_") { script(s === "^" ? "sup" : "sub", true); return; }
    if (s === " " || s === "\u00a0") {
      const prevAr = /[\u0600-\u06FF]/.test(ch(c.row, c.i - 1));
      if (!prevAr && p) { if (c.row.length) exit(); return; }
      if (c.i > 0) ins({ t: "c", s: " " });
      return;
    }
    if (s === "|") {
      if (p?.node.t === "fence" && c.i === c.row.length) { exit(); return; }
      const f: MNode = { t: "fence", s: "|", a: [] };
      ins(f); caret.current = { row: f.a, i: 0 };
      return;
    }
    if (s === ")") {
      if (ch(c.row, c.i) === ")") { c.i++; return; }
      /* ‎^(n+1)‎ و ‎/(x-1)‎ : القوس كان لجمع ما كُتب فقط، فيُحذف ونخرج */
      const wraps = p && (inScript || (p.node.t === "frac" && p.k === 1) || p.node.t === "sqrt");
      if (wraps && ch(c.row, 0) === "(" && c.i === c.row.length) {
        let d = 0;
        for (let i = 0; i < c.row.length; i++) { if (ch(c.row, i) === "(") d++; if (ch(c.row, i) === ")") d--; }
        if (d === 1) { c.row.shift(); exit(); return; }
      }
      ins({ t: "c", s });
      return;
    }
    const op = /[+\-−=<>→⇌×*·]/.test(s);
    if (inScript && op && p.node.t === "ss" && p.node.auto && c.row.length && ch(c.row, 0) !== "(") {
      const charge = chemRef.current && /[+\-−]/.test(s) && c.row === p.node.sup;
      if (charge) { ins({ t: "c", s }); exit(); return; }
      if (s === "=" || !/[+\-−]/.test(ch(c.row, c.i - 1))) exit();
    }
    /* الكيمياء: رقم بعد رمز أو قوس = دليل (H2O) */
    if (chemRef.current && /\d/.test(s) && !inScript) {
      const r = caret.current;
      const prev = r.row[r.i - 1];
      if (prev?.t === "ss" && prev.sub && !prev.sup && prev.auto) { prev.sub.push({ t: "c", s }); return; }
      if (/^[A-Za-z)\]]$/.test(ch(r.row, r.i - 1))) { ins({ t: "ss", sub: [{ t: "c", s }], auto: true }); return; }
    }
    const big = BIG.includes(s);
    ins(big ? { t: "big", s } : { t: "c", s });
    if (big) return;
    /* أزواج: ‎->‎ سهم */
    const q = caret.current;
    const pair = PAIRS[ch(q.row, q.i - 2) + s];
    if (pair) { q.row.splice(q.i - 2, 2, { t: "c", s: pair }); q.i--; return; }
    /* كلمات: sin, sqrt, lim, pi … بشرط ألّا تكون آخر كلمة أطول */
    if (chemRef.current || !/[a-z]/i.test(s)) return;
    let w = "", j = q.i;
    while (j > 0 && /^[A-Za-z]$/.test(ch(q.row, j - 1))) { j--; w = ch(q.row, j) + w; }
    for (let k = 0; k < w.length - 1; k++) {
      const t = w.slice(k), n = w.length - k, cut = (...x: MNode[]) => { q.row.splice(q.i - n, n, ...x); q.i += x.length - n; };
      if (t === "sqrt") { const f: MNode = { t: "sqrt", a: [] }; cut(f); caret.current = { row: f.a, i: 0 }; return; }
      if (t === "lim") { const f: MNode = { t: "big", s: "lim", lo: [] }; cut(f); caret.current = { row: f.lo!, i: 0 }; return; }
      if (t === "int" || t === "sum") { cut({ t: "big", s: t === "int" ? "∫" : "∑" }); return; }
      if (t === "vec") { const f: MNode = { t: "acc", k: "vec", a: [] }; cut(f); caret.current = { row: f.a, i: 0 }; return; }
      if (FUNCS.includes(t)) { cut({ t: "c", s: t }); return; }
      if (WORDS[t] && k === 0) { cut({ t: "c", s: WORDS[t] }); return; }
    }
    /* arcsin: ‎arc‎ بقيت حروفاً قبل ‎sin‎ */
  };

  const type = (s: string) => {
    save(); wipeAll();
    for (const c of s) typeOne(c);
    emit();
  };

  const put = (tex: string) => {
    save(); wipeAll();
    if (tex.startsWith("^{") || tex.startsWith("_{")) {
      const n = parseTex(tex)[0];
      const c = caret.current;
      const nuclide = tex.startsWith("_{}^{}{}");
      if (n?.t === "ss" && !nuclide && c.i > 0) {
        const k = n.sup ? "sup" : "sub", body = n[k]!;
        if (body.length === 0) { script(k, false); emit(); return; }
        const prev = c.row[c.i - 1];
        if (prev.t === "ss" && !prev[k]) prev[k] = body; else ins(n);
        emit(); return;
      }
    }
    const row = parseTex(tex);
    const c = caret.current;
    c.row.splice(c.i, 0, ...row);
    let slot = firstSlot(row);
    const start = c.i;
    c.i += row.length;
    if (!slot) {
      /* قوسان فارغان: المؤشّر بينهما */
      const a = c.row.findIndex((n, i) => i >= start && i < c.i - 1 && /^[([]$/.test(ch(c.row, i)) && /^[)\]]$/.test(ch(c.row, i + 1)));
      if (a >= 0) c.i = a + 1;
      else {
        /* ‎lim x→‎ : نكمل داخل ما تحت النهاية */
        const l = row.find((n) => n.t === "big" && n.s === "lim");
        if (l?.t === "big" && l.lo) slot = l.lo;
      }
    }
    if (slot) caret.current = { row: slot, i: slot.length };
    emit();
  };

  const back = () => {
    save();
    if (all.current) { wipeAll(); emit(); return; }
    const c = caret.current;
    if (c.i > 0) {
      const n = c.row[c.i - 1], ks = kids(n);
      if (ks.length === 0 || ks.every((k) => k.length === 0)) { c.row.splice(--c.i, 1); }
      else if (n.t === "ss" && n.auto && ks.length === 1 && ks[0].length === 1) c.row.splice(--c.i, 1);
      else { const k = ks[ks.length - 1]; caret.current = { row: k, i: k.length }; if (k.length) { back(); return; } }
      emit(); return;
    }
    const p = parent();
    if (!p) return;
    const ks = kids(p.node);
    if (p.k > 0) { const k = ks[p.k - 1]; caret.current = { row: k, i: k.length }; }
    else { const inner = ks.flat(); p.row.splice(p.i, 1, ...inner); caret.current = { row: p.row, i: p.i }; }
    emit();
  };

  const move = (d: -1 | 1) => {
    all.current = false;
    const c = caret.current;
    if (d > 0) {
      if (c.i < c.row.length) { const k = kids(c.row[c.i])[0]; caret.current = k ? { row: k, i: 0 } : { row: c.row, i: c.i + 1 }; }
      else { const p = parent(); if (p) { const k = kids(p.node)[p.k + 1]; caret.current = k ? { row: k, i: 0 } : { row: p.row, i: p.i + 1 }; } }
    } else if (c.i > 0) { const ks = kids(c.row[c.i - 1]), k = ks[ks.length - 1]; caret.current = k ? { row: k, i: k.length } : { row: c.row, i: c.i - 1 }; }
    else { const p = parent(); if (p) { const k = kids(p.node)[p.k - 1]; caret.current = k ? { row: k, i: k.length } : { row: p.row, i: p.i }; } }
    paint();
  };

  /** عموديّاً: أقرب موضع فوق أو تحت المؤشّر */
  const vertical = (d: -1 | 1) => {
    const me = boxes.current.find((b) => b.row === caret.current.row);
    if (!me) return;
    const x = me.stops[Math.min(caret.current.i, me.stops.length - 1)];
    let best: { b: RowBox; i: number; s: number } | null = null;
    for (const b of boxes.current) {
      const dy = (b.y - me.y) * d;
      if (b === me || dy < me.px * 0.12) continue;
      b.stops.forEach((sx, i) => { const s = Math.abs(sx - x) + dy; if (!best || s < best.s) best = { b, i, s }; });
    }
    const t = best as { b: RowBox; i: number } | null;
    if (t) { caret.current = { row: t.b.row, i: Math.min(t.i, t.b.row.length) }; paint(); }
  };

  const next = () => {
    all.current = false;
    const rows = rowsOf(root.current);
    const from = rows.indexOf(caret.current.row);
    const slot = rows.slice(from + 1).find((r) => r.length === 0) ?? (from < 0 ? rows.find((r) => r.length === 0) : undefined);
    if (slot && slot !== caret.current.row) caret.current = { row: slot, i: 0 };
    else if (!exit()) caret.current = { row: root.current, i: root.current.length };
    paint();
  };

  const focus = () => input.current?.focus({ preventScroll: true });
  useImperativeHandle(api, () => ({
    put: (t) => { put(t); }, type: (s) => { type(s); }, back, move, next, focus,
    set: (t) => { save(); load(t); emit(); },
    clear: () => { save(); load(""); emit(); },
    keyboard: () => { setSoft(true); const el = input.current; el?.blur(); window.setTimeout(focus, 30); },
  }));

  const point = (e: React.PointerEvent) => {
    e.preventDefault();
    const r = cv.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best: RowBox | null = null, score = Infinity;
    for (const b of boxes.current) {
      const dx = Math.max(b.x - x, 0, x - b.x - b.w), dy = Math.max(b.y - b.up - y, 0, y - b.y - b.down);
      /* الأصغر المحتوي للنقطة يفوز، وإلّا فالأقرب */
      const s = Math.hypot(dx, dy) * 1000 + b.w * (b.up + b.down) * 0.001;
      if (s < score) { score = s; best = b; }
    }
    if (best) {
      const b: RowBox = best;
      let i = 0;
      b.stops.forEach((s, k) => { if (Math.abs(s - x) < Math.abs(b.stops[i] - x)) i = k; });
      caret.current = { row: b.row, i: Math.min(i, b.row.length) };
    }
    all.current = false;
    focus();
    paint();
  };

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    const go = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f(); };
    if (mod && k.toLowerCase() === "z") go(() => { const t = undo.current.pop(); if (t !== undefined) { load(t); emit(); } });
    else if (mod && k.toLowerCase() === "a") go(() => { all.current = true; paint(); });
    else if (mod) return;
    else if (k === "ArrowLeft") go(() => move(-1));
    else if (k === "ArrowRight") go(() => move(1));
    else if (k === "ArrowUp") go(() => vertical(-1));
    else if (k === "ArrowDown") go(() => vertical(1));
    else if (k === "Backspace" && e.keyCode !== 229) go(back);
    else if (k === "Delete") go(() => { const c = caret.current; if (c.i < c.row.length) { save(); c.row.splice(c.i, 1); emit(); } });
    else if (k === "Home") go(() => { caret.current.i = 0; paint(); });
    else if (k === "End") go(() => { caret.current.i = caret.current.row.length; paint(); });
    else if (k === "Tab" && !e.shiftKey && (parent() || firstSlot(root.current))) go(next);
    else if (k === "Enter") go(() => onEnter?.());
  };

  /* نقارن بما كان في الخانة: لوحات الهاتف تستبدل الكلمة كاملة أحياناً */
  const onInput = (e: React.FormEvent<HTMLInputElement>) => {
    const el = e.currentTarget, v = el.value, o = last.current;
    let p = 0;
    while (p < v.length && p < o.length && v[p] === o[p]) p++;
    for (let i = o.length; i > p; i--) back();
    if (v.length > p) type(v.slice(p));
    last.current = v;
    const composing = (e.nativeEvent as InputEvent).isComposing;
    if (!composing && (v.length > 24 || v.length < 2)) { el.value = ".."; last.current = ".."; }
  };

  return (
    <div className="q-mf" data-on={on || undefined} data-compact={compact || undefined} onPointerDown={point}>
      <canvas ref={cv} aria-hidden="true" />
      <span ref={bar} className="q-mf-bar" aria-hidden="true" />
      <input
        ref={input} className="q-mf-in" dir="ltr" type="text" defaultValue=".." aria-label={label}
        inputMode={soft ? "text" : "none"} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        onKeyDown={onKey} onInput={onInput}
        onFocus={(e) => { setOn(true); onFocus?.(); const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); }}
        onBlur={() => { setOn(false); setSoft(false); }}
      />
    </div>
  );
});

/** معادلة للعرض فقط، بحجم محتواها */
export function MathView({ tex, size = 18, color, max, slots = false }: { tex: string; size?: number; color?: string; max?: number; slots?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current, cx = c?.getContext("2d");
    if (!c || !cx) return;
    const draw = () => {
      const d = window.devicePixelRatio || 1;
      const room = max ?? c.parentElement?.clientWidth ?? 0;
      const row = parseTex(tex);
      let px = size, m = layoutRow(cx, row, px, slots, "#6F80F5");
      while (room > 40 && m.w > room - 4 && px > 9) { px -= 0.5; m = layoutRow(cx, row, px, slots, "#6F80F5"); }
      const w = Math.ceil(m.w) + 3, h = Math.ceil(m.up + m.down) + 4;
      c.width = w * d; c.height = h * d;
      c.style.width = `${w}px`; c.style.height = `${h}px`;
      cx.setTransform(d, 0, 0, d, 0, 0);
      cx.fillStyle = color ?? getComputedStyle(c).color;
      m.draw(1.5, 2 + m.up);
    };
    draw();
    document.fonts?.ready.then(draw).catch(() => {});
  }, [tex, size, color, max, slots]);
  return <canvas ref={cv} className="q-mv" aria-hidden="true" />;
}
