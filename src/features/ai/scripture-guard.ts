/* ════════════════════════════════════════════════════════════
   حارس القرآن والحديث — لا آية ولا حديث من ذاكرة النموذج

   النموذج اللغوي يكتب الآية «من الذاكرة»، فقد يُسقط كلمة أو يبدّل حركة
   أو يخطئ رقمها. والخطأ هنا غير مقبول بأيّ نسبة. فكلّ نصّ يقدّمه على أنّه
   آية أو حديث يُبحث عنه في المصدر الموثّق (scripture-source.ts):
   - وُجد كما هو ⇐ يُكتب **نصّ المصدر** لا نصّ النموذج، برقم آيته الصحيح.
   - لم يوجد ⇐ يُحذف، ويُحال القارئ إلى المصحف أو كتابه.
   وبلا مصدر (المتصفّح، أو تعذّر الملفّ) يُحذف كلّ نصّ منسوب.

   الحارس نفسه يُطبَّق في أربعة مواضع: محادثة الخبّاشة، وردودها في
   المجتمع، والتطبيق (لأنّه يسأل خادم الموقع)، والمحادثات القديمة عند
   عرضها.

   الميل مقصود: حذف اقتباس سليم خطأ بسيط، وترك آية محرّفة خطأ جسيم.
   ════════════════════════════════════════════════════════════ */

/** السور وعدد آياتها (عدّ الكوفة، المجموع 6236) — للتحقّق من الإحالة فقط */
const SURAHS =
  "الفاتحة:7 البقرة:286 آل_عمران:200 النساء:176 المائدة:120 الأنعام:165 الأعراف:206 الأنفال:75 التوبة:129 يونس:109 هود:123 يوسف:111 الرعد:43 إبراهيم:52 الحجر:99 النحل:128 الإسراء:111 الكهف:110 مريم:98 طه:135 الأنبياء:112 الحج:78 المؤمنون:118 النور:64 الفرقان:77 الشعراء:227 النمل:93 القصص:88 العنكبوت:69 الروم:60 لقمان:34 السجدة:30 الأحزاب:73 سبأ:54 فاطر:45 يس:83 الصافات:182 ص:88 الزمر:75 غافر:85 فصلت:54 الشورى:53 الزخرف:89 الدخان:59 الجاثية:37 الأحقاف:35 محمد:38 الفتح:29 الحجرات:18 ق:45 الذاريات:60 الطور:49 النجم:62 القمر:55 الرحمن:78 الواقعة:96 الحديد:29 المجادلة:22 الحشر:24 الممتحنة:13 الصف:14 الجمعة:11 المنافقون:11 التغابن:18 الطلاق:12 التحريم:12 الملك:30 القلم:52 الحاقة:52 المعارج:44 نوح:28 الجن:28 المزمل:20 المدثر:56 القيامة:40 الإنسان:31 المرسلات:50 النبأ:40 النازعات:46 عبس:42 التكوير:29 الانفطار:19 المطففين:36 الانشقاق:25 البروج:22 الطارق:17 الأعلى:19 الغاشية:26 الفجر:30 البلد:20 الشمس:15 الليل:21 الضحى:11 الشرح:8 التين:8 العلق:19 القدر:5 البينة:8 الزلزلة:8 العاديات:11 القارعة:11 التكاثر:8 العصر:3 الهمزة:9 الفيل:5 قريش:4 الماعون:7 الكوثر:3 الكافرون:6 النصر:3 المسد:5 الإخلاص:4 الفلق:5 الناس:6"
    .split(" ")
    .map((x) => {
      const [name, count] = x.split(":");
      return { name: name.replace("_", " "), count: Number(count) };
    });

export const SURAH_COUNT = SURAHS.length;
export const AYAH_COUNT = SURAHS.reduce((n, s) => n + s.count, 0);

