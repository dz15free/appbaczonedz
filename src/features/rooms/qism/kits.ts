import type { KitShape } from "@/features/whiteboard/night";
import { ALL_SUBJECTS } from "@/lib/constants";
import { compileFn, plainToTex } from "@/features/rooms/qism/plain-math";

/* ════════════════════════════════════════════════════════════
   حقائب الموادّ — رسومات جاهزة تُدرَج في السبورة

   كلّ رسم مؤلَّف من أشكال السبورة نفسها (خطّ، مستطيل، نصّ…)، فيستطيع
   الأستاذ سحبه وتكبيره وتعديل أيّ كلمة فيه بعد إدراجه.

   القاعدة في المحتوى: القوالب هياكل فارغة أو علاقات عامّة صحيحة
   دائماً. لا أرقام تمرين مخترعة، ولا آيات ولا أحاديث.

   الوحدة: لوح 1600×900.
   ════════════════════════════════════════════════════════════ */

const W = 1600, H = 900;
export const WHITE = "#111827", YELLOW = "#f59e0b", BLUE = "#2563eb", RED = "#ef4444";

const P = (x: number, y: number) => ({ x: x / W, y: y / H });
const line = (x1: number, y1: number, x2: number, y2: number, color = WHITE, size = 3): KitShape => ({ kind: "line", points: [P(x1, y1), P(x2, y2)], color, size });
const arrow = (x1: number, y1: number, x2: number, y2: number, color = WHITE, size = 3): KitShape => ({ kind: "arrow", points: [P(x1, y1), P(x2, y2)], color, size });
const box = (x: number, y: number, w: number, h: number, color = WHITE, size = 3): KitShape => ({ kind: "rect", points: [P(x, y), P(x + w, y + h)], color, size });
const oval = (x: number, y: number, w: number, h: number, color = WHITE, size = 3): KitShape => ({ kind: "ellipse", points: [P(x, y), P(x + w, y + h)], color, size });
const path = (pts: [number, number][], color = WHITE, size = 3): KitShape => ({ kind: "pen", points: pts.map(([x, y]) => P(x, y)), color, size });
const text = (t: string, x: number, y: number, size = 2.6, color = WHITE): KitShape => ({ kind: "text", text: t, points: [P(x, y)], color, size });

/** ارتفاع سطر المقاس `size` بوحدات اللوح، وعرض تقريبيّ للتوسيط */
const lineH = (size: number) => size * 11.64;
function widthOf(t: string, size: number): number {
  const bare = t.replace(/\\[a-z]+|[{}^_]/gi, "");
  return bare.length * lineH(size) * (/[\u0600-\u06FF]/.test(t) ? 0.5 : 0.56);
}
const mid = (t: string, cx: number, cy: number, size = 2.4, color = WHITE): KitShape =>
  text(t, cx - widthOf(t, size) / 2, cy - lineH(size) * 0.6, size, color);

/** نصّ في مربّع: يصغر حتى يدخل */
function boxed(t: string, x: number, y: number, w: number, h: number, color = WHITE, size = 2.6): KitShape[] {
  let z = size;
  while (z > 1.5 && widthOf(t, z) > w - 24) z -= 0.15;
  return [box(x, y, w, h, color), mid(t, x + w / 2, y + h / 2, z, color)];
}

/** جدول: الصفّ الأوّل والعمود الأيمن بلون العناوين */
function table(rows: string[][], x: number, y: number, widths: number[], rowH: number, size = 2.3, rtl = true): KitShape[] {
  const out: KitShape[] = [];
  const total = widths.reduce((a, b) => a + b, 0);
  const height = rowH * rows.length;
  out.push(box(x, y, total, height));
  for (let r = 1; r < rows.length; r++) out.push(line(x, y + r * rowH, x + total, y + r * rowH, WHITE, 2));
  let cx = rtl ? x + total : x;
  widths.forEach((w, c) => {
    const left = rtl ? cx - w : cx;
    if (c > 0) { const lx = rtl ? cx : left; out.push(line(lx, y, lx, y + height, WHITE, 2)); }
    rows.forEach((row, r) => {
      const t = row[c];
      if (!t) return;
      let z = size;
      while (z > 1.4 && widthOf(t, z) > w - 16) z -= 0.12;
      out.push(mid(t, left + w / 2, y + r * rowH + rowH / 2, z, r === 0 || c === 0 ? BLUE : WHITE));
    });
    cx += rtl ? -w : w;
  });
  return out;
}

function axes(ox: number, oy: number, x0: number, x1: number, y0: number, y1: number, xl = "x", yl = "y"): KitShape[] {
  return [arrow(x0, oy, x1, oy, WHITE, 2), arrow(ox, y1, ox, y0, WHITE, 2), text(xl, x1 - 24, oy + 12, 2.1, YELLOW), text(yl, ox + 14, y0 - 4, 2.1, YELLOW)];
}

/* ── الرياضيات ── */

