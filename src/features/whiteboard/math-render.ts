/* ════════════════════════════════════════════════════════════
   راسم المعادلات على اللوح

   تخطيط رياضي حقيقي: يُقاس كلّ جزء ويُرسم في موضعه بحجمه — أسّ ودليل،
   كسر، جذر، نهاية وما تحتها، تكامل ومجموع بحدودهما، أشعّة، جمل
   معادلات، أقواس تكبر مع ما بداخلها.

   بلا مكتبات وبلا شبكة: `measureText` و`fillText` وحدهما — السبورة تعمل
   داخل غرفة مباشرة على شبكات بطيئة، وتحميل محرّك كامل ثمن لا تستحقّه.
   ════════════════════════════════════════════════════════════ */

import { FUNCS, looksLikeMath, parseTex, type MNode, type Row } from "@/features/whiteboard/math-tree";

export { looksLikeMath };

type Ctx = CanvasRenderingContext2D;

/** صفّ مرسوم: موضعه ومواقف المؤشّر فيه. يستعمله المحرّر وحده. */
export interface RowBox { row: Row; x: number; y: number; w: number; up: number; down: number; px: number; stops: number[] }
interface Laid { w: number; up: number; down: number; draw: (x: number, y: number) => void }
interface Env { ctx: Ctx; slots: boolean; rec: RowBox[] | null; slotColor?: string }

const AXIS = 0.27, UP = 0.72, DOWN = 0.22, SCRIPT = 0.7;
const OPS = "=+−-±∓×÷<>≤≥≠≡≈≃∼∝→←⇒⇐⇔↔⇌∈∉⊂⊆∪∩⊕⊗∧∨∖↦⊥∥";
const ARABIC = /[\u0600-\u06FF]/;
const fontOf = (px: number) => `bold ${px}px "Cambria Math", "Latin Modern Math", Georgia, "Times New Roman", serif`;
const wordFont = (px: number) => `700 ${px}px "Cairo", "IBM Plex Sans Arabic", system-ui, sans-serif`;

const isC = (n: MNode | undefined, set: string) => n?.t === "c" && [...n.s].length === 1 && set.includes(n.s);

