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
    let out: TableLayout | null = null;
    /* يكبر السطر مع ما كُتب فيه. وإن بلغ الجدول أسفل اللوح صغرت الكتابة قليلاً */
    for (const f of [1, 0.9, 0.8, 0.7, 0.62, 0.55]) {
      const px = s.size * 8 * f, pad = Math.min(12, px * 0.5);
      const least = Math.min(h0 / d.r.length, Math.max(px * 1.5 + pad, room / d.r.length));
      const cells = d.r.map((r) => r.map((t, c) => typed(t, px, Math.max(20, cw[c] - pad * 2))));
      const rh = cells.map((r) => Math.max(least, px * 1.5 + pad, ...r.map((k) => k.h + pad)));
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