/** منحنى دالّة: يُقطع عند القيم غير المعرَّفة والقفزات، فلا يصل خطٌّ بين فرعي المقارب */
export function plotFn(src: string, xmin: number, xmax: number): KitShape[] | null {
  const f = compileFn(src);
  if (!f || !(xmax > xmin)) return null;
  const x0 = 360, x1 = 1240, y0 = 110, y1 = 790;
  const u = (x1 - x0) / (xmax - xmin);
  const ylim = (y1 - y0) / u / 2;
  const ox = Math.min(x1, Math.max(x0, x0 + (0 - xmin) * u));
  /* نُوسّط عمودياً على قيم الدالّة إن كانت كلّها بعيدة عن الصفر */
  const vals: number[] = [];
  for (let i = 0; i <= 400; i++) { const v = f(xmin + ((xmax - xmin) * i) / 400); if (Number.isFinite(v)) vals.push(v); }
  if (vals.length < 5) return null;
  vals.sort((a, b) => a - b);
  const q = (p: number) => vals[Math.floor(p * (vals.length - 1))];
  let c = 0;
  if (q(0.15) > ylim * 0.8) c = q(0.15);
  if (q(0.85) < -ylim * 0.8) c = q(0.85);
  const Y = (v: number) => (y0 + y1) / 2 - (v - c) * u;
  const oy = Math.min(y1, Math.max(y0, Y(0)));
  const out = axes(ox, oy, x0, x1, y0, y1);
  const step = [1, 2, 5, 10, 20, 50].find((s) => s * u >= 46) ?? 100;
  for (let k = Math.ceil(xmin / step) * step; k <= xmax; k += step) {
    if (k === 0) continue;
    const X = x0 + (k - xmin) * u;
    if (X > x1 - 30 || X < x0 + 6) continue;
    out.push(line(X, oy - 7, X, oy + 7, WHITE, 2), mid(String(k), X, oy + 26, 1.5));
  }
  for (let k = Math.ceil((c - ylim) / step) * step; k <= c + ylim; k += step) {
    const yy = Y(k);
    if (k === 0 || yy < y0 + 26 || yy > y1 - 6) continue;
    out.push(line(ox - 7, yy, ox + 7, yy, WHITE, 2), mid(String(k), ox - 28, yy, 1.5));
  }
  const N = 900;
  let run: [number, number][] = [];
  const flush = () => {
    if (run.length > 1) {
      const keep = run.filter((_, i) => i % 3 === 0 || i === run.length - 1);
      out.push(path(keep, BLUE, 4));
    }
    run = [];
  };
  let prev = NaN;
  for (let i = 0; i <= N; i++) {
    const x = xmin + ((xmax - xmin) * i) / N;
    const v = f(x);
    const yy = Y(v);
    const inside = Number.isFinite(v) && yy >= y0 && yy <= y1;
    /* قفزة أكبر من ارتفاع الإطار بين نقطتين متجاورتين = انقطاع */
    if (!inside || (Number.isFinite(prev) && Math.abs(yy - prev) > (y1 - y0) * 0.6)) flush();
    if (inside) run.push([x0 + (x - xmin) * u, yy]);
    prev = inside ? yy : NaN;
  }
  flush();
  out.push(text(plainToTex(src.includes("=") ? src : `f(x) = ${src}`), x0, y0 - 60, 2.6, YELLOW));
  return out;
}

function variation(): KitShape[] {
  const x = 380, y = 250, w = 840;
  return [
    box(x, y, w, 330), line(x + 130, y, x + 130, y + 330), line(x, y + 80, x + w, y + 80), line(x, y + 160, x + w, y + 160),
    mid("x", x + 65, y + 40), mid("f'(x)", x + 65, y + 120), mid("f(x)", x + 65, y + 245),
    text("−∞", x + 146, y + 24, 2.2), mid("a", x + 485, y + 40, 2.2), text("+∞", x + w - 74, y + 24, 2.2),
    line(x + 485, y + 80, x + 485, y + 160, WHITE, 2), mid("0", x + 485, y + 120, 2.2, YELLOW),
    mid("+", x + 310, y + 120, 2.4, BLUE), mid("−", x + 660, y + 120, 2.4, RED),
    arrow(x + 180, y + 305, x + 430, y + 200, BLUE), arrow(x + 540, y + 200, x + w - 50, y + 305, RED), mid("f(a)", x + 485, y + 188, 2),
  ];
}

function sequence(): KitShape[] {
  const out = axes(420, 700, 420, 1220, 160, 760, "x", "y");
  const X = (v: number) => 420 + v * 640, Yy = (v: number) => 700 - v * 460;
  const f = (v: number) => Math.sqrt(v * 0.75 + 0.12);
  const curve: [number, number][] = [];
  for (let i = 0; i <= 50; i++) curve.push([X((i / 50) * 1.12), Yy(f((i / 50) * 1.12))]);
  out.push(path(curve, BLUE, 4), line(X(0), Yy(0), X(1.12), Yy(1.12), YELLOW));
  let u = 0.08;
  for (let i = 0; i < 4; i++) {
    const v = f(u);
    out.push(line(X(u), i ? Yy(u) : Yy(0), X(u), Yy(v), WHITE, 2), line(X(u), Yy(v), X(v), Yy(v), WHITE, 2));
    if (i < 3) out.push(mid(`U_${i}`, X(u), 730, 1.7));
    u = v;
  }
  out.push(text("y = f(x)", 1150, 170, 2, BLUE), text("y = x", 1150, 236, 2, YELLOW));
  return out;
}

function complexPlane(): KitShape[] {
  const ox = 640, oy = 600;
  return [
    ...axes(ox, oy, 380, 1220, 160, 740, "الحقيقي", "التخيّلي"),
    arrow(ox, oy, 1010, 300, BLUE, 4), line(1010, 300, 1010, oy, WHITE, 2), line(ox, 300, 1010, 300, WHITE, 2),
    text("M(z)", 1026, 262, 2.4, BLUE), mid("a", 1010, oy + 28, 2.2), mid("b", ox - 26, 300, 2.2),
    path([[720, 600], [716, 575], [702, 550]], YELLOW), text("θ", 730, 548, 2.2, YELLOW), text("|z|", 780, 400, 2.2, YELLOW),
    text("z = a + ib", 1080, 420, 2.6),
  ];
}

