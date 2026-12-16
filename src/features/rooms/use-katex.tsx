"use client";

import { useEffect, useRef, useState } from "react";

/* ════════════════════════════════════════════════════════════
   KaTeX مشترك — يُحمّل مرة واحدة من CDN ويُعاد استعماله

   الصيغة المدعومة:  $x^2$  للمعادلة داخل السطر
                     $$\int_0^1 f(x)dx$$  للمعادلة في سطر مستقل

   التحميل كسول: لا يُنزَّل شيء إلا عند أول استعمال فعلي،
   فلا يثقل صفحات لا تحتاج معادلات.
════════════════════════════════════════════════════════════ */

// نفس التعريف الموجود في room-notes.tsx — يجب أن يتطابق النوع وإلا رفضه TypeScript
declare global {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  interface Window { katex?: any; renderMathInElement?: any }
}

const KATEX_VER = "0.16.11";
let loading: Promise<boolean> | null = null;

function loadKatex(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.katex && window.renderMathInElement) return Promise.resolve(true);
  if (loading) return loading;

  loading = new Promise<boolean>((resolve) => {
    if (!document.getElementById("katex-css")) {
      const link = document.createElement("link");
      link.id = "katex-css";
      link.rel = "stylesheet";
      link.href = `https://cdn.jsdelivr.net/npm/katex@${KATEX_VER}/dist/katex.min.css`;
      document.head.appendChild(link);
    }
    const script = (src: string) =>
      new Promise<void>((res, rej) => {
        const s = document.createElement("script");
        s.src = src;
        s.async = true;
        s.onload = () => res();
        s.onerror = () => rej();
        document.body.appendChild(s);
      });

    script(`https://cdn.jsdelivr.net/npm/katex@${KATEX_VER}/dist/katex.min.js`)
      .then(() => script(`https://cdn.jsdelivr.net/npm/katex@${KATEX_VER}/dist/contrib/auto-render.min.js`))
      /* \ce{H2O} للكيمياء — إن فشل يبقى الباقي يعمل */
      .then(() => script(`https://cdn.jsdelivr.net/npm/katex@${KATEX_VER}/dist/contrib/mhchem.min.js`).catch(() => {}))
      .then(() => resolve(true))
      .catch(() => resolve(false));
  });
  return loading;
}

export function useKatex(): boolean {
  const [ready, setReady] = useState(
    typeof window !== "undefined" && !!window.katex && !!window.renderMathInElement
  );
  useEffect(() => {
    if (ready) return;
    let alive = true;
    loadKatex().then((ok) => { if (alive) setReady(ok); });
    return () => { alive = false; };
  }, [ready]);
  return ready;
}

