import { CHALK_FONT, toChalk } from "@/features/whiteboard/night";
import { drawMath, looksLikeMath, measureMath } from "@/features/whiteboard/math-render";
import { typedToTex } from "@/features/rooms/qism/plain-math";

/* ════════════════════════════════════════════════════════════
   الكتابة المنظّمة على السبورة الليلية: نصّ متعدّد الأسطر، وجدول، وبطاقة

   كلّ المقاسات بوحدات اللوح المرجعيّ (1100 عرضاً)، والرسم يُكبَّر دفعة
   واحدة. فالخانة تلتفّ عند الكلمة نفسها على الحاسوب وعلى الهاتف.
   ════════════════════════════════════════════════════════════ */

export const REF_W = 1100;
export const REF_H = (REF_W * 9) / 16;
const AR = /^[^\p{L}]*[\u0600-\u06FF]/u;

type Ctx = CanvasRenderingContext2D;
interface Pt { x: number; y: number }
export interface RichShape { points: Pt[]; size: number; text?: string; color?: string }
interface Line { t: string; math: boolean; rtl: boolean; w: number; h: number }
export interface Block { lines: Line[]; w: number; h: number }

let mctx: Ctx | null | undefined;
let cache = new Map<string, unknown>();
/* الخطّ يصل بعد أوّل رسم أحياناً: القياس القديم يُرمى */
if (typeof document !== "undefined") document.fonts?.addEventListener?.("loadingdone", () => { cache = new Map(); });
function memo<T>(k: string, f: () => T): T {
  const c = cache.get(k) as T | undefined;
  if (c !== undefined) return c;
  if (cache.size > 900) cache = new Map();
  const v = f();
  cache.set(k, v);
  return v;
}

function measure(t: string, px: number): Line {
  if (mctx === undefined) mctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  const math = looksLikeMath(t), rtl = AR.test(t);
  if (!mctx) return { t, math, rtl, w: t.length * px * 0.55, h: px * 1.5 };
  if (math) { const m = measureMath(mctx, t, px); return { t, math, rtl, w: m.w, h: Math.max(px * 1.5, m.h) }; }
  mctx.font = `700 ${px}px ${CHALK_FONT}`;
  return { t, math, rtl, w: mctx.measureText(t).width, h: px * 1.5 };
}