const MARKS = "\\u0610-\\u061a\\u064b-\\u065f\\u0670\\u06d6-\\u06ed\\u0640";
const strip = (s: string) =>
  s.replace(new RegExp(`[${MARKS}]`, "g"), "").replace(/[آأإٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

const BY_NAME = new Map(SURAHS.map((s) => [strip(s.name), s]));

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** إحالة [السورة: رقم] صحيحة الشكل: سورة موجودة ورقم ضمن آياتها */
export function validRef(name: string, from: string, to?: string): string | null {
  const s = BY_NAME.get(strip(name).replace(/^سوره\s+/, "").replace(/\s+/g, " ").trim());
  if (!s) return null;
  const a = Number(digits(from));
  const b = to ? Number(digits(to)) : a;
  if (!(a >= 1 && b >= a && b <= s.count)) return null;
  return `${s.name}: ${a}${b > a ? `-${b}` : ""}`;
}

export const VERSE_PLACEHOLDER = "(اقرأ نصّ الآية من المصحف)";
export const HADITH_PLACEHOLDER = "(اقرأ نصّ الحديث من كتابك المدرسي)";
export const SCRIPTURE_NOTE =
  "📖 حذفتُ نصّاً لم أستطع مطابقته بالمصدر، حتى لا يقع خطأ في آية أو حديث. خذ النصّ من المصحف أو من كتابك المدرسي.";
export const QURAN_CREDIT =
  "📖 نصّ الآيات من المصحف برواية حفص (tanzil.net)، وقد يختلف رقم الآية في مصحف ورش.";

/* ختم غير مرئيّ في آخر كلّ ردّ راجعه الخادم، فلا يعيد المتصفّح حذف ما
   تحقّق منه. يُنزع من كلام النموذج أوّلاً فلا يستطيع أن يختم نفسه. */
const SEAL = "\u200c\u200c";
export const isSealed = (text: string) => text.endsWith(SEAL);

/* ── المصدر الموثّق ── */
interface Hit { text: string; surah: number; from: number; to: number }
export interface ScriptureSource {
  /** كلّ مواضع هذه الكلمات متتابعةً في المصحف */
  verse(phrase: string): Hit[];
  ayah(surah: number, n: number): string | null;
  /** هل في المقطع ثلاث كلمات متتابعة من القرآن؟ (اقتباس محرّف محتمل) */
  echoes(phrase: string): boolean;
  hadith(phrase: string): { text: string; bukhari: number; muslim: number } | null;
}

/** حروف الكلمة للمطابقة: بلا تشكيل ولا علامات وقف ولا فروق إملاء */
function key(word: string): string {
  return word
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200b-\u200f\u2060\ufeff]/g, "")
    .replace(/[آأإٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064a]/g, "").replace(/ء/g, "")
    .replace(/سماوات/g, "سموات").replace(/داوود/g, "داود");
}
const keys = (s: string) => s.split(/\s+/).map(key).filter(Boolean);

interface Line { words: { raw: string; ayah: number }[]; joined: string; at: Map<number, number>; end: Map<number, number> }
/** الكلمات ملصوقة («ياأيها» = «يا أيها») مع حدود كلّ كلمة */
function line(words: { raw: string; ayah: number }[]): Line {
  const at = new Map<number, number>();
  const end = new Map<number, number>();
  let joined = "";
  const used: { raw: string; ayah: number }[] = [];
  for (const w of words) {
    const k = key(w.raw);
    // علامة وقف وحدها: تُلحق بما قبلها فتُعرض معه
    if (!k) { if (used.length) used[used.length - 1] = { ...used[used.length - 1], raw: `${used[used.length - 1].raw} ${w.raw}` }; continue; }
    at.set(joined.length, used.length);
    joined += k;
    end.set(joined.length, used.length);
    used.push(w);
  }
  return { words: used, joined, at, end };
}
function* find(l: Line, needle: string): Generator<[number, number]> {
  for (let i = l.joined.indexOf(needle); i >= 0; i = l.joined.indexOf(needle, i + 1)) {
    const a = l.at.get(i);
    const b = l.end.get(i + needle.length);
    if (a !== undefined && b !== undefined) yield [a, b];
  }
}