/* ─── معادلات بلا علامات $ ───
   ما يُنسخ من ChatGPT أو ويكيبيديا أو درس على الإنترنت يصل غالباً LaTeX
   مجرّداً: «f(x)=\frac{1}{x}» أو «x^2+3x». نكتشف هذه المقاطع ونحيطها بـ $
   قبل العرض، فتظهر منسّقة مباشرة دون أن يعرف التلميذ قاعدة الـ $. */
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const ARABIC_RUNS = /[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\n]+/g;
/* ما بين العلامات المعروفة يُترك كما هو؛ وكتل \begin{…}…\end{…} تُحاط كاملة */
const DELIMITED = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\\begin\{([a-zA-Z*]+)\}[\s\S]*?\\end\{\2\})/;
const LOOKS_TEX = /\\[a-zA-Z]+|[\^_]\{|[A-Za-z0-9)\]}][\^_][A-Za-z0-9({\\+-]/;

/* كلمة لاتينية عادية (Exercise، compute…) ليست جزءاً من المعادلة */
const PLAIN_WORD = /^[A-Za-z]{3,}[.,:;!?]*$/;

function wrapRun(run: string): string {
  if (!LOOKS_TEX.test(run)) return run;
  /* أقواس غير متوازنة = نصّ عربيّ داخل \text{…} قسم المقطع: لا نلمسه */
  if ((run.match(/\{/g)?.length ?? 0) !== (run.match(/\}/g)?.length ?? 0)) return run;
  const m = run.match(/^([\s.,:;!?]*)([\s\S]*?)([\s.,:;!?]*)$/);
  if (!m || !m[2]) return run;
  return `${m[1]}$${m[2]}$${m[3]}`;
}

function wrapLine(line: string): string {
  return line.replace(ARABIC_RUNS, (seg) => {
    if (!LOOKS_TEX.test(seg) || seg.includes("://") || seg.includes("@")) return seg;
    let out = "";
    let run = "";
    for (const t of seg.split(/(\s+)/)) {
      if (PLAIN_WORD.test(t)) { out += wrapRun(run) + t; run = ""; }
      else run += t;
    }
    return out + wrapRun(run);
  });
}

export function autoMath(text: string): string {
  if (!text || !/[\\^_]/.test(text)) return text;
  const parts = text.split(DELIMITED);
  let out = "";
  /* split بمجموعتين: [نصّ، مقطع محدَّد، اسم البيئة، نصّ، …] */
  for (let i = 0; i < parts.length; i += 3) {
    out += (parts[i] ?? "").split("\n").map(wrapLine).join("\n");
    const d = parts[i + 1];
    if (d) out += d.startsWith("\\begin") ? `$$${d}$$` : d;
  }
  return out;
}

/** هل في النصّ معادلة (بعلامات $ أو LaTeX مجرّد)؟ — لإظهار المعاينة */
export function hasMath(text: string): boolean {
  return /\$|\\\(|\\\[/.test(text) || autoMath(text) !== text;
}

/** اتّجاه النصّ: عربيّ ⇐ من اليمين، حتى لو بدأ بمعادلة (dir="auto" يقلبه) */
export function mathDir(text: string): "rtl" | "ltr" {
  return !text.trim() || ARABIC.test(text) ? "rtl" : "ltr";
}

/* نص يُعرض كما هو، مع تحويل ما بين $...$ إلى معادلات منسّقة.
   يبقى النص مقروءاً حتى لو فشل تحميل KaTeX (شبكة ضعيفة). */
export function MathText({ text: raw, className, dir }: {
  text: string; className?: string; dir?: "auto" | "rtl" | "ltr";
}) {
  const ready = useKatex();
  const el = useRef<HTMLDivElement>(null);
  const text = autoMath(raw);

  useEffect(() => {
    if (!ready || !el.current || !window.renderMathInElement) return;
    // النص يُكتب عبر textContent (لا innerHTML) → لا مجال لحقن HTML
    try {
      window.renderMathInElement(el.current, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
        ],
        throwOnError: false,
        errorColor: "#dc2626",
      });
    } catch { /* يبقى النص الخام ظاهراً */ }
  }, [ready, text]);

  return (
    <div ref={el} className={`bz-mathtext ${className ?? ""}`} dir={dir ?? mathDir(raw)} style={{ whiteSpace: "pre-wrap" }}>
      {text}
    </div>
  );
}

/* رموز ونماذج جاهزة للإدراج — مقسّمة في مجموعات (رياضيات، فيزياء، كيمياء) */
export type MathSnippet = { label: string; insert: string; caret?: number; title?: string };
const S = (label: string, tex: string, caret?: number, title?: string): MathSnippet =>
  ({ label, insert: `$${tex}$`, caret: caret === undefined ? undefined : caret - 1, title });

export const MATH_GROUPS: { id: string; label: string; items: MathSnippet[] }[] = [
  {
    id: "basic", label: "أساسيات", items: [
      S("a/b", "\\frac{}{}", -3), S("x²", "^{2}", -1), S("xⁿ", "^{}", -1), S("xₙ", "_{}", -1),
      S("√", "\\sqrt{}", -1), S("ⁿ√", "\\sqrt[n]{}", -1), S("|x|", "\\left|  \\right|", -8),
      S("( )", "\\left(  \\right)", -8), S("±", "\\pm"), S("×", "\\times"), S("÷", "\\div"),
      S("·", "\\cdot"), S("≤", "\\leq"), S("≥", "\\geq"), S("≠", "\\neq"), S("≈", "\\approx"),
      S("≡", "\\equiv"), S("∞", "\\infty"), S("°", "^{\\circ}"), S("%", "\\%"),
    ],
  },
  {
    id: "analysis", label: "تحليل", items: [
      S("lim", "\\lim_{x \\to }", -1), S("lim +∞", "\\lim_{x \\to +\\infty}"), S("lim x→a⁺", "\\lim_{\\substack{x \\to a \\\\ x > a}}"),
      S("f′(x)", "f'(x)"), S("f″", "f''(x)"), S("d/dx", "\\frac{d}{dx}"), S("∂", "\\partial"),
      S("∫", "\\int"), S("∫ₐᵇ", "\\int_{a}^{b}  \\,dx", -6), S("[F]ₐᵇ", "\\Big[ F(x) \\Big]_{a}^{b}"),
      S("Σ", "\\sum_{k=0}^{n}"), S("Π", "\\prod_{k=1}^{n}"), S("ln", "\\ln"), S("log", "\\log"),
      S("eˣ", "e^{x}"), S("f∘g", "f \\circ g"), S("uₙ₊₁", "u_{n+1}"), S("(uₙ)", "(u_n)_{n \\in \\mathbb{N}}"),
      S("sin", "\\sin"), S("cos", "\\cos"), S("tan", "\\tan"),
    ],
  },
  {
    id: "sets", label: "جبر ومجموعات", items: [
      S("ℝ", "\\mathbb{R}"), S("ℕ", "\\mathbb{N}"), S("ℤ", "\\mathbb{Z}"), S("ℚ", "\\mathbb{Q}"), S("ℂ", "\\mathbb{C}"),
      S("∈", "\\in"), S("∉", "\\notin"), S("⊂", "\\subset"), S("∪", "\\cup"), S("∩", "\\cap"), S("∅", "\\emptyset"),
      S("∀", "\\forall"), S("∃", "\\exists"), S("⇒", "\\Rightarrow"), S("⇔", "\\Leftrightarrow"),
      S("[a;b]", "\\left[ a ; b \\right]"), S("]a;+∞[", "\\left] a ; +\\infty \\right["),
      S("n!", "n!"), S("Cₙᵏ", "\\binom{n}{k}"), S("z̄", "\\overline{z}"), S("|z|", "\\left| z \\right|"),
      S("e^{iθ}", "e^{i\\theta}"), S("Re", "\\operatorname{Re}(z)"), S("Im", "\\operatorname{Im}(z)"),
      S("AB→", "\\overrightarrow{AB}"), S("‖u‖", "\\left\\| \\vec{u} \\right\\|"), S("u·v", "\\vec{u} \\cdot \\vec{v}"),
      S("⊥", "\\perp"), S("∥", "\\parallel"), S("∠", "\\widehat{ABC}"),
    ],
  },
  {
    id: "greek", label: "حروف يونانية", items: [
      ["α", "alpha"], ["β", "beta"], ["γ", "gamma"], ["δ", "delta"], ["Δ", "Delta"], ["ε", "varepsilon"],
      ["θ", "theta"], ["λ", "lambda"], ["μ", "mu"], ["π", "pi"], ["ρ", "rho"], ["σ", "sigma"],
      ["τ", "tau"], ["φ", "varphi"], ["ω", "omega"], ["Ω", "Omega"],
    ].map(([l, c]) => S(l, `\\${c}`)),
  },
  {
    id: "phys", label: "فيزياء وكيمياء", items: [
      S("F→", "\\vec{F}"), S("Σ F→", "\\sum \\vec{F} = m\\vec{a}"), S("Δt", "\\Delta t"), S("×10ⁿ", "\\times 10^{}", -1),
      S("وحدة", "\\,\\text{m/s}"), S("m·s⁻²", "\\,\\text{m}\\cdot\\text{s}^{-2}"), S("°C", "^{\\circ}\\text{C}"),
      S("Ω", "\\Omega"), S("τ = RC", "\\tau = RC"), S("dx/dt", "\\frac{dx}{dt}"), S("ẋ", "\\dot{x}"),
      S("H₂O", "\\ce{H2O}"), S("→ تفاعل", "\\ce{A + B -> C}"), S("⇌", "\\ce{<=>}"),
      S("أيون", "\\ce{Fe^{3+}}"), S("[X]", "[\\ce{H3O+}]"), S("pH", "\\mathrm{pH} = -\\log[\\ce{H3O+}]"),
      S("ᴬ_Z X", "{}^{A}_{Z}\\mathrm{X}"),
    ],
  },
  {
    id: "forms", label: "نماذج", items: [
      S("Δ = b²−4ac", "\\Delta = b^{2} - 4ac", undefined, "المميّز"),
      S("x₁,₂", "x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}", undefined, "حلول المعادلة من الدرجة 2"),
      S("مشتقّ (تعريف)", "f'(a) = \\lim_{h \\to 0} \\frac{f(a+h) - f(a)}{h}"),
      S("مماس", "y = f'(a)(x-a) + f(a)", undefined, "معادلة المماس"),
      S("جملة معادلتين", "\\begin{cases} ax + by = c \\\\ a'x + b'y = c' \\end{cases}"),
      S("دالّة بفرعين", "f(x) = \\begin{cases} \\dots & x \\leq 0 \\\\ \\dots & x > 0 \\end{cases}"),
      S("مصفوفة 2×2", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}"),
      S("متتالية حسابية", "u_{n} = u_{0} + nr"), S("متتالية هندسية", "u_{n} = u_{0} \\times q^{n}"),
      S("مجموع هندسي", "S = u_0 \\frac{1 - q^{n+1}}{1 - q}"),
      S("بالتجزئة", "\\int_a^b u v' \\,dx = \\big[ uv \\big]_a^b - \\int_a^b u' v \\,dx", undefined, "التكامل بالتجزئة"),
      S("شال", "\\overrightarrow{AB} + \\overrightarrow{BC} = \\overrightarrow{AC}", undefined, "علاقة شال"),
      S("U = RI", "U = R \\cdot I"), S("E = mc²", "E = mc^{2}"), S("Ec", "E_c = \\frac{1}{2} m v^{2}"),
      S("تناقص إشعاعي", "N(t) = N_0 \\, e^{-\\lambda t}"), S("شحن مكثّفة", "u_C(t) = E\\left(1 - e^{-t/\\tau}\\right)"),
      S("n = m/M", "n = \\frac{m}{M}"), S("C = n/V", "C = \\frac{n}{V}"),
    ],
  },
];

/* للتوافق مع ما يستورد القائمة المسطّحة */
export const MATH_SNIPPETS: MathSnippet[] = MATH_GROUPS.flatMap((g) => g.items);

/** هل المؤشّر داخل $…$؟ — فيُدرَج الرمز بلا علامات $ جديدة تكسر المعادلة */
function insideDollars(text: string, pos: number): boolean {
  let n = 0;
  for (let i = 0; i < pos; i++) if (text[i] === "$" && text[i - 1] !== "\\") n++;
  return n % 2 === 1;
}

/* إدراج نص في موضع المؤشّر داخل textarea مع الحفاظ على التراجع */
export function insertAtCursor(
  ta: HTMLTextAreaElement,
  snippet: { insert: string; caret?: number },
  onChange: (v: string) => void
) {
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? start;
  let ins = snippet.insert;
  const caret = snippet.caret ?? 0;
  if (ins.length > 2 && ins.startsWith("$") && ins.endsWith("$") && insideDollars(ta.value, start)) {
    // الـ $ الأخيرة تصير مسافة: موضع المؤشّر من النهاية لا يتغيّر
    ins = ` ${ins.slice(1, -1)} `;
  }
  const next = ta.value.slice(0, start) + ins + ta.value.slice(end);
  onChange(next);
  const pos = start + ins.length + caret;
  /* بعد أن يرسم React القيمة الجديدة (setTimeout يعمل حتى في تبويب بالخلفية) */
  setTimeout(() => {
    ta.focus();
    ta.setSelectionRange(pos, pos);
  }, 0);
}