function integral(): KitShape[] {
  const out = axes(440, 700, 380, 1220, 170, 740);
  const f = (x: number) => 700 - (190 + 110 * Math.sin((x - 440) / 150) + (x - 440) * 0.12);
  const c: [number, number][] = [];
  for (let x = 460; x <= 1170; x += 14) c.push([x, f(x)]);
  out.push(path(c, BLUE, 4));
  for (let x = 600; x <= 960; x += 24) out.push(line(x, 700, x, f(x), YELLOW, 2));
  out.push(line(588, 700, 588, f(588)), line(972, 700, 972, f(972)), mid("a", 588, 728, 2.2), mid("b", 972, 728, 2.2));
  out.push(text("A = ∫ f(x) dx", 1000, 250, 2.6));
  return out;
}

function probTree(): KitShape[] {
  return [
    line(500, 450, 760, 270), line(500, 450, 760, 630), text("A", 780, 244, 2.8, BLUE), text("\\overline{A}", 780, 604, 2.8, RED),
    line(830, 270, 1080, 180, WHITE, 2), line(830, 270, 1080, 360, WHITE, 2), line(830, 630, 1080, 540, WHITE, 2), line(830, 630, 1080, 720, WHITE, 2),
    text("B", 1100, 156, 2.6), text("\\overline{B}", 1100, 336, 2.6), text("B", 1100, 516, 2.6), text("\\overline{B}", 1100, 696, 2.6),
    text("P(A)", 560, 296, 2, YELLOW), text("P_{A}(B)", 890, 160, 2, YELLOW),
  ].map((s) => (s.text?.includes("\\overline") ? { ...s, text: s.text.replace(/\\overline\{(.)\}/, "$1\u0304") } : s));
}

function trigCircle(): KitShape[] {
  const cx = 800, cy = 450, r = 270, a = Math.PI / 4;
  const X = cx + r * Math.cos(a), Yy = cy - r * Math.sin(a);
  return [
    ...axes(cx, cy, 450, 1150, 110, 790, "", ""), oval(cx - r, cy - r, 2 * r, 2 * r, BLUE), line(cx, cy, X, Yy, YELLOW), line(X, Yy, X, cy, WHITE, 2), line(X, Yy, cx, Yy, WHITE, 2),
    text("M", X + 12, Yy - 44, 2.4), text("cos θ", X - 50, cy + 12, 2), text("sin θ", cx - 112, Yy - 18, 2), text("θ", cx + 64, cy - 52, 2.2, YELLOW),
  ];
}

/* ── الفيزياء والكيمياء ── */

function incline(): KitShape[] {
  const a = Math.atan2(330, 700), c = Math.cos(a), s = Math.sin(a);
  const gx = 800, gy = 465 - 30;
  const R = (dx: number, dy: number): [number, number] => [gx + dx * c + dy * s, gy - dx * s + dy * c];
  const bl = [R(-60, 30), R(60, 30), R(60, -40), R(-60, -40), R(-60, 30)];
  return [
    path([[450, 660], [1150, 660], [1150, 330], [450, 660]]), path(bl, WHITE, 3),
    arrow(gx, gy, gx, gy + 190, RED, 4), text("P", gx + 14, gy + 140, 2.6, RED),
    arrow(...R(0, 0), ...R(0, -190), BLUE, 4), text("R", R(0, -190)[0] - 50, R(0, -190)[1] - 20, 2.6, BLUE),
    arrow(...R(-60, 26), ...R(-190, 26), YELLOW, 4), text("f", R(-190, 26)[0] - 34, R(-190, 26)[1] - 50, 2.6, YELLOW),
    path([[540, 660], [538, 638], [530, 622]], YELLOW, 2), text("α", 556, 612, 2.2, YELLOW),
  ];
}

const newton = (): KitShape[] => [
  oval(700, 340, 200, 200), mid("الجملة", 800, 440, 2.2),
  arrow(800, 540, 800, 720, RED, 4), text("F_{1}", 820, 670, 2.4, RED), arrow(900, 440, 1080, 440, BLUE, 4), text("F_{2}", 1040, 380, 2.4, BLUE),
  arrow(700, 440, 540, 440, YELLOW, 4), text("F_{3}", 540, 380, 2.4, YELLOW), text("∑ F = m·a", 690, 180, 3.4),
];

const rcCircuit = (): KitShape[] => [
  path([[560, 300], [560, 230], [1080, 230], [1080, 390]]), path([[1080, 420], [1080, 640], [560, 640], [560, 340]]),
  line(520, 300, 600, 300, WHITE, 5), line(536, 340, 584, 340, WHITE, 3), text("E", 480, 296, 2.6, YELLOW),
  box(760, 206, 130, 48, BLUE), text("R", 810, 138, 2.6, BLUE),
  line(1036, 390, 1124, 390, RED, 5), line(1036, 420, 1124, 420, RED, 5), text("C", 1144, 380, 2.6, RED),
  arrow(640, 230, 700, 230, YELLOW), text("i", 664, 170, 2.4, YELLOW), line(800, 640, 860, 604), text("K", 816, 660, 2.4),
];

