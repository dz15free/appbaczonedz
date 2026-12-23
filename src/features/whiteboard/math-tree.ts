/* ════════════════════════════════════════════════════════════
   شجرة المعادلة — نموذج واحد للسبورة ولمحرّر المعادلات

   النصّ المحفوظ في السبورة LaTeX. يُقرأ إلى شجرة، والمحرّر يعدّل الشجرة
   نفسها، ثمّ تُكتب LaTeX من جديد: فالمعادلة تُفتح للتعديل متى شاء
   الأستاذ، ولا يضيع منها شيء.
   ════════════════════════════════════════════════════════════ */

export type Row = MNode[];
export type Accent = "vec" | "bar" | "hat" | "dot" | "ddot";
export type MNode =
  /** حرف واحد، أو كلمة لا تُجزَّأ: دالّة (sin) أو نصّ */
  | { t: "c"; s: string }
  /** أسّ ودليل للعنصر الذي قبله. `auto`: كُتب بـ ^ أو _ من لوحة المفاتيح فيُغلق وحده */
  | { t: "ss"; sup?: Row; sub?: Row; auto?: boolean }
  | { t: "frac"; a: Row; b: Row }
  | { t: "sqrt"; a: Row; n?: Row }
  | { t: "acc"; k: Accent; a: Row }
  /** ∑ ∫ lim مع ما تحتها وما فوقها */
  | { t: "big"; s: string; lo?: Row; hi?: Row }
  /** سهم فوقه وتحته كتابة (شروط التفاعل) */
  | { t: "arr"; s: string; a: Row; b: Row }
  /** قيمة مطلقة أو طويلة */
  | { t: "fence"; s: string; a: Row }
  /** جملة معادلات، شعاع عمودي، مصفوفة */
  | { t: "grid"; l: string; r: string; rows: Row[][] };

export const FUNCS = ["arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sin", "cos", "tan", "cot", "ln", "log", "exp", "det", "gcd", "arg", "max", "min", "pH", "pKa", "pOH"];
export const BIG = ["∑", "∏", "∫", "∬", "∮", "lim"];

const NAMES: Record<string, string> = {
  times: "×", div: "÷", pm: "±", mp: "∓", le: "≤", leq: "≤", leqslant: "≤", ge: "≥", geq: "≥", geqslant: "≥", ne: "≠", neq: "≠", equiv: "≡",
  approx: "≈", simeq: "≃", sim: "∼", propto: "∝", infty: "∞", partial: "∂", nabla: "∇", cdot: "·", bullet: "•", ast: "∗", ldots: "…", dots: "…", cdots: "⋯",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "θ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", varrho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  rightarrow: "→", longrightarrow: "→", to: "→", leftarrow: "←", gets: "←", Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔", iff: "⇔",
  rightleftharpoons: "⇌", uparrow: "↑", downarrow: "↓", nearrow: "↗", searrow: "↘", mapsto: "↦", oplus: "⊕", otimes: "⊗", wedge: "∧", vee: "∨", neg: "¬",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", cup: "∪", cap: "∩", setminus: "∖", forall: "∀", exists: "∃", emptyset: "∅", varnothing: "∅",
  degree: "°", circ: "∘", angle: "∠", perp: "⊥", parallel: "∥", therefore: "∴", because: "∵", ell: "ℓ", hbar: "ℏ", prime: "′", mid: "|", lvert: "|", rvert: "|", langle: "⟨", rangle: "⟩",
  sum: "∑", prod: "∏", int: "∫", iint: "∬", oint: "∮", lim: "lim", colon: ":", quad: " ", qquad: " ", square: "", Box: "",
};
const BLACK: Record<string, string> = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", D: "𝔻", P: "ℙ" };
const ACC: Record<string, Accent> = { vec: "vec", overrightarrow: "vec", bar: "bar", overline: "bar", hat: "hat", widehat: "hat", dot: "dot", ddot: "ddot" };

function tokenize(src: string): string[] {
  const out: string[] = [];
  const re = /\\[a-zA-Z]+\s?|\\[\s\S]|[\s\S]/gu;
  for (const m of src.matchAll(re)) out.push(/^\\[a-zA-Z]/.test(m[0]) ? m[0].trimEnd() : m[0]);
  return out;
}

/** هل يحتاج هذا النصّ تخطيطاً رياضياً؟ نصّ عاديّ لا يُشغّل المحرّك. */
export function looksLikeMath(t: string): boolean {
  return /[\^_]|\\[a-zA-Z]+|\{|\}/.test(t);
}

