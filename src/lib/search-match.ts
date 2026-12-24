/* ════════════════════════════════════════════════════════════
   مطابقة البحث — بأيّ كلمة لا ببداية الاسم وحدها

   «sara» تجد «prof sara maths»، و«المتتاليات» تجد «ملخّص متتاليات».
   • كلّ كلمة كتبها الباحث يجب أن تجد كلمة تبدأ بها (أو تحتويها).
   • بلا تشكيل ولا همزات ولا فرق حروف كبيرة وصغيرة.
   • العربية واللاتينية تلتقيان بالنطق: «sara» و«سارة»، «mohamed» و«محمد».
   • خطأ حرف واحد يُغتفر في الكلمات الطويلة، بترتيب أدنى.

   النسخة نفسها في التطبيق: lib/domain/services/search_match.dart
   ════════════════════════════════════════════════════════════ */

export function normText(s: string): string {
  return s
    .normalize("NFKD").replace(/[\p{M}ـ]/gu, "").toLowerCase()
    .replace(/ٱ/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const isArabic = (w: string) => /[\u0600-\u06FF]/.test(w);
const AR: Record<string, string> = {
  ا: "a", ب: "b", ت: "t", ث: "t", ج: "j", ح: "h", خ: "K", د: "d", ذ: "d", ر: "r", ز: "z", س: "s", ش: "X", ص: "s", ض: "d",
  ط: "t", ظ: "d", ع: "", غ: "G", ف: "f", ق: "k", ك: "k", ل: "l", م: "m", ن: "n", ه: "h", و: "u", ي: "i", ء: "",
};

/** نطق الكلمة بحروف واحدة، عربيةً كانت أو لاتينية */
function sound(w: string): string {
  const s = isArabic(w)
    ? [...w.replace(/ه$/, "ا")].map((c) => AR[c] ?? c).join("")
    : w.replace(/e$/, "").replace(/ch|sh/g, "X").replace(/kh/g, "K").replace(/gh/g, "G").replace(/th/g, "t").replace(/dh/g, "d")
      .replace(/dj/g, "j").replace(/ph/g, "f").replace(/ou|oo|o|w/g, "u").replace(/[cq]/g, "k").replace(/ee|e|y/g, "i");
  return s.replace(/(.)\1+/g, "$1");
}
const bones = (s: string) => s.replace(/[aiu]/g, "");

/** هل تختلف الكلمتان بحرف واحد بعد الأوّل؟ («محمد» و«أحمد» اسمان لا خطأ كتابة) */
function oneOff(a: string, b: string): boolean {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}

function wordScore(q: string, raw: string): number {
  const words = raw.startsWith("ال") && raw.length > 4 ? [raw, raw.slice(2)] : [raw];
  let best = 0;
  for (const w of words) {
    if (w === q) return 4;
    if (w.startsWith(q)) best = Math.max(best, 3);
    else if (q.length >= 3 && w.includes(q)) best = Math.max(best, 1.5);
    else if (isArabic(q) !== isArabic(w) && q.length >= 3) {
      const a = sound(q), b = sound(w);
      if (a.length >= 3 && a === b) best = Math.max(best, 2.8);
      else if (a.length >= 3 && b.startsWith(a)) best = Math.max(best, 2.2);
      else if (bones(a).length >= 3 && bones(a) === bones(b)) best = Math.max(best, 1.8);
    } else if (q.length >= 5 && (oneOff(q, w) || (w.length > q.length && oneOff(q, w.slice(0, q.length))))) best = Math.max(best, 1);
  }
  return best;
}

/** صفر: لا مطابقة. والأعلى أقرب. */
export function matchScore(query: string, text: string): number {
  const q = normText(query), t = normText(text);
  if (!q || !t) return 0;
  const words = t.split(" ");
  let sum = 0;
  const parts = q.split(" ");
  for (const p of parts) {
    let best = 0;
    for (let i = 0; i < words.length; i++) {
      /* الكلمة الأولى أولى قليلاً: «sara» قبل «prof sara» */
      const s = wordScore(p.startsWith("ال") && p.length > 4 ? p.slice(2) : p, words[i]);
      if (s) best = Math.max(best, s + (i === 0 ? 0.3 : 0));
    }
    if (!best) return 0;
    sum += best;
  }
  return sum / parts.length + (t === q ? 2 : t.startsWith(q) ? 1 : 0);
}

/** الأقرب أوّلاً. `texts` حقول العنصر بترتيب أهمّيتها: الاسم ثمّ ما دونه */
export function rank<T>(query: string, items: Iterable<T>, texts: (x: T) => (string | null | undefined)[], limit: number, bonus?: (x: T) => number): T[] {
  const out: { x: T; s: number }[] = [];
  for (const x of items) {
    const f = texts(x);
    let s = 0;
    f.forEach((t, i) => { if (t) s = Math.max(s, matchScore(query, t) * (i === 0 ? 1 : 0.6)); });
    if (s) out.push({ x, s: s + (bonus?.(x) ?? 0) });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, limit).map((o) => o.x);
}
