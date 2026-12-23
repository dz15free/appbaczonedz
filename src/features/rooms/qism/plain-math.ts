/* ════════════════════════════════════════════════════════════
   من كتابة عاديّة إلى معادلة

   الأستاذ يكتب  (2x+1)/(x-1) + sqrt(x^2+3)  كما في الهاتف، فتتحوّل إلى
   الصيغة التي يرسمها محرّك السبورة: كسر وجذر وأسّ حقيقيّ.
   ════════════════════════════════════════════════════════════ */

const WORDS: [RegExp, string][] = [
  [/<=>/g, "⇔"], [/=>/g, "⇒"], [/<=/g, "≤"], [/>=/g, "≥"], [/!=/g, "≠"], [/->/g, "→"], [/\+-/g, "±"],
  [/\binf(ini)?\b/g, "∞"], [/\bpi\b/g, "π"], [/\bdelta\b/g, "δ"], [/\bDelta\b/g, "Δ"], [/\balpha\b/g, "α"], [/\bbeta\b/g, "β"],
  [/\btheta\b/g, "θ"], [/\blambda\b/g, "λ"], [/\bomega\b/g, "ω"], [/\bOmega\b/g, "Ω"], [/\btau\b/g, "τ"], [/\bphi\b/g, "φ"],
  [/\bint\b/g, "∫"], [/\bsum\b/g, "∑"], [/\*/g, "×"],
];

/** نهاية المجموعة التي تبدأ عند `i`: قوس كامل، أو حدٌّ واحد مع أسّه */
function group(s: string, i: number): [body: string, next: number, paren: boolean] {
  if (s[i] === "(") {
    let d = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === "(") d++;
      else if (s[j] === ")" && --d === 0) return [s.slice(i + 1, j), j + 1, true];
    }
    return [s.slice(i + 1), s.length, true];
  }
  if (s.startsWith("sqrt(", i)) { const [, n] = group(s, i + 4); return [s.slice(i, n), n, false]; }
  let j = i;
  while (j < s.length && /[\p{L}\p{N}.,'′₀-₉]/u.test(s[j])) {
    j++;
    if (s[j] === "^" || s[j] === "_") { const [, n] = script(s, j + 1); j = n; }
  }
  return [s.slice(i, j), j, false];
}

function script(s: string, i: number): [string, number] {
  if (s[i] === "(") { const [b, n] = group(s, i); return [b, n]; }
  if (s[i] === "{") { const e = s.indexOf("}", i); return e < 0 ? [s.slice(i + 1), s.length] : [s.slice(i + 1, e), e + 1]; }
  const rest = s.slice(i);
  /* شحنة شاردة: `Cu^2+` و `HO^-` ثمّ فراغ أو قوس أو نهاية */
  const ion = /^\d*[+-](?=$|[\s\]),])/.exec(rest);
  if (ion) return [ion[0], i + ion[0].length];
  /* الرقم وحده (H_3O)، والدليل كلمة (v_lim)، والأسّ حرف واحد (e^xy) */
  const m = (s[i - 1] === "_" ? /^(\d+|\p{L}+)/u : /^[+-]?(\d+(?:[.,]\d+)?|\p{L})/u).exec(rest);
  return m ? [m[0], i + m[0].length] : ["", i];
}

export function plainToTex(src: string): string {
  let s = src;
  for (const [re, to] of WORDS) s = s.replace(re, to);
  return conv(s);
}

const AR = /[\u0600-\u06FF]/;
/* `23/12` و`12-15` تاريخ وصفحات لا كسر وطرح */
const FORMULA = /[\^_=<>≤≥≠√→]|sqrt|^[-−]\d|[A-Za-z)]\s*[+\-−*/]\s*[\w(]|[\w)]\s*[+\-−*/]\s*[A-Za-z(]/;

/** قطع الجملة المختلطة: عربيّ، ومعادلة، ونصّ لاتينيّ عاديّ */
export function mixed(line: string): { math: boolean; s: string }[] {
  return line.split(/([^\u0600-\u06FF«»]+)/).filter(Boolean).map((s) => ({ math: !AR.test(s) && FORMULA.test(s.trim()) && /[\w√]/.test(s), s }));
}

/** ما كُتب بأداة الكتابة كما يُخزَّن: الرياضيات فيه معادلات، والعربية حولها كما هي */
export function typedToTex(v: string): string {
  if (/\\|https?:/.test(v)) return v;
  if (!AR.test(v)) return /[\^_]|sqrt|[\w)]\/\(|\)\//.test(v) ? plainToTex(v) : v;
  const runs = mixed(v);
  if (!runs.some((r) => r.math)) return v;
  const out = runs.map((r) => (r.math ? r.s.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, b, c) => a + plainToTex(b) + c) : r.s)).join("");
  return /[\^_{}\\]/.test(out) ? out : `${out}{}`;
}