function expCurve(kind: "decay" | "charge"): KitShape[] {
  const ox = 460, oy = 700, h = 440;
  const out = axes(ox, oy, ox, 1220, 170, oy, "t", kind === "decay" ? "N(t)" : "u_{C}(t)");
  const pts: [number, number][] = [];
  for (let i = 0; i <= 60; i++) {
    const t = (i / 60) * 5;
    pts.push([ox + t * 140, oy - h * (kind === "decay" ? Math.exp(-t) : 1 - Math.exp(-t))]);
  }
  out.push(path(pts, BLUE, 4));
  if (kind === "decay") {
    const t12 = Math.LN2;
    out.push(line(ox, oy - h / 2, ox + t12 * 140, oy - h / 2, YELLOW, 2), line(ox + t12 * 140, oy - h / 2, ox + t12 * 140, oy, YELLOW, 2));
    out.push(text("N_{0}", ox - 72, oy - h - 20, 2.2), text("\\frac{N_{0}}{2}", ox - 84, oy - h / 2 - 34, 2, YELLOW), text("t_{1/2}", ox + t12 * 140 - 20, oy + 16, 2, YELLOW), text("N(t) = N_{0} e^{-λt}", 900, 330, 2.6));
  } else {
    out.push(line(ox, oy - h, 1160, oy - h, YELLOW, 2), text("E", ox - 44, oy - h - 20, 2.4, YELLOW));
    out.push(line(ox + 140, oy, ox + 140, oy - h * (1 - 1 / Math.E), RED, 2), line(ox, oy - h * (1 - 1 / Math.E), ox + 140, oy - h * (1 - 1 / Math.E), RED, 2));
    out.push(text("0,63 E", ox - 122, oy - h * 0.63 - 18, 1.9, RED), text("τ = RC", ox + 100, oy + 16, 2, RED), text("u_{C}(t) = E(1 - e^{-t/τ})", 850, 420, 2.6));
  }
  return out;
}

function velocity(): KitShape[] {
  const out = axes(460, 700, 460, 1220, 170, 700, "t", "v");
  const pts: [number, number][] = [];
  for (let i = 0; i <= 60; i++) { const t = (i / 60) * 5; pts.push([460 + t * 140, 700 - 400 * Math.tanh(t * 0.8)]); }
  out.push(path(pts, BLUE, 4), line(460, 300, 1160, 300, YELLOW, 2), text("v_{lim}", 374, 276, 2.2, YELLOW));
  out.push(mid("نظام انتقالي", 600, 760, 2), mid("نظام دائم", 980, 760, 2), line(790, 700, 790, 290, WHITE, 2));
  return out;
}

const progress = (v: Record<string, string>): KitShape[] => {
  const eq = (v.eq || "aA + bB = cC + dD").replace(/<=>|⇌|→|->/g, "=");
  const parts = eq.split("=").flatMap((s) => s.split(/\s\+\s|\+(?=\s*\d*[A-Z])/)).map((s) => s.trim()).filter(Boolean).slice(0, 5);
  const left = (eq.split("=")[0] ?? "").split(/\s\+\s|\+(?=\s*\d*[A-Z])/).filter((s) => s.trim()).length;
  const co = parts.map((s) => parseInt(/^\d+/.exec(s)?.[0] ?? "1", 10));
  const k = (n: number) => (n === 1 ? "x" : `${n}x`);
  const names = parts.map((s) => s.replace(/^\d+\s*/, ""));
  const ini = names.map((_, i) => (i < left ? `n_{0${i + 1}}` : "0"));
  const now = names.map((_, i) => (i < left ? `n_{0${i + 1}} - ${k(co[i])}` : k(co[i])));
  const end = names.map((_, i) => (i < left ? `n_{0${i + 1}} - ${k(co[i])}_{f}` : `${k(co[i])}_{f}`));
  const w = Math.min(230, 860 / Math.max(1, names.length));
  return [
    mid(plainToTex(eq.replace(/([A-Za-z)])(\d+)/g, "$1_$2")), 800, 200, 2.8, YELLOW),
    ...table([["الحالة", "التقدّم", ...names.map((n) => plainToTex(n.replace(/([A-Za-z)])(\d+)/g, "$1_$2")))], ["ابتدائية", "0", ...ini], ["انتقالية", "x", ...now], ["نهائية", "x_{f}", ...end]],
      800 - (300 + w * names.length) / 2, 270, [170, 130, ...names.map(() => w)], 92, 2.1),
  ];
};

const phScale = (): KitShape[] => {
  const x = 400, y = 430, w = 800;
  const out: KitShape[] = [arrow(x, y, x + w + 40, y), mid("pH", x + w + 74, y, 2.4, YELLOW)];
  for (let i = 0; i <= 14; i++) out.push(line(x + (i * w) / 14, y - 10, x + (i * w) / 14, y + 10, WHITE, 2), mid(String(i), x + (i * w) / 14, y + 34, 1.8));
  out.push(line(x + w / 2, y - 90, x + w / 2, y + 10, YELLOW), mid("معتدل", x + w / 2, y - 118, 2.2, YELLOW), mid("حمضي", x + w / 4, y - 70, 2.4, RED), mid("أساسي", x + (3 * w) / 4, y - 70, 2.4, BLUE), mid("عند 25°C", x + w / 2, y + 90, 1.9));
  return out;
};