export function parseTex(tex: string): Row {
  const tk = tokenize(tex.replace(/\$\$?/g, "").replace(/\\\[|\\\]|\\\(|\\\)/g, "").trim());
  let i = 0;

  const raw = (): string => {
    /* نصّ بين قوسين كما هو: \text{…} و \begin{…} */
    if (tk[i] !== "{") return tk[i++] ?? "";
    let d = 0, s = "";
    for (; i < tk.length; i++) {
      if (tk[i] === "{") { if (d++) s += "{"; } else if (tk[i] === "}") { if (--d === 0) { i++; break; } s += "}"; } else s += tk[i];
    }
    return s;
  };
  const arg = (): Row => {
    while (tk[i] === " ") i++;
    if (tk[i] === "{") { i++; return row((t) => t === "}"); }
    if (i >= tk.length) return [];
    const r: Row = [];
    one(r);
    return r;
  };
  const row = (end: (t: string) => boolean, eat = true): Row => {
    const r: Row = [];
    while (i < tk.length) {
      if (end(tk[i])) { if (eat) i++; break; }
      one(r);
    }
    return r;
  };
  const script = (r: Row, k: "sup" | "sub") => {
    const a = arg();
    const p = r[r.length - 1];
    if (p?.t === "big") { p[k === "sup" ? "hi" : "lo"] = a; return; }
    if (p?.t === "ss" && !p[k]) { p[k] = a; return; }
    r.push({ t: "ss", [k]: a });
  };
  const grid = (env: string) => {
    if (env === "array") raw();
    const rows: Row[][] = [[]];
    const stop = (t: string) => t === "&" || t === "\\\\" || t === "\\end";
    while (i < tk.length) {
      rows[rows.length - 1].push(row(stop, false).filter((n, k, all) => !(n.t === "c" && n.s === " " && (k === 0 || k === all.length - 1))));
      const t = tk[i++];
      if (t === "\\\\") rows.push([]);
      else if (t !== "&") { raw(); break; }
    }
    const last = rows[rows.length - 1];
    if (rows.length > 1 && last.length === 1 && last[0].length === 0 && rows[0].length > 1) rows.pop();
    const [l, r] = env === "cases" ? ["{", ""] : env === "pmatrix" ? ["(", ")"] : env === "bmatrix" ? ["[", "]"] : env === "vmatrix" ? ["|", "|"] : ["", ""];
    return { t: "grid", l, r, rows } as MNode;
  };

  function one(r: Row): void {
    const t = tk[i++];
    if (t === "{") { r.push(...row((x) => x === "}")); return; }
    if (t === "}" || t === "&") return;
    if (t === "^" || t === "_") { script(r, t === "^" ? "sup" : "sub"); return; }
    if (t === "\n") return;
    if (!t.startsWith("\\")) { r.push(BIG.includes(t) ? { t: "big", s: t } : { t: "c", s: t }); return; }
    const n = t.slice(1);
    if (n === "frac" || n === "dfrac" || n === "tfrac") { const a = arg(); r.push({ t: "frac", a, b: arg() }); return; }
    if (n === "sqrt") {
      let k: Row | undefined;
      if (tk[i] === "[") { i++; k = row((x) => x === "]"); }
      r.push({ t: "sqrt", a: arg(), ...(k ? { n: k } : {}) });
      return;
    }
    if (ACC[n]) { r.push({ t: "acc", k: ACC[n], a: arg() }); return; }
    if (n === "xrightarrow" || n === "xrightleftharpoons") {
      let b: Row = [];
      if (tk[i] === "[") { i++; b = row((x) => x === "]"); }
      r.push({ t: "arr", s: n === "xrightarrow" ? "→" : "⇌", a: arg(), b });
      return;
    }
    if (n === "left") {
      while (tk[i] === " ") i++;
      const d = tk[i++];
      if (d === "|" || d === "\\|" || d === "\\lvert") {
        const a = row((x) => x === "\\right");
        i++;
        r.push({ t: "fence", s: d === "\\|" ? "‖" : "|", a });
      } else if (d !== ".") r.push({ t: "c", s: d.replace(/^\\/, "") });
      return;
    }
    if (n === "right") { while (tk[i] === " ") i++; const d = tk[i++] ?? "."; if (d !== ".") r.push({ t: "c", s: d.replace(/^\\/, "") }); return; }
    if (n === "begin") { r.push(grid(raw())); return; }
    if (n === "end") { raw(); return; }
    if (n === "text" || n === "mathrm" || n === "operatorname" || n === "textbf" || n === "mathbf") { const s = raw(); if (s) r.push({ t: "c", s }); return; }
    if (n === "mathbb") { const s = raw(); r.push({ t: "c", s: BLACK[s] ?? s }); return; }
    if (n === "binom") { const a = arg(); r.push({ t: "grid", l: "(", r: ")", rows: [[a], [arg()]] }); return; }
    if (n === "not") { const k = arg(); const f = k[0]; if (f?.t === "c") r.push({ t: "c", s: f.s === "∈" ? "∉" : f.s === "=" ? "≠" : f.s }); return; }
    if (n === "|") { r.push({ t: "c", s: "‖" }); return; }
    if (",;: ".includes(n)) { r.push({ t: "c", s: " " }); return; }
    if (n === "!" || n === "displaystyle" || n === "limits") return;
    const sym = NAMES[n];
    if (sym !== undefined) { if (sym) r.push(BIG.includes(sym) ? { t: "big", s: sym } : { t: "c", s: sym }); return; }
    r.push({ t: "c", s: n });
  }

  return row(() => false);
}