function conv(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    if (s.startsWith("sqrt", i)) {
      const [b, n] = group(s, i + 4);
      const piece = `\\sqrt{${conv(b)}}`;
      if (s[n] === "/") { const [d, e] = group(s, n + 1); out += `\\frac{${piece}}{${conv(d)}}`; i = e; }
      else { out += piece; i = n; }
      continue;
    }
    if (s[i] === "^" || s[i] === "_") {
      const [b, n] = script(s, i + 1);
      if (n > i + 1) out += `${s[i]}{${conv(b)}}`;
      i = Math.max(n, i + 1);
      continue;
    }
    if (s[i] === "(" || /[\p{L}\p{N}]/u.test(s[i])) {
      const [b, n, paren] = group(s, i);
      /* `f(x)/2`: الدالّة وقوسها بسطٌ واحد لا قوسٌ وحده */
      let end = n, body = b, isCall = false;
      if (!paren && s[n] === "(" && /^[\p{L}]['′]?$|^(sin|cos|tan|ln|log|exp)$/u.test(b)) {
        const [, e] = group(s, n);
        end = e; body = s.slice(i, e); isCall = true;
      }
      if (s[end] === "/" && end + 1 < s.length) {
        const [d, e] = group(s, end + 1);
        out += `\\frac{${isCall ? call(body) : conv(body)}}{${conv(d)}}`;
        i = Math.max(e, end + 1);
        continue;
      }
      out += paren ? `(${conv(b)})` : isCall ? call(body) : plain(b);
      i = Math.max(end, i + 1);
      continue;
    }
    out += s[i++];
  }
  return out;
}

function call(t: string): string {
  const k = t.indexOf("(");
  return `${plain(t.slice(0, k))}(${conv(t.slice(k + 1, -1))})`;
}

/** حدٌّ بلا أقواس: يُحوَّل أسّه ودليله، ولا يُعاد إلى `group` فلا يدور */
function plain(t: string): string {
  let o = "";
  let i = 0;
  while (i < t.length) {
    if (t[i] === "^" || t[i] === "_") {
      const [b, n] = script(t, i + 1);
      o += n > i + 1 ? `${t[i]}{${conv(b)}}` : "";
      i = Math.max(n, i + 1);
    } else o += t[i++];
  }
  return o;
}

/* ── حساب دالّة لرسم منحناها ── لا `eval`: محلّل صغير بالأسبقيّات */

type Fn = (x: number) => number;
const FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs,
};

export function compileFn(src: string): Fn | null {
  const s = src.replace(/^\s*(f|g|h|y)\s*(\(x\))?\s*=/i, "").replace(/\s+/g, "").replace(/[×·]/g, "*").replace(/−/g, "-").replace(/π/g, "pi").replace(/,/g, ".");
  if (!s) return null;
  let i = 0;
  let bad = false;
  const starts = () => i < s.length && /[0-9a-z(.√]/i.test(s[i]);

  const expr = (): Fn => {
    let a = term();
    while (s[i] === "+" || s[i] === "-") {
      const op = s[i++], l = a, r = term();
      a = op === "+" ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
    }
    return a;
  };
  const term = (): Fn => {
    let a = unary();
    for (;;) {
      if (s[i] === "*" || s[i] === "/") {
        const op = s[i++], l = a, r = unary();
        a = op === "*" ? (x) => l(x) * r(x) : (x) => l(x) / r(x);
      } else if (starts()) { const l = a, r = power(); a = (x) => l(x) * r(x); }
      else return a;
    }
  };
  const unary = (): Fn => {
    if (s[i] === "-") { i++; const r = unary(); return (x) => -r(x); }
    if (s[i] === "+") i++;
    return power();
  };
  const power = (): Fn => {
    const b = atom();
    if (s[i] === "^") { i++; const e = unary(); return (x) => Math.pow(b(x), e(x)); }
    return b;
  };
  const atom = (): Fn => {
    if (s[i] === "(") {
      i++; const e = expr();
      if (s[i] === ")") i++; else bad = true;
      return e;
    }
    if (s[i] === "√") { i++; const r = atom(); return (x) => Math.sqrt(r(x)); }
    const num = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (num) { i += num[0].length; const v = parseFloat(num[0]); return () => v; }
    const w = /^(sin|cos|tan|ln|log|exp|sqrt|abs|pi|e|x)/i.exec(s.slice(i));
    if (w) {
      const k = w[0].toLowerCase();
      i += w[0].length;
      if (k === "x") return (x) => x;
      if (k === "pi") return () => Math.PI;
      if (k === "e") return () => Math.E;
      const r = atom();
      return (x) => FUNCS[k](r(x));
    }
    bad = true; i = s.length;
    return () => NaN;
  };
  const f = expr();
  return bad || i < s.length ? null : f;
}