function titration(): KitShape[] {
  const out = axes(460, 700, 460, 1220, 170, 700, "V_{b}", "pH");
  const pts: [number, number][] = [];
  for (let i = 0; i <= 80; i++) { const t = (i / 80) * 2 - 1; pts.push([480 + i * 8.4, 700 - (90 + 180 * (Math.tanh(t * 9) + 1) + 40 * (t + 1))]); }
  out.push(path(pts, BLUE, 4), line(816, 700, 816, 390, YELLOW, 2), line(460, 390, 816, 390, YELLOW, 2), text("E", 832, 350, 2.4, YELLOW), text("V_{bE}", 780, 716, 2.1, YELLOW), text("pH_{E}", 366, 366, 2.1, YELLOW));
  return out;
}

const battery = (): KitShape[] => [
  path([[480, 360], [480, 680], [700, 680], [700, 360]]), path([[900, 360], [900, 680], [1120, 680], [1120, 360]]), line(480, 450, 700, 450, BLUE, 2), line(900, 450, 1120, 450, BLUE, 2),
  box(560, 270, 36, 330, WHITE, 4), box(1004, 270, 36, 330, WHITE, 4), path([[640, 520], [640, 320], [960, 320], [960, 520]], YELLOW), path([[660, 520], [660, 340], [940, 340], [940, 520]], YELLOW),
  mid("جسر ملحي", 800, 290, 2, YELLOW), line(578, 270, 578, 190), line(1022, 270, 1022, 190), line(578, 190, 760, 190), line(840, 190, 1022, 190), oval(760, 150, 80, 80), mid("V", 800, 190, 2.4),
  text("−", 520, 210, 3, BLUE), text("+", 1050, 210, 3, RED), mid("مصعد", 590, 730, 2.1, BLUE), mid("مهبط", 1010, 730, 2.1, RED),
];

/* ── علوم الطبيعة والحياة ── */

const RNA: Record<string, string> = { A: "U", T: "A", G: "C", C: "G" };
/* جدول الشفرة الوراثية القياسيّ (ARNm → حمض أميني) */
const BASES = "UCAG";
const AA = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
const AA3: Record<string, string> = { F: "Phe", L: "Leu", S: "Ser", Y: "Tyr", "*": "توقّف", C: "Cys", W: "Trp", P: "Pro", H: "His", Q: "Gln", R: "Arg", I: "Ile", M: "Met", T: "Thr", N: "Asn", K: "Lys", V: "Val", A: "Ala", D: "Asp", E: "Glu", G: "Gly" };
export function codonToAA(c: string): string {
  const [a, b, d] = [...c].map((x) => BASES.indexOf(x));
  return a < 0 || b < 0 || d < 0 || d === undefined ? "?" : AA3[AA[a * 16 + b * 4 + d]];
}

const expression = (v: Record<string, string>): KitShape[] => {
  const dna = (v.dna || "TACGGACTTATT").toUpperCase().replace(/[^ATGC]/g, "").slice(0, 24);
  const n = Math.floor(dna.length / 3);
  if (n < 1) return [];
  const cw = Math.min(150, 900 / n), x = 800 - (cw * n) / 2 + 60;
  const out: KitShape[] = [];
  const row = (y: number, name: string, color: string, cell: (i: number) => string) => {
    out.push(text(name, x + cw * n + 24, y + 14, 2.1, color));
    for (let i = 0; i < n; i++) out.push(...boxed(cell(i), x + i * cw + 6, y, cw - 12, 66, color, 2.4));
  };
  const D = (i: number) => dna.slice(i * 3, i * 3 + 3);
  const R = (i: number) => [...D(i)].map((c) => RNA[c]).join("");
  row(230, "ADN (السلسلة المستنسخة)", BLUE, D);
  out.push(arrow(800, 312, 800, 372), text("استنساخ", 820, 322, 2, WHITE));
  row(388, "ARNm", YELLOW, R);
  out.push(arrow(800, 470, 800, 530), text("ترجمة", 820, 480, 2, WHITE));
  row(546, "بروتين", RED, (i) => codonToAA(R(i)));
  return out;
};

const enzyme = (): KitShape[] => [
  mid("E  +  S  ⇌  ES  →  E  +  P", 800, 180, 3.2, YELLOW),
  path([[470, 380], [430, 420], [430, 560], [500, 620], [640, 620], [700, 560], [700, 420], [660, 380], [620, 380], [600, 440], [530, 440], [510, 380], [470, 380]], BLUE, 4),
  mid("إنزيم", 565, 540, 2.4, BLUE), path([[536, 270], [596, 270], [596, 330], [566, 356], [536, 330], [536, 270]], RED, 4), text("مادّة التفاعل", 616, 270, 2, RED),
  arrow(760, 500, 900, 500), text("الموقع الفعّال", 330, 330, 2), line(470, 372, 540, 420, WHITE, 2),
  path([[960, 380], [920, 420], [920, 560], [990, 620], [1130, 620], [1190, 560], [1190, 420], [1150, 380], [1110, 380], [1090, 440], [1020, 440], [1000, 380], [960, 380]], BLUE, 4),
  path([[1026, 360], [1086, 360], [1086, 410], [1056, 434], [1026, 410], [1026, 360]], RED, 4), mid("معقّد ES", 1055, 540, 2.4),
];

function actionPotential(): KitShape[] {
  const out = axes(480, 740, 480, 1200, 160, 740, "الزمن (ms)", "(mV)");
  const Yy = (mv: number) => 560 - mv * 2.2;
  out.push(line(480, Yy(0), 1180, Yy(0), WHITE, 1), text("0", 446, Yy(0) - 18, 1.8), text("+30", 416, Yy(30) - 18, 1.8), text("−70", 416, Yy(-70) - 18, 1.8));
  out.push(path([[480, Yy(-70)], [620, Yy(-70)], [660, Yy(-55)], [690, Yy(30)], [704, Yy(30)], [750, Yy(-70)], [790, Yy(-80)], [860, Yy(-76)], [920, Yy(-70)], [1160, Yy(-70)]], BLUE, 4));
  out.push(text("زوال استقطاب", 440, Yy(66), 1.9, YELLOW), text("عودة الاستقطاب", 750, Yy(24), 1.9, YELLOW), text("فرط استقطاب", 780, Yy(-90) + 24, 1.9, YELLOW), text("كمون الراحة", 960, Yy(-70) - 50, 1.9, YELLOW));
  return out;
}