export function buildSource(quran: string, hadithJson: string): ScriptureSource {
  const ayat = new Map<string, string>();
  const surahs: { raw: string; ayah: number }[][] = Array.from({ length: SURAH_COUNT + 1 }, () => []);
  for (const row of quran.split("\n")) {
    const m = row.match(/^(\d+)\|(\d+)\|(.+?)\r?$/);
    if (!m) continue;
    const s = Number(m[1]);
    const n = Number(m[2]);
    let parts = m[3].trim().split(/\s+/);
    // Tanzil يضع البسملة في صدر الآية الأولى: ليست منها إلّا في الفاتحة
    if (n === 1 && s !== 1 && s !== 9) parts = parts.slice(4);
    ayat.set(`${s}:${n}`, parts.join(" "));
    for (const raw of parts) surahs[s].push({ raw, ayah: n });
  }
  if (ayat.size !== AYAH_COUNT || SURAHS.some((x, i) => !ayat.has(`${i + 1}:${x.count}`))) throw new Error("incomplete quran");
  const lines = surahs.map(line);
  const triples = new Set<string>();
  for (const l of lines) for (let i = 0; i + 2 < l.words.length; i++) {
    triples.add(`${key(l.words[i].raw)} ${key(l.words[i + 1].raw)} ${key(l.words[i + 2].raw)}`);
  }
  const hadiths = (JSON.parse(hadithJson) as { t: string; b: number; m: number }[]).map((h) => ({
    ...h, line: line(h.t.split(" ").map((raw) => ({ raw, ayah: 0 }))),
  }));
  const slice = (l: Line, a: number, b: number) =>
    l.words.slice(a, b + 1).map((w) => w.raw).join(" ").replace(/^۞\s*/, "").replace(/[\s\u06d6-\u06dc\u06de\u06e9]+$/, "");

  return {
    verse(phrase) {
      const needle = keys(phrase).join("");
      if (needle.length < 5) return [];
      const hits: Hit[] = [];
      lines.forEach((l, s) => {
        for (const [a, b] of find(l, needle)) hits.push({ text: slice(l, a, b), surah: s, from: l.words[a].ayah, to: l.words[b].ayah });
      });
      return hits;
    },
    ayah: (s, n) => ayat.get(`${s}:${n}`) ?? null,
    echoes(phrase) {
      const k = keys(phrase);
      for (let i = 0; i + 2 < k.length; i++) if (triples.has(`${k[i]} ${k[i + 1]} ${k[i + 2]}`)) return true;
      return false;
    },
    hadith(phrase) {
      const k = keys(phrase);
      if (k.length < 4) return null;
      const needle = k.join("");
      for (const h of hadiths) for (const [a, b] of find(h.line, needle)) {
        return { text: slice(h.line, a, b), bukhari: h.b, muslim: h.m };
      }
      return null;
    },
  };
}

const AR = "\\u0621-\\u064a";
/** عدد الكلمات العربية في مقطع */
const words = (s: string) => (strip(s).match(new RegExp(`[${AR}]{2,}`, "g")) ?? []).length;
/** مقطع مشكول تشكيلاً كثيفاً: علامة نصّ منقول */
function vocalised(s: string): boolean {
  const letters = (s.match(new RegExp(`[${AR}]`, "g")) ?? []).length;
  const marks = (s.match(/[\u064b-\u0652\u0670]/g) ?? []).length;
  return letters >= 8 && marks / letters > 0.35;
}

/* ما يسبق الآية أو الحديث مباشرةً (على النصّ المجرّد من التشكيل) */
const VERSE_BEFORE =
  /(قال تعالي|قوله تعالي|يقول تعالي|قال الله|يقول الله|قول الله|قال سبحانه|قوله سبحانه|قوله عز وجل|قال عز وجل|الله تعالي|بقوله|الايه|الايات|ايه|القران الكريم|القران|سوره\s+\S+(\s+\S+)?)[^\n«"“”{﴿]{0,45}$/;
const HADITH_BEFORE =
  /(قال رسول الله|قول رسول الله|يقول رسول الله|قال النبي|قول النبي|يقول النبي|قال الرسول|قول الرسول|صلي الله عليه وسلم|ﷺ|عليه الصلاه والسلام|الحديث|حديث|حديثه|القدسي|خطبه الوداع|حجه الوداع)[^\n«"“”{﴿]{0,60}$/;
const HADITH_AFTER = /^[\s.)\]»"”*]{0,6}[([]?\s*(رواه|اخرجه|متفق عليه|صحيح البخاري|صحيح مسلم|البخاري|مسلم)/;
/* تمهيد صريح: ما بعده نصّ منقول ولا بدّ. أمّا «الآية» و«سورة» و«الحديث»
   فقد يليها مصطلح بين علامتين («أسباب النزول»). */
const STRONG = /(قال|قوله|يقول|قول|بقوله|نص الايه|نص الحديث)[^\n]{0,45}$/;
const REF_AFTER = /^[\s*.،:]{0,4}[([]\s*(?:سوره\s+)?([^\])\d٠-٩:،,\n]{1,22}?)\s*[:،,]?\s*(?:الايه|الايات|ايه)?\s*[:،,]?\s*([\d٠-٩]{1,3})(?:\s*[-–—]\s*([\d٠-٩]{1,3}))?\s*[\])]/;