/** أسطر كما كُتبت، يلتفّ منها ما زاد عن العرض. كلمة أعرض من السطر تُقطع. */
export function wrapTyped(text: string, px: number, max: number): string[] {
  const out: string[] = [];
  const w = (t: string) => measure(typedToTex(t), px).w;
  for (const row of text.split("\n")) {
    if (!row.trim()) { out.push(""); continue; }
    if (w(row) <= max) { out.push(row); continue; }
    let cur = "";
    for (let word of row.split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${word}` : word;
      if (w(next) <= max) { cur = next; continue; }
      if (cur) out.push(cur);
      while (word.length > 2 && !looksLikeMath(typedToTex(word)) && w(word) > max) {
        let n = word.length - 1;
        while (n > 1 && w(word.slice(0, n)) > max) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      cur = word;
    }
    if (cur) out.push(cur);
  }
  return out;
}

function block(lines: string[], px: number): Block {
  const l = lines.map((t) => measure(t, px));
  return { lines: l, w: Math.max(0, ...l.map((x) => x.w)), h: l.reduce((a, x) => a + x.h, 0) };
}
/** ما كُتب في خانة أو بطاقة */
const typed = (t: string, px: number, max: number) => memo(`t|${px.toFixed(2)}|${max.toFixed(1)}|${t}`, () => block(wrapTyped(t, px, max).map(typedToTex), px));
/** نصّ مخزَّن جاهز: أسطره مقطوعة من قبل */
export const stored = (t: string, px: number) => memo(`s|${px.toFixed(2)}|${t}`, () => block(t.split("\n"), px));

type Align = "start" | "center";
function paint(ctx: Ctx, b: Block, x: number, y: number, w: number, px: number, color: string, align: Align) {
  ctx.fillStyle = color; ctx.strokeStyle = color;
  let cy = y;
  for (const l of b.lines) {
    const lx = align === "center" ? x + (w - l.w) / 2 : l.rtl || (!l.t && b.lines[0]?.rtl) ? x + w - l.w : x;
    if (l.math) { ctx.save(); drawMath(ctx, l.t, lx, cy, px); ctx.restore(); }
    else if (l.t) {
      ctx.font = `700 ${px}px ${CHALK_FONT}`;
      ctx.direction = /[\u0600-\u06FF]/.test(l.t) ? "rtl" : "ltr";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(l.t, lx, cy + px * 0.12);
    }
    cy += l.h;
  }
}

/** أسطر ورقة الكرّاس: يرسم كلّ سطر وحده، لينتقل ما بقي إلى الصفحة التالية */
export const paperLines = (t: string, px: number, max: number) => typed(t, px, max).lines;
export const paperLine = (ctx: Ctx, l: Line, x: number, y: number, w: number, px: number, color: string) => paint(ctx, { lines: [l], w: l.w, h: l.h }, x, y, w, px, color, "start");

/** يرسم نصّاً متعدّد الأسطر من زاويته اليسرى العليا (بوحدات المرجع) */
export function drawLines(ctx: Ctx, s: RichShape, color: string) {
  const b = stored(s.text ?? "", s.size * 8);
  paint(ctx, b, s.points[0].x * REF_W, s.points[0].y * REF_H, b.w, s.size * 8, color, "start");
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ══ الجدول ══ */

export interface TableData {
  /** الأسطر، وأوّلها العناوين. النصّ كما كُتب، لا كما يُرسم */
  r: string[][];
  /** عرض الأعمدة بالنسبة إلى بعضها */
  w: number[];
  /** ارتفاع الأسطر بالنسبة إلى بعضها، إن غيّره الأستاذ. لا يقلّ سطر عمّا كُتب فيه */
  h?: number[];
  /** يبدأ من اليسار (لغات أجنبية وتكنولوجيا) */
  ltr?: 1;
  /** العمود الأوّل عناوين أيضاً */
  side?: 1;
}
export const MAX_ROWS = 14, MAX_COLS = 8;

export function parseTable(text: string | undefined): TableData {
  return memo(`p|${text}`, () => {
    try {
      const d = JSON.parse(text || "") as TableData;
      const n = d.w?.length;
      if (n && Array.isArray(d.r) && d.r.length) return { ...d, r: d.r.map((r) => Array.from({ length: n }, (_, i) => String(r?.[i] ?? ""))) };
    } catch { /* جدول تالف: خانة واحدة بدل انهيار السبورة */ }
    return { r: [[""]], w: [1] };
  });
}
/** نصّ الجدول للبطاقات والخبّاشة والنسخ */
export const tableText = (text: string | undefined) => parseTable(text).r.filter((r) => r.some((c) => c.trim())).map((r) => r.join(" | ")).join("\n");

export interface TableLayout { x: number; y: number; w: number; h: number; px: number; pad: number; left: number[]; cw: number[]; top: number[]; rh: number[]; cells: Block[][]; d: TableData }

export function layoutTable(s: RichShape): TableLayout {
  const [a, b = a] = s.points;
  const x = Math.min(a.x, b.x) * REF_W, y = Math.min(a.y, b.y) * REF_H;
  const w = Math.max(80, Math.abs(b.x - a.x) * REF_W), h0 = Math.abs(b.y - a.y) * REF_H;
  return memo(`l|${x.toFixed(1)}|${y.toFixed(1)}|${w.toFixed(1)}|${h0.toFixed(1)}|${s.size}|${s.text}`, () => {
    const d = parseTable(s.text);
    const sum = d.w.reduce((p, q) => p + q, 0) || 1;
    const cw = d.w.map((v) => (v / sum) * w);
    const left: number[] = [];
    let cx = d.ltr ? x : x + w;
    cw.forEach((c) => { if (d.ltr) { left.push(cx); cx += c; } else { cx -= c; left.push(cx); } });
    const room = REF_H * 0.985 - y;
    const hs = d.h?.length === d.r.length && d.h.every((v) => v > 0) ? d.h : d.r.map(() => 1), tall = hs.reduce((p, q) => p + q, 0);
    let out: TableLayout | null = null;
    /* يكبر السطر مع ما كُتب فيه. وإن بلغ الجدول أسفل اللوح صغرت الكتابة قليلاً */
    for (const f of [1, 0.9, 0.8, 0.7, 0.62, 0.55]) {
      const px = s.size * 8 * f, pad = Math.min(12, px * 0.5);
      const cells = d.r.map((r) => r.map((t, c) => typed(t, px, Math.max(20, cw[c] - pad * 2))));
      const rh = cells.map((r, i) => Math.max(Math.min((h0 * hs[i]) / tall, Math.max(px * 1.5 + pad, (room * hs[i]) / tall)), px * 1.5 + pad, ...r.map((k) => k.h + pad)));
      const top: number[] = [];
      let cy = y;
      rh.forEach((v) => { top.push(cy); cy += v; });
      out = { x, y, w, h: cy - y, px, pad, left, cw, top, rh, cells, d };
      if (cy - y <= room) break;
    }
    return out!;
  });
}

export function cellAt(s: RichShape, p: Pt): { r: number; c: number } | null {
  const l = layoutTable(s), px = p.x * REF_W, py = p.y * REF_H;
  const c = l.left.findIndex((v, i) => px >= v && px <= v + l.cw[i]);
  const r = l.top.findIndex((v, i) => py >= v && py <= v + l.rh[i]);
  return c < 0 || r < 0 ? null : { r, c };
}

/* ── أبعاد الجدول ──
   كلّ خطّ فيه يُسحب: ما بين عمودين يقسم العرض بينهما، وما تحت سطر يغيّر
   ارتفاعه وحده، والحافّة تغيّر الجدول كلّه. وحجم الكتابة لا يتغيّر معها. */
export type TableGrip = { k: "col" | "row"; i: number } | { k: "n" | "s" | "e" | "w" };
export interface TableState { text: string; points: Pt[]; size: number }
const r1 = (v: number) => Math.round(v * 10) / 10;

/** الخطّ الأقرب إلى النقطة. الهامش بوحدات اللوح، ولا يأخذ من الخانة أكثر من ثلثها */
export function gripAt(s: RichShape, p: Pt, tol: number): TableGrip | null {
  const l = layoutTable(s), x = p.x * REF_W, y = p.y * REF_H, R = l.x + l.w, B = l.y + l.h, n = l.cw.length, m = l.rh.length;
  if (x < l.x - tol || x > R + tol || y < l.y - tol || y > B + tol) return null;
  let best: TableGrip | null = null, near = Infinity;
  const see = (g: TableGrip, d: number, inner: number, out = inner) => { const a = Math.abs(d); if (a < near && a <= Math.min(tol, d < 0 ? inner * 0.3 : out * 0.3)) { near = a; best = g; } };
  const firstL = l.d.ltr ? l.cw[0] : l.cw[n - 1], lastR = l.d.ltr ? l.cw[n - 1] : l.cw[0], free = tol * 4;
  see({ k: "w" }, l.x - x, firstL, free); see({ k: "e" }, x - R, lastR, free);
  see({ k: "n" }, l.y - y, l.rh[0], free); see({ k: "s" }, y - B, l.rh[m - 1], free);
  for (let i = 0; i < n - 1; i++) see({ k: "col", i }, x - (l.d.ltr ? l.left[i + 1] : l.left[i]), l.d.ltr ? l.cw[i] : l.cw[i + 1], l.d.ltr ? l.cw[i + 1] : l.cw[i]);
  for (let i = 0; i < m - 1; i++) see({ k: "row", i }, y - l.top[i + 1], l.rh[i], l.rh[i + 1]);
  return best;
}
/** موضع كلّ مقبض ظاهر، ولأيّ خطّ هو */
export function gripsOf(s: RichShape): { g: TableGrip; x: number; y: number; line: [number, number, number, number]; up: boolean }[] {
  const l = layoutTable(s), R = l.x + l.w, B = l.y + l.h, mx = l.x + l.w / 2, my = l.y + l.h / 2;
  return [
    { g: { k: "w" }, x: l.x, y: my, line: [l.x, l.y, l.x, B], up: true }, { g: { k: "e" }, x: R, y: my, line: [R, l.y, R, B], up: true },
    { g: { k: "n" }, x: mx, y: l.y, line: [l.x, l.y, R, l.y], up: false }, { g: { k: "s" }, x: mx, y: B, line: [l.x, B, R, B], up: false },
    ...l.cw.slice(1).map((_, i) => { const x = l.d.ltr ? l.left[i + 1] : l.left[i]; return { g: { k: "col" as const, i }, x, y: l.y + l.rh[0] / 2, line: [x, l.y, x, B] as [number, number, number, number], up: true }; }),
    ...l.rh.slice(1).map((_, i) => ({ g: { k: "row" as const, i }, x: l.left[0] + l.cw[0] / 2, y: l.top[i + 1], line: [l.x, l.top[i + 1], R, l.top[i + 1]] as [number, number, number, number], up: false })),
  ];
}
/** أقلّ عرض لعمود: حرفان وهامشاهما */
const leastCol = (l: TableLayout) => l.pad * 2 + l.px * 1.3;
const box = (x: number, y: number, w: number, h: number): Pt[] => [{ x: x / REF_W, y: y / REF_H }, { x: (x + w) / REF_W, y: (y + h) / REF_H }];

/** الجدول بعد سحب خطّ منه بمقدار ‎(dx, dy)‎ من حاله قبل السحب */
export function pullTable(s: TableState, g: TableGrip, dx: number, dy: number): TableState {
  const l = layoutTable(s), d: TableData = { ...l.d }, y0 = Math.min(...s.points.map((p) => p.y)) * REF_H, h0 = Math.abs((s.points[1] ?? s.points[0]).y - s.points[0].y) * REF_H;
  const min = leastCol(l), cl = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
  const done = (points: Pt[]) => ({ text: JSON.stringify(d), points, size: s.size });
  if (g.k === "col") {
    const a = l.cw[g.i], b = l.cw[g.i + 1], v = l.d.ltr ? dx : -dx;
    const t = cl(v, Math.min(a, min) - a, b - Math.min(b, min));
    d.w = l.cw.map((c, i) => r1(i === g.i ? a + t : i === g.i + 1 ? b - t : c));
    return done(box(l.x, y0, l.w, h0));
  }
  if (g.k === "e" || g.k === "w") {
    const least = Math.max(80, min * l.cw.length), R = l.x + l.w;
    d.w = l.cw.map(r1);
    const w = g.k === "e" ? cl(l.w + dx, least, REF_W * 0.995 - l.x) : cl(l.w - dx, least, R - REF_W * 0.005);
    return done(box(g.k === "e" ? l.x : R - w, y0, w, h0));
  }
  const need = l.cells.map((r) => Math.max(l.px * 1.5 + l.pad, ...r.map((k) => k.h + l.pad))), sum = (v: number[]) => v.reduce((p, q) => p + q, 0);
  const B = l.y + l.h;
  if (g.k === "row") {
    const room = REF_H * 0.985 - l.y - (l.h - l.rh[g.i]);
    const rh = l.rh.map((v, i) => r1(i === g.i ? cl(v + dy, need[i], room) : v));
    d.h = rh;
    return done(box(l.x, l.y, l.w, sum(rh)));
  }
  const H = g.k === "s" ? cl(l.h + dy, sum(need), REF_H * 0.985 - l.y) : cl(l.h - dy, sum(need), B - REF_H * 0.005);
  /* ما بلغ أقصى صغره يثبت، ويأخذ الباقون الفرق */
  let rh = l.rh.map((v) => (v / l.h) * H);
  for (let i = 0; i < 6; i++) {
    const small = rh.map((v, k) => v <= need[k] + 0.01), over = sum(rh.map((v, k) => Math.max(need[k] - v, 0)));
    rh = rh.map((v, k) => Math.max(v, need[k]));
    const loose = sum(rh.filter((_, k) => !small[k]));
    if (over < 0.05 || !loose) break;
    rh = rh.map((v, k) => (small[k] ? v : v - (over * v) / loose));
  }
  d.h = rh.map(r1);
  return done(box(l.x, g.k === "s" ? l.y : B - sum(rh), l.w, sum(rh)));
}

export type TableFit = "cols" | "rows" | "text" | "wide" | "wider" | "narrower" | "taller" | "shorter";
/** الأوامر الجاهزة في شريط المقاسات */
export function fitTable(s: TableState, f: TableFit): TableState {
  const l = layoutTable(s);
  if (f === "wider" || f === "narrower") {
    /* من الوسط: يكبر في الجهتين ما دام هناك مكان */
    const t = (f === "wider" ? 1 : -1) * Math.max(24, l.w * 0.08), a = pullTable(s, { k: "e" }, t / 2, 0), la = layoutTable(a), b = pullTable(a, { k: "w" }, -(t - (la.w - l.w)), 0), lb = layoutTable(b);
    return Math.abs(lb.w - l.w - t) < 1 ? b : pullTable(b, { k: "e" }, t - (lb.w - l.w), 0);
  }
  if (f === "taller" || f === "shorter") return pullTable(s, { k: "s" }, 0, (f === "taller" ? 1 : -1) * Math.max(16, l.h * 0.08));
  const d: TableData = { ...l.d };
  if (f === "cols") { d.w = d.w.map(() => 1); return { ...s, text: JSON.stringify(d) }; }
  if (f === "rows") {
    const top = Math.max(...l.rh), h = Math.min(top * l.rh.length, Math.max(l.h, REF_H * 0.985 - l.y));
    d.h = l.rh.map(() => 1);
    return { ...s, text: JSON.stringify(d), points: box(l.x, l.y, l.w, h) };
  }
  if (f === "wide") return { ...s, text: JSON.stringify(d), points: box(REF_W * 0.015, l.y, REF_W * 0.97, Math.abs((s.points[1] ?? s.points[0]).y - s.points[0].y) * REF_H) };
  /* على قدّ الكتابة: كلّ عمود بعرض أطول سطر فيه، والأسطر بارتفاع ما كُتب */
  const px = s.size * 8, pad = Math.min(12, px * 0.5), min = pad * 2 + px * 2.2;
  const want = d.w.map((_, c) => Math.max(min, ...d.r.map((r) => stored(r[c].split("\n").map(typedToTex).join("\n"), px).w + pad * 2 + 6)));
  const all = want.reduce((p, q) => p + q, 0), w = Math.min(REF_W * 0.97, all);
  if (all > w) { const big = want.map((v) => Math.max(0, v - min)), extra = big.reduce((p, q) => p + q, 0) || 1; d.w = want.map((v, i) => r1(v - (big[i] * (all - w)) / extra)); } else d.w = want.map(r1);
  delete d.h;
  /* تبقى حافّته اليمنى مكانها في الجدول العربي */
  const x = Math.max(REF_W * 0.015, Math.min(REF_W * 0.985 - w, d.ltr ? l.x : l.x + l.w - w));
  const out = { ...s, text: JSON.stringify(d), points: box(x, l.y, w, 0) }, k = layoutTable(out);
  return { ...out, points: box(x, l.y, w, k.h) };
}

export function drawTable(ctx: Ctx, s: RichShape, chalk: boolean, live?: { r: number; c: number; hide: boolean } | null) {
  const l = layoutTable(s);
  const ink = chalk ? toChalk("#111827") : "#131722", head = chalk ? "#FFD66B" : "#8A5A12", side = chalk ? "#8FC7FF" : "#1A3FB0";
  ctx.save();
  rounded(ctx, l.x, l.y, l.w, l.h, 12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = chalk ? "rgba(255,255,255,.045)" : "#fff"; ctx.fillRect(l.x, l.y, l.w, l.h);
  ctx.fillStyle = chalk ? "rgba(255,214,107,.13)" : "#FDF4E7"; ctx.fillRect(l.x, l.y, l.w, l.rh[0]);
  if (l.d.side) { ctx.fillStyle = chalk ? "rgba(143,199,255,.1)" : "#EDF2FE"; ctx.fillRect(l.left[0], l.y + l.rh[0], l.cw[0], l.h - l.rh[0]); }
  ctx.strokeStyle = chalk ? "rgba(244,245,255,.38)" : "#C9CFDD";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 1; i < l.top.length; i++) { ctx.moveTo(l.x, l.top[i]); ctx.lineTo(l.x + l.w, l.top[i]); }
  for (let i = 0; i < l.left.length - 1; i++) { const v = l.d.ltr ? l.left[i + 1] : l.left[i]; ctx.moveTo(v, l.y); ctx.lineTo(v, l.y + l.h); }
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = ink; ctx.lineWidth = 2.6;
  rounded(ctx, l.x, l.y, l.w, l.h, 12);
  ctx.stroke();
  l.cells.forEach((row, r) => row.forEach((b, c) => {
    if (live?.hide && live.r === r && live.c === c) return;
    const many = b.lines.length > 1 && r > 0;
    paint(ctx, b, l.left[c] + l.pad, l.top[r] + (l.rh[r] - b.h) / 2, l.cw[c] - l.pad * 2, l.px, r === 0 ? head : l.d.side && c === 0 ? side : ink, many ? "start" : "center");
  }));
  if (live) {
    ctx.strokeStyle = chalk ? "#8E9BFF" : "#3044E0"; ctx.lineWidth = 4;
    ctx.strokeRect(l.left[live.c] + 2, l.top[live.r] + 2, l.cw[live.c] - 4, l.rh[live.r] - 4);
  }
  ctx.restore();
}

/* ══ البطاقة ══
   اللون يُخزَّن كما كان (خلفيّة البطاقة الورقية)، فالبطاقات القديمة تظهر
   بالشكل الجديد دون ترحيل. */
export interface CardLook { bg: string; ink: string; bar: string; label: string }
const LOOKS: Record<string, CardLook> = {
  "#FDF4E7": { bg: "#FFF3D1", ink: "#5C3900", bar: "#FFC24B", label: "للحفظ" },
  "#EDF2FE": { bg: "#E9EDFF", ink: "#1B2570", bar: "#5B6CFF", label: "فكرة" },
  "#FDEEED": { bg: "#FFE7E3", ink: "#7D1710", bar: "#F0705F", label: "خطأ شائع" },
  "#EAF6F1": { bg: "#F1E8FF", ink: "#45207C", bar: "#A77BF3", label: "خلاصة" },
};
export const cardLook = (color?: string): CardLook => LOOKS[color ?? ""] ?? LOOKS["#EDF2FE"];
export const CARD_W = 330;

export interface CardLayout { x: number; y: number; w: number; h: number; px: number; pad: number; head: number; body: Block }
export function layoutCard(s: RichShape): CardLayout {
  const a = s.points[0], b = s.points[1] ?? { x: a.x - CARD_W / REF_W, y: a.y };
  const x = Math.min(a.x, b.x) * REF_W, y = Math.min(a.y, b.y) * REF_H, w = Math.max(120, Math.abs(b.x - a.x) * REF_W);
  const px = s.size * 8, pad = 16, head = 34;
  const body = typed(s.text ?? "", px, w - pad * 2 - 6);
  return { x, y, w, h: head + Math.max(px * 1.5, body.h) + pad, px, pad, head, body };
}
export function drawCard(ctx: Ctx, s: RichShape) {
  const l = layoutCard(s), k = cardLook(s.color);
  ctx.save();
  ctx.shadowColor = "rgba(5,8,30,.45)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
  ctx.fillStyle = k.bg;
  rounded(ctx, l.x, l.y, l.w, l.h, 14); ctx.fill();
  ctx.restore();
  ctx.save();
  rounded(ctx, l.x, l.y, l.w, l.h, 14); ctx.clip();
  ctx.fillStyle = k.bar; ctx.fillRect(l.x + l.w - 6, l.y, 6, l.h);
  ctx.globalAlpha = 0.85;
  paint(ctx, stored(k.label, 16), l.x + l.pad, l.y + 9, l.w - l.pad * 2 - 6, 16, k.ink, "start");
  ctx.globalAlpha = 1;
  paint(ctx, l.body, l.x + l.pad, l.y + l.head, l.w - l.pad * 2 - 6, l.px, k.ink, "start");
  ctx.restore();
}