const synapse = (): KitShape[] => [
  path([[560, 180], [560, 330], [480, 380], [480, 470], [760, 480], [1040, 470], [1040, 380], [960, 330], [960, 180]], BLUE, 4), path([[440, 560], [760, 550], [1080, 560], [1080, 720], [440, 720], [440, 560]], YELLOW, 4),
  oval(640, 370, 50, 50), oval(740, 400, 50, 50), oval(850, 370, 50, 50), text("حويصلات تحوي المبلّغ العصبي", 1060, 330, 2), line(1050, 354, 900, 392, WHITE, 2),
  text("شقّ مشبكي", 1100, 500, 2), mid("غشاء قبل مشبكي", 760, 220, 2, BLUE), mid("غشاء بعد مشبكي", 760, 660, 2, YELLOW),
];

const labelled = (): KitShape[] => {
  const out: KitShape[] = [oval(500, 220, 420, 460), oval(620, 360, 140, 140, BLUE), mid("عنوان الرسم", 710, 760, 2.4, YELLOW)];
  [280, 400, 520, 640].forEach((y, i) => out.push(line([820, 760, 850, 780][i], y + 20, 1040, y, WHITE, 2), text(`${i + 1}. البيان`, 1060, y - 20, 2.1)));
  return out;
};

const flow = (items: string[], color = WHITE): KitShape[] => {
  const n = items.length, h = 86, gap = Math.min(60, (700 - n * h) / Math.max(1, n - 1)), y0 = 450 - (n * h + (n - 1) * gap) / 2;
  return items.flatMap((t, i) => [
    ...boxed(t, 560, y0 + i * (h + gap), 480, h, i % 2 ? color : BLUE),
    ...(i < n - 1 ? [arrow(800, y0 + i * (h + gap) + h + 6, 800, y0 + (i + 1) * (h + gap) - 6, YELLOW)] : []),
  ]);
};

/* ── الأدب والتاريخ والفلسفة والاقتصاد ── */

const timeline = (v: Record<string, string>): KitShape[] => {
  const ev = (v.events || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const list = ev.length ? ev : ["التاريخ: الحدث", "التاريخ: الحدث", "التاريخ: الحدث"];
  const out: KitShape[] = [arrow(1340, 450, 250, 450, BLUE, 5)];
  const gap = 1000 / list.length;
  list.forEach((t, i) => {
    const x = 1270 - gap * (i + 0.5) + 30, up = i % 2 === 0;
    const k = t.indexOf(":");
    const d = k > 0 ? t.slice(0, k).trim() : "", e = k > 0 ? t.slice(k + 1).trim() : t;
    let z = 2.1;
    while (z > 1.4 && widthOf(e, z) > gap * 1.7) z -= 0.1;
    out.push(oval(x - 12, 438, 24, 24, YELLOW, 5), line(x, up ? 436 : 464, x, up ? 350 : 550, WHITE, 2));
    if (d) out.push(mid(d, x, up ? 264 : 586, 2.1, YELLOW));
    out.push(mid(e, x, up ? 316 : 640, z));
  });
  return out;
};

const essay = (kind: "dialectic" | "compare" | "prove"): KitShape[] => {
  const top = boxed("طرح المشكلة", 560, 90, 480, 80, YELLOW), end = boxed("حلّ المشكلة", 560, 740, 480, 80, YELLOW);
  if (kind === "dialectic") return [...top,
    ...boxed("الأطروحة", 840, 220, 380, 80, BLUE), ...boxed("الحجج", 840, 320, 380, 80), ...boxed("النقد", 840, 420, 380, 80),
    ...boxed("نقيض الأطروحة", 380, 220, 380, 80, RED), ...boxed("الحجج", 380, 320, 380, 80), ...boxed("النقد", 380, 420, 380, 80),
    ...boxed("التركيب", 560, 580, 480, 80), arrow(1030, 506, 880, 574), arrow(570, 506, 720, 574), arrow(800, 666, 800, 734), ...end];
  if (kind === "compare") return [...top, ...boxed("أوجه الاتّفاق", 840, 270, 380, 90, BLUE), ...boxed("أوجه الاختلاف", 380, 270, 380, 90, RED), ...boxed("طبيعة العلاقة بينهما (التداخل)", 520, 480, 560, 90),
    arrow(1030, 366, 900, 474), arrow(570, 366, 700, 474), arrow(800, 576, 800, 734), ...end];
  return [...top, ...boxed("عرض منطق الأطروحة", 560, 220, 480, 80, BLUE), ...boxed("عرض منطق الخصوم ونقدهم", 560, 350, 480, 80, RED), ...boxed("الدفاع عن الأطروحة بحجج شخصية", 520, 480, 560, 80),
    arrow(800, 176, 800, 214), arrow(800, 306, 800, 344), arrow(800, 436, 800, 474), arrow(800, 566, 800, 734), ...end];
};

const bars = (v: Record<string, string>): KitShape[] | null => {
  const rows = (v.rows || "").split("\n").map((r) => /^(.*?)[\s:=]+(-?\d+(?:[.,]\d+)?)\s*%?\s*$/.exec(r.trim())).filter(Boolean).map((m) => ({ n: m![1], v: parseFloat(m![2].replace(",", ".")) })).filter((r) => r.v >= 0).slice(0, 8);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.v)) || 1, bw = 820 / rows.length;
  const out: KitShape[] = [line(400, 700, 1240, 700), line(400, 700, 400, 170)];
  rows.forEach((r, i) => {
    const h = (r.v / max) * 460, x = 410 + i * bw + bw * 0.18, w = bw * 0.64;
    let z = 2; while (z > 1.3 && widthOf(r.n, z) > bw - 8) z -= 0.1;
    out.push(box(x, 700 - h, w, h, i % 2 ? YELLOW : BLUE, 4), mid(String(r.v), x + w / 2, 700 - h - 26, 2), mid(r.n, x + w / 2, 732, z));
  });
  return out;
};