function stroke(ctx: Ctx, px: number, pts: [number, number][], k = 0.06) {
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.max(1, px * k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

function curve(ctx: Ctx, px: number, f: (c: Ctx) => void) {
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.max(1, px * 0.075);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  f(ctx);
  ctx.stroke();
  ctx.restore();
}

function word(e: Env, raw: string, px: number): Laid {
  const { ctx } = e;
  const s = raw === "-" ? "−" : raw === "*" ? "×" : raw;
  const ar = ARABIC.test(s);
  const f = ar ? wordFont(px * 0.86) : fontOf(px);
  ctx.font = f;
  const w = ctx.measureText(s).width;
  return {
    w, up: px * UP, down: px * (ar ? 0.36 : DOWN),
    draw: (x, y) => { ctx.font = f; ctx.direction = ar ? "rtl" : "ltr"; ctx.textAlign = "left"; ctx.fillText(s, x, y); ctx.direction = "ltr"; },
  };
}

/** قوس يكبر مع محتواه */
function bracket(e: Env, s: string, px: number, up: number, down: number): Laid {
  if (up + down < px * 1.12 && s !== "‖") return word(e, s, px);
  const { ctx } = e;
  const w = s === "|" ? px * 0.2 : s === "‖" ? px * 0.32 : s === "{" || s === "}" ? px * 0.44 : px * 0.34;
  return {
    w, up, down,
    draw: (x, y) => {
      const a = y - up + px * 0.03, b = y + down - px * 0.03, m = (a + b) / 2;
      if (s === "|") { stroke(ctx, px, [[x + w / 2, a], [x + w / 2, b]]); return; }
      if (s === "‖") { stroke(ctx, px, [[x + w * 0.3, a], [x + w * 0.3, b]]); stroke(ctx, px, [[x + w * 0.75, a], [x + w * 0.75, b]]); return; }
      const open = "([{".includes(s);
      const X = (t: number) => (open ? x + w * t : x + w * (1 - t));
      if (s === "[" || s === "]") { stroke(ctx, px, [[X(0.8), a], [X(0.3), a], [X(0.3), b], [X(0.8), b]], 0.075); return; }
      curve(ctx, px, (c) => {
        if (s === "{" || s === "}") {
          const r = Math.min(px * 0.28, (b - a) / 4);
          c.moveTo(X(0.92), a); c.quadraticCurveTo(X(0.5), a, X(0.5), a + r); c.lineTo(X(0.5), m - r); c.quadraticCurveTo(X(0.5), m, X(0.1), m);
          c.quadraticCurveTo(X(0.5), m, X(0.5), m + r); c.lineTo(X(0.5), b - r); c.quadraticCurveTo(X(0.5), b, X(0.92), b);
        } else { c.moveTo(X(0.82), a); c.quadraticCurveTo(X(0.02), m, X(0.82), b); }
      });
    },
  };
}

function node(e: Env, n: MNode, px: number, prev: Laid | null, base: boolean): Laid {
  const { ctx } = e;
  switch (n.t) {
    case "c": return word(e, n.s, px);
    case "ss": {
      const s = px * SCRIPT;
      const a = n.sup ? list(e, n.sup, s) : null, b = n.sub ? list(e, n.sub, s) : null;
      const rise = a ? Math.max(px * 0.4, (prev?.up ?? 0) - px * 0.32, a.down + px * 0.12) : 0;
      let drop = b ? Math.max(px * 0.2, (prev?.down ?? 0) - px * 0.02) : 0;
      if (a && b) drop = Math.max(drop, b.up - (rise - a.down) + px * 0.02);
      const w = Math.max(a?.w ?? 0, b?.w ?? 0), gap = px * 0.04;
      return {
        w: w + gap * 2, up: a ? rise + a.up : px * 0.3, down: b ? drop + b.down : px * 0.1,
        /* بلا شيء قبله (نواة ¹⁴₆C) يلتصق العددان بالرمز الذي بعدهما */
        draw: (x, y) => {
          a?.draw(x + gap + (base ? 0 : w - a.w), y - rise);
          b?.draw(x + gap + (base ? 0 : w - b.w), y + drop);
        },
      };
    }
    case "frac": {
      const s = px * 0.92, a = list(e, n.a, s), b = list(e, n.b, s);
      const w = Math.max(a.w, b.w) + px * 0.34, g = px * 0.13;
      return {
        w, up: a.up + a.down + g + px * AXIS, down: b.up + b.down + g - px * AXIS,
        draw: (x, y) => {
          const bar = y - px * AXIS;
          a.draw(x + (w - a.w) / 2, bar - g - a.down);
          b.draw(x + (w - b.w) / 2, bar + g + b.up);
          stroke(ctx, px, [[x + px * 0.08, bar], [x + w - px * 0.08, bar]], 0.055);
        },
      };
    }
    case "sqrt": {
      const a = list(e, n.a, px), k = n.n ? list(e, n.n, px * 0.55) : null;
      const pre = k ? Math.max(0, k.w - px * 0.2) : 0, hook = px * 0.52;
      const top = a.up + px * 0.14;
      return {
        w: pre + hook + a.w + px * 0.16, up: Math.max(top + px * 0.05, k ? a.up * 0.42 + px * 0.14 + k.down + k.up : 0), down: a.down + px * 0.04,
        draw: (x, y) => {
          k?.draw(x, y - a.up * 0.42 - px * 0.14 - k.down);
          const l = x + pre;
          stroke(ctx, px, [[l + px * 0.03, y - a.up * 0.3], [l + hook * 0.3, y - a.up * 0.42], [l + hook * 0.62, y + a.down * 0.8], [l + hook, y - top], [l + hook + a.w + px * 0.1, y - top]]);
          a.draw(l + hook + px * 0.04, y);
        },
      };
    }
    case "acc": {
      const a = list(e, n.a, px), w = Math.max(a.w, px * 0.5), up = a.up + px * 0.24;
      return {
        w: w + px * 0.06, up, down: a.down,
        draw: (x, y) => {
          a.draw(x + (w - a.w) / 2, y);
          const t = y - a.up - px * 0.08, m = x + w / 2;
          if (n.k === "vec") { stroke(ctx, px, [[x, t], [x + w, t]], 0.05); stroke(ctx, px, [[x + w - px * 0.15, t - px * 0.09], [x + w, t], [x + w - px * 0.15, t + px * 0.09]], 0.05); }
          else if (n.k === "bar") stroke(ctx, px, [[x + px * 0.03, t], [x + w - px * 0.03, t]], 0.055);
          else if (n.k === "hat") stroke(ctx, px, [[x + w * 0.15, t + px * 0.05], [m, t - px * 0.12], [x + w * 0.85, t + px * 0.05]], 0.055);
          else for (const dx of n.k === "dot" ? [0] : [-0.12, 0.12]) { ctx.beginPath(); ctx.arc(m + dx * px, t - px * 0.02, px * 0.055, 0, 7); ctx.fill(); }
        },
      };
    }
    case "big": {
      const lim = n.s === "lim", integral = "∫∬∮".includes(n.s);
      const g = px * (lim ? 1 : integral ? 1.7 : 1.45), f = fontOf(g);
      ctx.font = f;
      const m = ctx.measureText(n.s);
      const asc = lim ? px * UP : m.actualBoundingBoxAscent || g * 0.75, desc = lim ? px * 0.06 : m.actualBoundingBoxDescent || g * 0.2;
      const h = asc + desc, shift = lim ? 0 : asc - (h / 2 + px * AXIS);
      const up = asc - shift, down = desc + shift;
      const s = px * (lim ? 0.72 : 0.64), lo = n.lo ? list(e, n.lo, s) : null, hi = n.hi ? list(e, n.hi, s) : null;
      const sym = (x: number, y: number) => { ctx.font = f; ctx.fillText(n.s, x, y + shift); };
      if (integral) {
        const side = Math.max(hi?.w ?? 0, (lo?.w ?? 0) - px * 0.14);
        return {
          w: m.width + side + px * 0.12, up: Math.max(up, hi ? up - px * 0.2 + hi.up : 0), down: Math.max(down, lo ? down - px * 0.12 + lo.down : 0),
          draw: (x, y) => { sym(x, y); hi?.draw(x + m.width + px * 0.05, y - up + px * 0.2); lo?.draw(x + m.width - px * 0.1, y + down - px * 0.12); },
        };
      }
      const w = Math.max(m.width, lo?.w ?? 0, hi?.w ?? 0), gap = px * 0.08;
      return {
        w: w + px * 0.12, up: up + (hi ? gap + hi.up + hi.down : 0), down: down + (lo ? gap + lo.up + lo.down : 0),
        draw: (x, y) => { sym(x + (w - m.width) / 2, y); hi?.draw(x + (w - hi.w) / 2, y - up - gap - hi.down); lo?.draw(x + (w - lo.w) / 2, y + down + gap + lo.up); },
      };
    }
    case "arr": {
      const s = px * 0.66, a = list(e, n.a, s), b = list(e, n.b, s);
      const showB = n.b.length > 0 || e.slots, w = Math.max(a.w, b.w) + px * 0.7, y0 = px * AXIS, g = px * 0.14;
      return {
        w: w + px * 0.3, up: y0 + g + a.up + a.down, down: showB ? b.up + b.down + g - y0 : px * 0.1,
        draw: (x, y) => {
          const l = x + px * 0.15, r = l + w, m = y - y0, t = px * 0.12;
          if (n.s === "→") { stroke(ctx, px, [[l, m], [r, m]]); stroke(ctx, px, [[r - t, m - t], [r, m], [r - t, m + t]]); }
          else { stroke(ctx, px, [[l, m - px * 0.05], [r, m - px * 0.05], [r - t, m - px * 0.05 - t]]); stroke(ctx, px, [[r, m + px * 0.07], [l, m + px * 0.07], [l + t, m + px * 0.07 + t]]); }
          a.draw(l + (w - a.w) / 2, m - g - a.down);
          if (showB) b.draw(l + (w - b.w) / 2, m + g + b.up);
        },
      };
    }
    case "fence": {
      const a = list(e, n.a, px), b = bracket(e, n.s, px, Math.max(a.up, px * UP), Math.max(a.down, px * DOWN));
      return { w: a.w + b.w * 2, up: Math.max(a.up, b.up), down: Math.max(a.down, b.down), draw: (x, y) => { b.draw(x, y); a.draw(x + b.w, y); b.draw(x + b.w + a.w, y); } };
    }
    case "grid": {
      const cells = n.rows.map((r) => r.map((c) => list(e, c, px * 0.94)));
      const cols = Math.max(...cells.map((r) => r.length));
      const cw = Array.from({ length: cols }, (_, c) => Math.max(...cells.map((r) => r[c]?.w ?? 0)));
      const ru = cells.map((r) => Math.max(px * UP, ...r.map((c) => c.up))), rd = cells.map((r) => Math.max(px * DOWN, ...r.map((c) => c.down)));
      const cg = px * (n.l === "{" ? 0.5 : 0.6), rg = px * 0.22;
      const w = cw.reduce((a, b) => a + b, 0) + cg * (cols - 1), h = ru.reduce((a, u, i) => a + u + rd[i], 0) + rg * (cells.length - 1);
      const up = h / 2 + px * AXIS, down = h - up;
      const L = n.l ? bracket(e, n.l, px, up, down) : null, R = n.r ? bracket(e, n.r, px, up, down) : null, p = px * 0.08;
      return {
        w: (L?.w ?? 0) + w + (R?.w ?? 0) + p * 2, up, down,
        draw: (x, y) => {
          L?.draw(x, y);
          let yy = y - up;
          cells.forEach((r, i) => {
            let xx = x + (L?.w ?? 0) + p;
            yy += ru[i];
            r.forEach((c, k) => { c.draw(n.l === "{" ? xx : xx + (cw[k] - c.w) / 2, yy); xx += cw[k] + cg; });
            yy += rd[i] + rg;
          });
          R?.draw(x + (L?.w ?? 0) + w + p * 2, y);
        },
      };
    }
  }
}

function list(e: Env, r: Row, px: number): Laid {
  const { ctx } = e;
  if (r.length === 0) {
    const w = e.slots ? px * 0.62 : 0, up = px * UP, down = px * (e.slots ? 0.12 : DOWN);
    return {
      w, up, down,
      draw: (x, y) => {
        if (!e.slots) return;
        e.rec?.push({ row: r, x, y, w, up, down, px, stops: [x + w / 2] });
        ctx.save();
        ctx.strokeStyle = e.slotColor ?? "#FFC24B"; ctx.lineWidth = Math.max(1, px * 0.045); ctx.setLineDash([px * 0.1, px * 0.08]);
        ctx.strokeRect(x + px * 0.05, y - up + px * 0.05, w - px * 0.1, up + down - px * 0.1);
        ctx.restore();
      },
    };
  }
  /* أقواس متقابلة في الصفّ نفسه تأخذ ارتفاع ما بينها */
  const mate = new Map<number, number>(), open: number[] = [];
  r.forEach((n, i) => {
    if (isC(n, "([")) open.push(i);
    else if (isC(n, ")]") && open.length) { const o = open.pop()!; mate.set(o, i); mate.set(i, o); }
  });
  const items: { l: Laid; a: number; b: number; from: number; n: number }[] = [];
  const laid: (Laid | undefined)[] = [];
  const spanOf = (i: number): [number, number] => {
    const m = mate.get(i)!;
    let up = px * UP, down = px * DOWN;
    for (let k = Math.min(i, m) + 1; k < Math.max(i, m); k++) {
      const n = r[k];
      const b = mate.has(k) ? null : node({ ...e, rec: null }, n, px, null, true);
      if (b) { up = Math.max(up, b.up); down = Math.max(down, b.down); }
    }
    return [up, down];
  };
  for (let i = 0; i < r.length; i++) {
    const n = r[i];
    const prevN = r[i - 1], nextN = r[i + 1];
    /* العربية تُرسم كلمة واحدة وإلّا انفصلت حروفها */
    if (n.t === "c" && ARABIC.test(n.s)) {
      let j = i, s = "";
      for (; j < r.length; j++) {
        const k = r[j];
        if (k.t !== "c" || !(ARABIC.test(k.s) || (k.s === " " && r[j + 1]?.t === "c" && ARABIC.test((r[j + 1] as { s: string }).s)))) break;
        s += k.s;
      }
      const l = word(e, s, px);
      items.push({ l, a: px * 0.06, b: px * 0.06, from: i, n: j - i });
      laid[j - 1] = l;
      i = j - 1;
      continue;
    }
    let a = 0, b = 0, l: Laid;
    if (mate.has(i) && n.t === "c") { const [u, d] = spanOf(i); l = bracket(e, n.s, px, u, d); }
    else if (n.t === "c" && n.s === " ") {
      const by = isC(prevN, OPS) || isC(nextN, OPS);
      l = { w: by ? 0 : px * 0.26, up: 0, down: 0, draw: () => {} };
    } else {
      const hasBase = i > 0 && !isC(prevN, `${OPS} (,`);
      l = node(e, n, px, laid[i - 1] ?? null, hasBase);
      if (isC(n, OPS)) {
        /* إشارة في البداية أو بعد عمليّة: لا فراغ (‎-3) */
        const unary = "+−-±".includes((n as { s: string }).s) && (i === 0 || isC(prevN, `${OPS}([,`) || (isC(prevN, " ") && isC(r[i - 2], OPS)));
        const tight = i === r.length - 1 && r.length <= 3;
        const pad = unary || tight ? 0 : px * 0.2;
        a = i === 0 ? 0 : pad; b = pad;
      } else if (n.t === "c" && FUNCS.includes(n.s)) { a = i ? px * 0.12 : 0; b = isC(nextN, "(") ? 0 : px * 0.14; }
      else if (isC(n, ",;")) b = px * 0.16;
      else if (n.t === "big") { a = i ? px * 0.08 : 0; b = px * 0.06; }
      else if (n.t === "c" && [...n.s].length > 1) { a = i ? px * 0.08 : 0; b = px * 0.08; }
    }
    laid[i] = l;
    items.push({ l, a, b, from: i, n: 1 });
  }
  let w = 0, up = px * UP, down = px * DOWN;
  for (const t of items) { w += t.a + t.l.w + t.b; up = Math.max(up, t.l.up); down = Math.max(down, t.l.down); }
  return {
    w, up, down,
    draw: (x, y) => {
      const stops = [x];
      e.rec?.push({ row: r, x, y, w, up, down, px, stops });
      let cx = x;
      for (const t of items) {
        t.l.draw(cx + t.a, y);
        const end = cx + t.a + t.l.w + t.b;
        /* كلمة عربية: تُكتب من اليمين، فالمؤشّر يسير معها */
        if (t.n > 1) for (let k = 1; k <= t.n; k++) stops.push(k === t.n ? end : cx + (end - cx) * (k / t.n));
        else stops.push(end - t.b * 0.5);
        cx = end;
      }
    },
  };
}

/** تخطيط صفّ حيّ للمحرّر: يرسمه ويُرجع مواقع كلّ الصفوف */
export function layoutRow(ctx: Ctx, r: Row, px: number, slots: boolean, slotColor?: string): { w: number; up: number; down: number; draw: (x: number, y: number) => RowBox[] } {
  const rec: RowBox[] = [];
  const l = list({ ctx, slots, rec, slotColor }, r, px);
  return { w: l.w, up: l.up, down: l.down, draw: (x, y) => { rec.length = 0; prime(ctx); l.draw(x, y); return rec; } };
}

function prime(ctx: Ctx) { ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; }

/* السبورة تُعاد كلّها عند كلّ حركة: لا نحلّل النصّ نفسه مرّتين */
const trees = new Map<string, Row>();
function tree(tex: string): Row {
  let r = trees.get(tex);
  if (!r) {
    try { r = parseTex(tex); } catch { r = [{ t: "c", s: tex }]; }
    if (trees.size > 400) trees.clear();
    trees.set(tex, r);
  }
  return r;
}

export interface MathMetrics { w: number; h: number; baseline: number }

/* جملة عربية فيها رياضيات: «نعلم أنّ x²+1 موجب» تُقرأ من اليمين، وكلّ معادلة فيها من
   اليسار. نقسمها قطعاً ونرصّها من اليمين، وما بدأ برمز رياضيّ يبقى كما هو. */
function sentence(e: Env, r: Row, px: number): Laid {
  const s = (i: number) => { const n = r[i]; return n?.t === "c" ? n.s : ""; };
  const first = r.findIndex((n) => n.t !== "c" || /[\p{L}]/u.test(n.s));
  if (first < 0 || !ARABIC.test(s(first))) return list(e, r, px);
  const runs: { ar: boolean; r: Row }[] = [];
  for (let i = 0; i < r.length; i++) {
    const c = s(i), last = runs[runs.length - 1];
    if (c === " ") { last?.r.push(r[i]); continue; }
    const ar = ARABIC.test(c) || (!!last?.ar && /^[:.!»]$/.test(c) && s(i - 1) !== " ") || (c === "«");
    if (last && last.ar === ar) last.r.push(r[i]); else runs.push({ ar, r: [r[i]] });
  }
  const parts = runs.map((k) => {
    while (k.r.length && k.r[k.r.length - 1].t === "c" && (k.r[k.r.length - 1] as { s: string }).s === " ") k.r.pop();
    return k.ar ? word(e, k.r.map((n) => (n as { s: string }).s).join(""), px) : list(e, k.r, px);
  });
  const gap = px * 0.3;
  return {
    w: parts.reduce((t, p) => t + p.w, gap * (parts.length - 1)),
    up: Math.max(...parts.map((p) => p.up)), down: Math.max(...parts.map((p) => p.down)),
    draw(x, y) { let at = x + this.w; for (const p of parts) { at -= p.w; p.draw(at, y); at -= gap; } },
  };
}

/** قياس معادلة قبل رسمها — يستعمله حساب حدود العنصر على اللوح */
export function measureMath(ctx: Ctx, tex: string, px: number): MathMetrics {
  ctx.save();
  const l = sentence({ ctx, slots: false, rec: null }, tree(tex), px);
  ctx.restore();
  return { w: l.w, h: l.up + l.down, baseline: l.up };
}

/** يرسم معادلة LaTeX. `x,y` الزاوية العليا اليسرى للصندوق. */
export function drawMath(ctx: Ctx, tex: string, x: number, y: number, px: number): MathMetrics {
  ctx.save();
  prime(ctx);
  const l = sentence({ ctx, slots: false, rec: null }, tree(tex), px);
  l.draw(x, y + l.up);
  ctx.restore();
  return { w: l.w, h: l.up + l.down, baseline: l.up };
}
