import type { KitPoint, KitShape } from "@/features/whiteboard/night";
import { looksLikeMath, parseTex, type MNode, type Row } from "@/features/whiteboard/math-tree";
import { tableText } from "@/features/whiteboard/rich";

/* ════════════════════════════════════════════════════════════
   نصّ السبورة

   ما كُتب بلوحة المفاتيح محفوظ حرفاً حرفاً، فيُنسخ كما هو بلا أيّ قراءة
   آليّة: آية أو حديث أو قانون لا يتغيّر فيه شيء. والمعادلة تصير كتابة
   تُقرأ في أيّ مكان: ‎x²‎ و‎√(x+1)‎ و‎(a+b)/2‎.
   خطّ اليد وحده يحتاج من يقرأه، فتخرج له صورة منفصلة.
   ════════════════════════════════════════════════════════════ */

const AR = /[\u0600-\u06FF]/;
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", n: "ⁿ", i: "ⁱ" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋", n: "ₙ" };
const ACCENT: Record<string, string> = { vec: "\u20D7", bar: "\u0305", hat: "\u0302", dot: "\u0307", ddot: "\u0308" };

const small = (s: string, map: Record<string, string>, mark: string) => {
  const t = s.trim();
  if (!t) return "";
  const c = [...t];
  if (c.every((x) => map[x])) return c.map((x) => map[x]).join("");
  return c.length === 1 ? mark + t : `${mark}(${t})`;
};
/** حدٌّ واحد لا يحتاج قوساً: رقم، أو حرف مع أسّه */
const one = (s: string) => (/^[\p{L}\p{N}.,′'⁰¹²³⁴-⁹ⁿ₀-₉ₙ∞]+$/u.test(s) ? s : `(${s})`);

function node(n: MNode): string {
  switch (n.t) {
    case "c": return n.s;
    case "ss": return small(row(n.sub ?? []), SUB, "_") + small(row(n.sup ?? []), SUP, "^");
    case "frac": return `${one(row(n.a).trim())}/${one(row(n.b).trim())}`;
    case "sqrt": { const k = row(n.n ?? []).trim(), a = row(n.a).trim(); return `${k === "3" ? "∛" : k ? `${small(k, SUP, "^")}√` : "√"}${/^[\p{L}\p{N}]+$/u.test(a) ? a : `(${a})`}`; }
    case "acc": { const a = row(n.a).trim(); return n.k === "vec" && [...a].length > 1 ? `${a}\u20D7` : [...a].map((c) => c + ACCENT[n.k]).join(""); }
    case "big": {
      const lo = row(n.lo ?? []).trim(), hi = row(n.hi ?? []).trim();
      if (n.s === "lim") return `lim${lo ? `[${lo}]` : ""} `;
      return `${n.s}${lo ? small(lo, SUB, "_") : ""}${hi ? small(hi, SUP, "^") : ""} `;
    }
    case "arr": { const a = row(n.a).trim(), b = row(n.b).trim(); return ` ${n.s}${a || b ? `[${[a, b].filter(Boolean).join("، ")}]` : ""} `; }
    case "fence": return `${n.s}${row(n.a).trim()}${n.s}`;
    case "grid": {
      const rows = n.rows.map((r) => r.map((c) => row(c).trim()).join("  "));
      return n.l === "{" ? `{ ${rows.join("  ;  ")}` : `${n.l || "["}${rows.join(" ; ")}${n.r || "]"}`;
    }
  }
}
/* `1/2U` تُقرأ على وجهين: كسر يتبعه حرف أو قوس يأخذ قوسيه */
const row = (r: Row): string => r.map((n, i) => {
  const s = node(n), next = r[i + 1];
  return n.t === "frac" && next && (next.t === "sqrt" || next.t === "acc" || next.t === "frac" || next.t === "ss" || (next.t === "c" && /^[\p{L}(]/u.test(next.s))) ? `(${s})` : s;
}).join("");

/** معادلة LaTeX إلى سطر يُقرأ في رسالة أو في Word */
export function texToRead(tex: string): string {
  return row(parseTex(tex.replace(/\{\}$/, ""))).replace(/[ \t]{2,}/g, " ").trim();
}

/** معادلة وسط جملة عربية: بلا عزل الاتّجاه تنقلب `1/x` إلى `x/1` عند اللصق */
const isolate = (l: string) => (AR.test(l) ? l.replace(/[^\s\u0600-\u06FF«»](?:[^\u0600-\u06FF«»]*[^\s\u0600-\u06FF«»])?/g, (m) => (/[\p{Script=Latin}\p{Script=Greek}\d].*[/=+\-−<>≤≥→√^_()]|[√(\-−+].*[\p{L}\d]/u.test(m) ? `\u2066${m}\u2069` : m)) : l);
const line = (l: string) => (looksLikeMath(l) ? isolate(texToRead(l)) : l.trim());
const read = (t: string) => t.split("\n").map(line).join("\n").trim();

function written(s: KitShape): string {
  if (s.kind === "table") return tableText(s.text).split("\n").map((l) => l.split(" | ").map(line).join(" | ")).join("\n");
  return s.kind === "text" || s.kind === "note" ? read(s.text ?? "") : "";
}


/** كلّ ما كُتب على اللوح، من الأعلى إلى الأسفل. ما كان في سطر واحد يبقى في سطر واحد */
export function boardText(shapes: KitShape[]): string {
  const items = shapes.map((s) => {
    const xs = s.points.map((p) => p.x), ys = s.points.map((p) => p.y);
    return { t: written(s), x: Math.min(...xs), y: Math.min(...ys) };
  }).filter((i) => i.t).sort((a, b) => a.y - b.y);
  const rows: (typeof items)[] = [];
  for (const it of items) {
    const last = rows[rows.length - 1];
    const same = last && !it.t.includes("\n") && !last[0].t.includes("\n") && it.y - last[0].y < 0.03;
    if (same) last.push(it); else rows.push([it]);
  }
  return rows.map((r) => {
    const rtl = r.some((i) => AR.test(i.t));
    return r.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x)).map((i) => i.t).join("   ");
  }).join("\n");
}

/** خطّ اليد وحده، داكناً على أبيض ومقصوصاً على ما كُتب. بلا المكتوب بلوحة
    المفاتيح: ذاك معنا بحروفه، ولا تُعاد قراءته فيتغيّر */
export function handImage(shapes: KitShape[]): string | null {
  const pens = shapes.filter((s) => s.kind === "pen" && s.points.length > 1);
  if (!pens.length) return null;
  const W = 1600, H = 900, pad = 26;
  const all: KitPoint[] = pens.flatMap((s) => s.points);
  const x0 = Math.min(...all.map((p) => p.x)) * W - pad, x1 = Math.max(...all.map((p) => p.x)) * W + pad;
  const y0 = Math.min(...all.map((p) => p.y)) * H - pad, y1 = Math.max(...all.map((p) => p.y)) * H + pad;
  const c = document.createElement("canvas");
  c.width = Math.max(80, Math.round(x1 - x0)); c.height = Math.max(80, Math.round(y1 - y0));
  const cx = c.getContext("2d");
  if (!cx) return null;
  cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height);
  cx.strokeStyle = "#111827"; cx.lineCap = "round"; cx.lineJoin = "round"; cx.lineWidth = 4;
  cx.translate(-x0, -y0);
  /* خطّ الكسر كثيراً ما يُصحَّح إلى مستقيم، فيُرسم مع خطّ اليد */
  for (const s of shapes) {
    if (s.kind !== "pen" && s.kind !== "line") continue;
    cx.beginPath();
    s.points.forEach((p, i) => (i ? cx.lineTo(p.x * W, p.y * H) : cx.moveTo(p.x * W, p.y * H)));
    cx.stroke();
  }
  try { return c.toDataURL("image/jpeg", 0.8); } catch { return null; }
}