const tAccount = (): KitShape[] => [line(480, 270, 1120, 270, WHITE, 4), line(800, 270, 800, 690, WHITE, 4), mid("رقم الحساب واسمه", 800, 230, 2.6, YELLOW), mid("مدين", 960, 310, 2.4, BLUE), mid("دائن", 640, 310, 2.4, RED)];

/* ════════ الفهرس ════════ */

export interface KitField { k: string; label: string; value: string; ltr?: boolean; area?: boolean }
export interface KitItem {
  id: string;
  g: string;
  t: string;
  fields?: KitField[];
  build: (v: Record<string, string>) => KitShape[] | null;
}
export interface Kit { id: string; name: string; subjects: string[]; items: KitItem[] }

const it = (id: string, g: string, t: string, build: KitItem["build"], fields?: KitField[]): KitItem => ({ id, g, t, build, fields });
const blank = (rows: number, cols: number) => (v: Record<string, string>): KitShape[] => {
  const heads = (v.heads || "").split(/[،,]/).map((s) => s.trim()).filter(Boolean).slice(0, 7);
  const c = heads.length || cols;
  const n = Math.min(8, Math.max(2, parseInt(v.rows, 10) || rows));
  const w = Math.min(320, 1080 / c), h = Math.min(100, 640 / n);
  return table(Array.from({ length: n }, (_, r) => Array.from({ length: c }, (_, k) => (r === 0 ? heads[k] ?? "" : ""))), 800 - (w * c) / 2, 450 - (h * n) / 2, Array.from({ length: c }, () => w), h);
};
const tbl = (id: string, t: string, heads: string, rows = "4") => it(id, "▦", t, blank(4, 3), [{ k: "heads", label: "عناوين الأعمدة (افصل بينها بفاصلة)", value: heads }, { k: "rows", label: "عدد الأسطر", value: rows, ltr: true }]);
const anyTable = tbl("table", "جدول بعناوينك", "العنصر، الخاصّية، المثال");
const steps = (id: string, t: string, value: string) => it(id, "→", t, (v) => flow((v.items || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 6)), [{ k: "items", label: "كلّ مرحلة في سطر", value, area: true }]);
const curve = (id: string, t: string, f: string) => it(id, "f(x)", t, (v) => plotFn(v.f, parseFloat(v.a), parseFloat(v.b)), [{ k: "f", label: "الدالّة", value: f, ltr: true }, { k: "a", label: "من x =", value: "-6", ltr: true }, { k: "b", label: "إلى x =", value: "6", ltr: true }]);
const langKit = (id: string, name: string, subjects: string[], text4: string[], heads: string): Kit => ({
  id, name, subjects, items: [
    it("plan", "¶", text4[0], () => flow(text4.slice(1))), tbl("gram", "Tableau / Table", heads, "5"), anyTable, steps("ideas", "مخطّط أفكار", "Idea 1\nIdea 2\nIdea 3"),
  ],
});