type Kind = "verse" | "hadith" | null;

/** نقرأ السياق مجرّداً من التشكيل لكن نستبدل في النصّ الأصلي */
function kindOf(inner: string, before: string, after: string, open: string, scripture: boolean, src: ScriptureSource | null): Kind {
  if (open === "﴿") return "verse";
  const n = words(inner);
  if (n < 2) return null;
  // العنوان فوق الاقتباس تمهيد له أيضاً: «## نصّ الخطبة» ثمّ «…» في سطر جديد
  const b = strip(before).replace(/[*_#>]/g, "").replace(/\s*\n\s*/g, " ");
  const a = strip(after).replace(/[*_]/g, "");
  const ref = a.match(REF_AFTER);
  if (ref && validRef(ref[1], ref[2], ref[3])) return "verse";
  if (HADITH_AFTER.test(a)) return "hadith";
  const v = b.match(VERSE_BEFORE);
  const h = b.match(HADITH_BEFORE);
  // مصطلح قصير غير مشكول ولا يشبه القرآن بعد «الآية» أو «الحديث»: ليس نصّاً
  const term = !STRONG.test(b) && n <= 5 && !vocalised(inner) && !!src && !src.echoes(inner);
  if ((v || h) && !term) {
    if (v && h) return (v.index ?? 0) + v[1].length >= (h.index ?? 0) + h[1].length ? "verse" : "hadith";
    return v ? "verse" : "hadith";
  }
  if (open === "{") return "verse";
  if (scripture && n >= 3 && vocalised(inner)) return "verse";
  return null;
}

/** بلا علامات الوقف: آيتان متطابقتان قد يختلف وقفهما */
const noPause = (s: string) => s.replace(/\s*[\u06d6-\u06dc\u06de\u06e9]/g, "");

/** نقل فيه خطأ وإحالته صحيحة: الآية المقصودة نفسها كاملةً من المصحف.
 *  شرطه أن تكون معظم كلماته، بترتيبها، من تلك الآية. */
function wholeAyah(part: string, ref: { surah: number; from: number; to: number }, src: ScriptureSource): string | null {
  if (ref.from !== ref.to) return null;
  const text = src.ayah(ref.surah, ref.from);
  const said = keys(part);
  const real = keys(text ?? "");
  if (!text || said.length < 4 || real.length > 60) return null;
  let i = 0;
  let same = 0;
  for (const w of said) {
    const at = real.indexOf(w, i);
    if (at >= 0) { same += 1; i = at + 1; }
  }
  if (same / said.length < 0.7) return null;
  return `﴿${text.replace(/^۞\s*/, "")}﴾ [${SURAHS[ref.surah - 1].name}: ${ref.from}]`;
}

/** الآية بنصّ المصدر، أو null إن لم تطابقه مطابقة تامّة لا لبس فيها */
function officialVerse(inner: string, ref: RegExpMatchArray | null, src: ScriptureSource): string | null {
  const wanted = ref && validRef(ref[1], ref[2], ref[3]) ? { surah: SURAHS.indexOf(BY_NAME.get(strip(ref[1]).replace(/^سوره\s+/, "").replace(/\s+/g, " ").trim())!) + 1, from: Number(digits(ref[2])), to: Number(digits(ref[3] ?? ref[2])) } : null;
  // الحذف (…) مقبول إن طابق كلّ جزء، وكانت الأجزاء من سورة واحدة مرتّبة
  const parts = inner.split(/\.{2,}|…/).map((p) => p.trim()).filter((p) => key(p.replace(/\s+/g, "")));
  if (!parts.length) return null;
  const out: Hit[] = [];
  for (const part of parts) {
    let hits = src.verse(part);
    if (!hits.length && wanted && parts.length === 1) return wholeAyah(part, wanted, src);
    const prev = out[out.length - 1];
    if (prev) hits = hits.filter((h) => h.surah === prev.surah && h.from >= prev.to);
    if (!hits.length) return null;
    const near = wanted && hits.find((h) => h.surah === wanted.surah && h.from >= wanted.from - 1 && h.to <= wanted.to + 1);
    // عدّة مواضع بلا إحالة: تُقبل إن كان نصّها واحداً تماماً، وبلا رقم
    if (!near && hits.length > 1) {
      if (parts.length > 1 || hits.some((h) => noPause(h.text) !== noPause(hits[0].text))) return null;
      return `﴿${hits[0].text}﴾`;
    }
    out.push(near || hits[0]);
  }
  const a = out[0];
  const z = out[out.length - 1];
  return `﴿${out.map((h) => h.text).join(" … ")}﴾ [${SURAHS[a.surah - 1].name}: ${a.from}${z.to > a.from ? `-${z.to}` : ""}]`;
}

function officialHadith(inner: string, src: ScriptureSource): string | null {
  let h = src.hadith(inner);
  let cut = "";
  if (!h) {
    // الحديث كاملاً لم يطابق: نُثبت أطول مطلع منه مطابق، ونحذف الباقي
    const clauses = inner.match(/[^،,.؛:]*[،,.؛:]|[^،,.؛:]+$/g) ?? [inner];
    for (let n = clauses.length - 1; n > 0 && !h; n--) h = src.hadith(clauses.slice(0, n).join(" "));
    if (!h) return null;
    cut = " …";
  }
  const where = h.bukhari && h.muslim ? "صحيحا البخاري ومسلم" : h.bukhari ? "صحيح البخاري" : "صحيح مسلم";
  return `«${h.text}${cut}» [${where}]`;
}

/** `$…$` فيه كلام عربيّ بلا أوامر LaTeX ليس معادلة: كان يُلصق الكلمات */
export function unwrapArabicMath(text: string): string {
  const fix = (all: string, inner: string) =>
    words(inner.replace(/\\text\s*\{[^}]*\}/g, "")) >= 2 || (words(inner) >= 3 && !/[=^_+]|\\frac|\\sqrt/.test(inner))
      ? inner.replace(/\\text\s*\{([^}]*)\}/g, "$1").replace(/\\[{}]/g, (m) => m[1]).replace(/\\[,;:! ]/g, " ").trim()
      : all;
  return text.replace(/\$\$([\s\S]+?)\$\$/g, fix).replace(/\$(?!\s)([^$\n]*[^$\s])\$/g, fix);
}