export function toTex(r: Row): string {
  return r.map((n): string => {
    switch (n.t) {
      case "c":
        if (n.s.length === 1 || [...n.s].length === 1) return "{}^_\\".includes(n.s) ? `\\${n.s}` : n.s;
        return FUNCS.includes(n.s) && !n.s.startsWith("p") ? `\\${n.s} ` : `\\text{${n.s}}`;
      case "ss": return `${n.sub ? `_{${toTex(n.sub)}}` : ""}${n.sup ? `^{${toTex(n.sup)}}` : ""}`;
      case "frac": return `\\frac{${toTex(n.a)}}{${toTex(n.b)}}`;
      case "sqrt": return `\\sqrt${n.n ? `[${toTex(n.n)}]` : ""}{${toTex(n.a)}}`;
      case "acc": return `\\${n.k === "bar" ? "overline" : n.k}{${toTex(n.a)}}`;
      case "big": return `${n.s === "lim" ? "\\lim " : n.s}${n.lo ? `_{${toTex(n.lo)}}` : ""}${n.hi ? `^{${toTex(n.hi)}}` : ""}`;
      case "arr": return `\\${n.s === "→" ? "xrightarrow" : "xrightleftharpoons"}[${toTex(n.b)}]{${toTex(n.a)}}`;
      case "fence": { const d = n.s === "‖" ? "\\|" : "|"; return `\\left${d}${toTex(n.a)}\\right${d}`; }
      case "grid": {
        const env = n.l === "{" ? "cases" : n.l === "(" ? "pmatrix" : n.l === "[" ? "bmatrix" : n.l === "|" ? "vmatrix" : "matrix";
        return `\\begin{${env}}${n.rows.map((x) => x.map(toTex).join("&")).join("\\\\")}\\end{${env}}`;
      }
    }
  }).join("");
}

/** الصفوف الداخلية بترتيب التنقّل */
export function kids(n: MNode): Row[] {
  switch (n.t) {
    case "c": return [];
    case "ss": return [n.sub, n.sup].filter((x): x is Row => !!x);
    case "frac": return [n.a, n.b];
    case "sqrt": return n.n ? [n.n, n.a] : [n.a];
    case "acc": case "fence": return [n.a];
    case "big": return [n.lo, n.hi].filter((x): x is Row => !!x);
    case "arr": return [n.a, n.b];
    case "grid": return n.rows.flat();
  }
}

/** كتابة خطّيّة يفهمها رسم المنحنيات: (2x+1)/(x-1) */
export function toPlain(r: Row): string {
  return r.map((n): string => {
    switch (n.t) {
      case "c": return n.s === "·" ? "×" : n.s;
      case "ss": return n.sup ? `^(${toPlain(n.sup)})` : "";
      case "frac": return `((${toPlain(n.a)})/(${toPlain(n.b)}))`;
      case "sqrt": return n.n?.length ? `(${toPlain(n.a)})^(1/(${toPlain(n.n)}))` : `sqrt(${toPlain(n.a)})`;
      case "fence": return `abs(${toPlain(n.a)})`;
      default: return "?";
    }
  }).join("");
}