export const KITS: Kit[] = [
  { id: "math", name: "رياضيات", subjects: ["math"], items: [
    it("var", "x|y", "جدول تغيّرات", variation), curve("curve", "منحنى دالّة", "(2x+1)/(x-1)"), it("seq", "Uₙ", "تمثيل متتالية", sequence), it("z", "z", "المستوي المركّب", complexPlane),
    it("int", "∫", "مساحة وتكامل", integral), it("tree", "P(A)", "شجرة احتمالات", probTree), it("trig", "θ", "الدائرة المثلثية", trigCircle), tbl("sign", "جدول إشارة", "الإشارة، المجال الأوّل، المجال الثاني، المجال الثالث"),
  ] },
  { id: "physics", name: "فيزياء", subjects: ["physics"], items: [
    it("newton", "∑F", "القوى على جسم", newton), it("inc", "α", "مستوٍ مائل", incline), it("v", "v(t)", "سرعة السقوط الحقيقي", velocity), it("rc", "RC", "دارة RC", rcCircuit), it("charge", "u(t)", "شحن مكثّفة", () => expCurve("charge")),
    it("decay", "N(t)", "التناقص الإشعاعي", () => expCurve("decay")), curve("pcurve", "منحنى بمعادلته", "4(1-exp(-x))"), anyTable,
  ] },
  { id: "chem", name: "كيمياء", subjects: ["process-eng"], items: [
    it("adv", "x max", "جدول تقدّم التفاعل", progress, [{ k: "eq", label: "معادلة التفاعل", value: "2H2O2 = 2H2O + O2", ltr: true }]), it("ph", "pH", "سلّم الـ pH", phScale), it("tit", "V", "منحنى معايرة", titration), it("pile", "−|+", "عمود كهربائي", battery), anyTable,
  ] },
  { id: "svt", name: "علوم", subjects: ["science"], items: [
    it("prot", "ADN", "استنساخ وترجمة", expression, [{ k: "dna", label: "السلسلة المستنسخة من ADN", value: "TACGGACTTATT", ltr: true }]), it("enz", "E+S", "النشاط الإنزيمي", enzyme), it("pa", "mV", "كمون العمل", actionPotential), it("syn", "⇣", "المشبك", synapse), it("label", "1,2,3", "رسم مع بيانات", labelled),
    steps("chain", "مخطّط تحصيلي", "المرحلة الأولى\nالمرحلة الثانية\nالنتيجة"), anyTable,
  ] },
  { id: "hist", name: "تاريخ وجغرافيا", subjects: ["history-geo"], items: [
    it("time", "⟵", "خطّ زمني", timeline, [{ k: "events", label: "كلّ حدث في سطر، التاريخ ثمّ نقطتان ثمّ الحدث", value: "1 نوفمبر 1954: اندلاع الثورة\n20 أوت 1956: مؤتمر الصومام\n19 مارس 1962: وقف إطلاق النار\n5 جويلية 1962: الاستقلال", area: true }]),
    it("bars", "%", "أعمدة بيانية", bars, [{ k: "rows", label: "كلّ عمود في سطر: الاسم ثمّ الرقم", value: "أ 40\nب 25\nج 35", area: true }]), tbl("person", "بطاقة شخصية", "الشخصية، التعريف، الدور"), steps("plan", "هيكل المقال", "المقدّمة\nالعنصر الأوّل\nالعنصر الثاني\nالعنصر الثالث\nالخاتمة"), tbl("cmp", "جدول مقارنة", "أوجه المقارنة، الأوّل، الثاني"),
  ] },
  { id: "philo", name: "فلسفة", subjects: ["philosophy"], items: [
    it("dial", "ق/ن", "مقالة جدلية", () => essay("dialectic")), it("cmp", "=", "مقالة مقارنة", () => essay("compare")), it("prove", "✓", "استقصاء بالوضع", () => essay("prove")), tbl("args", "حجّة ونقدها", "الحجّة، صاحبها، النقد"),
  ] },
  { id: "arabic", name: "أدب عربي", subjects: ["arabic", "amazigh"], items: [
    steps("study", "دراسة نصّ", "البناء الفكري\nالبناء اللغوي\nالتقويم النقدي"), tbl("irab", "جدول إعراب", "الكلمة، إعرابها", "5"), tbl("bal", "صور بيانية", "العبارة، نوعها، شرحها، أثرها"), tbl("aruz", "تقطيع بيت", "الكتابة العروضية، الرموز، التفعيلات", "3"), anyTable,
  ] },
  { id: "islamic", name: "علوم إسلامية", subjects: ["islamic"], items: [
    steps("lesson", "هيكل الدرس", "التعريف لغة واصطلاحاً\nالدليل من النصّ\nالحكم والحكمة\nالفوائد والإرشادات"), tbl("def", "تعريفات", "المصطلح، لغة، اصطلاحاً"), tbl("cmp", "مقارنة", "وجه المقارنة، الأوّل، الثاني"), anyTable,
  ] },
  { id: "eco", name: "تسيير واقتصاد", subjects: ["accounting", "economics", "law"], items: [
    it("t", "T", "حساب على شكل T", tAccount), tbl("jr", "قيد في اليومية", "ح/ مدين، ح/ دائن، البيان، مبلغ مدين، مبلغ دائن"), tbl("bil", "ميزانية", "الأصول، المبالغ، الخصوم، المبالغ", "6"), it("bars", "%", "أعمدة بيانية", bars, [{ k: "rows", label: "كلّ عمود في سطر: الاسم ثمّ الرقم", value: "أ 40\nب 25\nج 35", area: true }]), steps("law", "خطوات أو شروط", "الشرط الأوّل\nالشرط الثاني\nالأثر القانوني"), anyTable,
  ] },
  langKit("fr", "فرنسية", ["french"], ["Plan du texte", "Introduction", "Développement", "Conclusion"], "Sujet, Verbe, Complément"),
  langKit("en", "إنجليزية", ["english"], ["Essay plan", "Introduction", "Body paragraph", "Conclusion"], "Tense, Form, Example"),
  langKit("lang", "لغة ثالثة", ["spanish", "german", "italian"], ["مخطّط نصّ", "المقدّمة", "العرض", "الخاتمة"], "الكلمة، المعنى، مثال"),
  { id: "tech", name: "تكنولوجيا", subjects: ["elec-eng", "mech-eng", "civil-eng"], items: [
    tbl("truth", "جدول الحقيقة", "a, b, S", "5"), steps("grafcet", "تسلسل مراحل", "المرحلة 0\nالمرحلة 1\nالمرحلة 2"), it("newton", "∑F", "القوى على جسم", newton), curve("tc", "منحنى بمعادلته", "2sin(x)"), anyTable,
  ] },
];

export function kitForSubject(subject: string | null | undefined): number {
  /* الغرف القديمة تحفظ اسم المادّة لا معرّفها */
  const id = ALL_SUBJECTS.find((x) => x.name === subject)?.id ?? subject;
  const i = KITS.findIndex((k) => id && k.subjects.includes(id));
  return i < 0 ? 0 : i;
}