export interface GuardResult { text: string; removed: number; verified: number }

export function guardScripture(input: string, src: ScriptureSource | null = null): GuardResult {
  let text = unwrapArabicMath(input.replace(/\u200c{2,}/g, ""));
  let verified = 0;
  let removed = 0;
  let quran = false;
  const scripture = /سوره|ايه|ايات|قران|حديث|تعالي|رسول الله|النبي/.test(strip(text));

  // المعادلات والكود تُعزل: `\{…\}` فيها ليست آية
  const kept: string[] = [];
  text = text.replace(/```[\s\S]*?```|\$\$[\s\S]+?\$\$|\$(?!\s)[^$\n]*[^$\s]\$/g, (m) => {
    kept.push(m);
    return `\uE010${kept.length - 1}\uE011`;
  });

  const done: string[] = [];
  /** النصّ الرسميّ معزولاً عن بقيّة الخطوات، أو العبارة البديلة */
  const put = (kind: Kind, inner: string, ref: RegExpMatchArray | null = null) => {
    const official = !src || !inner ? null : kind === "hadith" ? officialHadith(inner, src) : officialVerse(inner, ref, src);
    if (official) {
      verified += 1;
      if (kind === "verse") quran = true;
      done.push(official);
      return `\uE012${done.length - 1}\uE013`;
    }
    removed += 1;
    return kind === "hadith" ? HADITH_PLACEHOLDER : VERSE_PLACEHOLDER;
  };

  // ١) مقاطع بين علامات
  const quoted = /(﴿)([^﴾]*)(﴾|$)|(\{)([^{}\n]{4,})(\})|(«)([^»]{4,}?)(»)|(“)([^”]{4,}?)(”)|(")([^"\n]{4,}?)(")/g;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(quoted)) {
    const g = m.slice(1).filter((x) => x !== undefined);
    const start = m.index;
    const end = start + m[0].length;
    const before = (out + text.slice(last, start)).slice(-90);
    const inner = g[1] ?? "";
    const after = text.slice(end, end + 60);
    const kind = kindOf(inner, before, after, g[0], scripture, src);
    out += text.slice(last, start);
    last = end;
    if (!kind) { out += m[0]; continue; }
    const ref = after.match(REF_AFTER);
    const good = ref && validRef(ref[1], ref[2], ref[3]) ? ref : null;
    const shown = put(kind, inner, good);
    out += shown;
    // المصدر كتب إحالته الصحيحة: إحالة النموذج بعدها تُحذف
    // وإحالةٌ لنصّ حُذف لأنّه لم يطابق لا يوثق بها هي الأخرى
    if (shown.startsWith("\uE012") || src) {
      const cite = kind === "verse" ? good?.[0] : after.match(/^[\s.]{0,3}[([][^()[\]\n]{2,50}[)\]]/)?.[0];
      if (cite) last = end + cite.length;
    }
  }
  text = out + text.slice(last);

  // ٢) بلا علامات: ما بعد «قال تعالى:» أو «قال رسول الله ﷺ:» إلى آخر السطر
  text = text
    .split("\n")
    .map((line) => {
      const re = /:/g;
      for (let m = re.exec(line); m; m = re.exec(line)) {
        const before = strip(line.slice(0, m.index)).replace(/[*_]/g, "").trimEnd();
        const verse = /(قال تعالي|قوله تعالي|يقول تعالي|قال الله( تعالي)?|يقول الله( تعالي)?|قول الله( تعالي)?|قال سبحانه( وتعالي)?|قوله سبحانه( وتعالي)?|(قال|قوله|يقول) عز وجل|نص الايه|الايه الكريمه)$/.test(before);
        const hadith = /((قال|قول|قوله|يقول) (رسول الله|النبي|الرسول|عليه)?.{0,40}(وسلم|ﷺ|السلام)|قوله ﷺ|(قال|قول|يقول) (رسول الله|النبي|الرسول)|نص الحديث|الحديث الشريف)$/.test(before);
        if (!verse && !hadith) continue;
        const rest = line.slice(m.index + 1);
        if (rest.includes(VERSE_PLACEHOLDER) || rest.includes(HADITH_PLACEHOLDER) || rest.includes("\uE012") || words(rest) < 2) continue;
        // نُبقي الإحالة إن وُجدت في آخر السطر
        const ref = rest.match(/[([][^()[\]\n]{2,40}[)\]]\s*\.?\s*\**$/);
        const quote = ref ? rest.slice(0, ref.index) : rest;
        const shown = put(verse ? "verse" : "hadith", quote.replace(/[*_.]+\s*$/, ""), ref ? ref[0].match(REF_AFTER) : null);
        return `${line.slice(0, m.index + 1)} ${shown}${ref && !src ? ` ${ref[0].trim()}` : ""}`;
      }
      return line;
    })
    .join("\n");

  // ٣) سطر كامل مشكول بكثافة تليه أو يسبقه إحالة إلى سورة
  text = text
    .split("\n")
    .map((line) => {
      if (!scripture || !vocalised(line) || words(line) < 3) return line;
      const m = line.match(/[([]\s*([^\])\d٠-٩:،,\n]{1,22}?)\s*[:،,]\s*([\d٠-٩]{1,3})(?:\s*[-–—]\s*([\d٠-٩]{1,3}))?\s*[\])]/);
      if (!m || !validRef(m[1], m[2], m[3])) return line;
      if (line.includes("\uE012")) return line;
      const head = line.match(/^\s*(?:[-*•>]|\d+[.)])\s*/)?.[0] ?? "";
      const shown = put("verse", line.slice(head.length, m.index).replace(/[*_]/g, ""), m);
      return `${head}${shown}${src ? "" : ` ${m[0]}`}`;
    })
    .join("\n");

  // ٤) نصّ طويل تحت عنوان «نصّ الخطبة/الحديث/الآية»، أو فقرات خطبة نبويّة
  //    بلا علامات اقتباس: يُستبدل المقطع كلّه بعبارة واحدة
  let block: Kind = null;
  let shownBlock = false;
  text = text
    .split("\n")
    .flatMap((line) => {
      const bare = strip(line).replace(/[*_]/g, "").trim();
      const boundary = /^(#{1,6}\s|---|\d+[.)]\s|[-•]\s)/.test(bare) || /:$/.test(bare);
      const title = boundary || (line.trim().startsWith("**") && line.trim().endsWith("**"));
      if (title && words(bare) <= 14) {
        block = /(نص|متن)\s.{0,25}(خطبه|حديث|احاديث)/.test(bare) ? "hadith" : /(نص|متن)\s.{0,25}(ايه|ايات|سوره)/.test(bare) ? "verse" : null;
        shownBlock = false;
        return [line];
      }
      if (!bare || bare.includes("\uE012")) return [line];
      const sermon = scripture && /(^|[\s«"“])(ايها الناس|يا ايها الناس|اللهم (فا)?شهد|اللهم اشهد|الا هل بلغت)/.test(bare);
      const inBlock = block && !boundary && words(bare) >= 4 && !/^(ملاحظه|شرح|المعني|هذا|هذه|يستفاد|تدل|يدل|وردت|ورد)/.test(bare);
      if (!sermon && !inBlock) return [line];
      if (bare === VERSE_PLACEHOLDER || bare === HADITH_PLACEHOLDER) return [line];
      if (shownBlock) return [];
      shownBlock = true;
      return [put(sermon ? "hadith" : block, "")];
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

  // ٥) إحالة إلى سورة أو رقم غير موجودين: نحذفها
  text = text.replace(/[[(]\s*(سورة\s+)?([^\])[(\d٠-٩:،,\n]{1,22}?)\s*:\s*([\d٠-٩]{1,3})(?:\s*[-–—]\s*([\d٠-٩]{1,3}))?\s*[\])]/g,
    (all, _s, name: string, a: string, b?: string) => {
      const known = BY_NAME.has(strip(name).trim());
      if (!known) return all;
      return validRef(name, a, b) ? all : `[سورة ${name.trim()}]`;
    });

  text = text.replace(/\uE010(\d+)\uE011/g, (_m, i: string) => kept[Number(i)] ?? "");
  text = text.replace(/\uE012(\d+)\uE013/g, (_m, i: string) => done[Number(i)] ?? "");
  if (quran && !text.includes(QURAN_CREDIT)) text = `${text.trimEnd()}\n\n${QURAN_CREDIT}`;
  if (removed && !text.includes(SCRIPTURE_NOTE)) text = `${text.trimEnd()}\n\n${SCRIPTURE_NOTE}`;
  return { text, removed, verified };
}

/** هل يستحقّ الردّ تحميل المصحف؟ معظم الأسئلة رياضيات وفيزياء */
export function mentionsScripture(text: string): boolean {
  return /[﴿﴾]/.test(text) || /سوره|ايه|ايات|قران|حديث|تعالي|رسول|النبي|البخاري|وسلم|ﷺ/.test(strip(text));
}

/** للخادم: يراجع الردّ بالمصدر ويختمه */
export function sealScripture(reply: string, src: ScriptureSource | null): string {
  return guardScripture(reply, src).text.trimEnd() + SEAL;
}

/** للمتصفّح: الردّ المختوم يُعرض كما هو، والقديم يُراجع بلا مصدر */
export function displayScripture(text: string): string {
  return isSealed(text) ? text.slice(0, -SEAL.length) : guardScripture(text).text;
}
