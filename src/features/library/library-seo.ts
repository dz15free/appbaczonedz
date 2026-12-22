import "server-only";

/* ════════════════════════════════════════════════════════════
   صفحات المكتبة العامّة (/resources) — المصدر والشروط

   المكتبة (`library`) خلف تسجيل الدخول، وصفحتها `/library` noindex.
   هذه الصفحات تجعل ما يستحقّ منها **عامّاً قابلاً للفهرسة**، لكلّ مصدر
   صفحة بعنوان ووصف ونصّ مكتوب له، مع معاينة الملفّ.

   البيانات في عقدة منفصلة `librarySeo/<معرّف المصدر>`:
   - لا يكتبها العميل أبداً (لا قاعدة لها في Firebase، فالقراءة والكتابة
     من المتصفّح مرفوضتان افتراضياً). يكتبها الخادم وحده بسرّ قاعدة
     البيانات، بعد التحقّق أنّ الطالب أدمن (`/api/library/seo`).
     فالأستاذ يضيف إلى المكتبة كما كان، والنشر في محرّكات البحث قرار
     الإدارة وحدها.
   - **كلّ مصدر مجّاني له صفحة تلقائياً** منذ لحظة إضافته (طلب الإدارة):
     عنوانها ووصفها ونصّها يُبنى من بيانات المصدر نفسه (العنوان، المادّة،
     الفصل، الوصف) برابط ثابت `/resources/<المادّة>-<معرّفه>`، ويُبلَّغ
     IndexNow عند الإضافة. فإن كتب الأدمن سجلّ SEO للمصدر حلّ محلّ
     المولَّد، والرابط التلقائي يُحوَّل نهائياً (308) إلى رابطه الجديد؛
     وإن أخفاه (`published: false`) خرج من الصفحات والخريطة.
   - لا صفحة إلّا لمصدر موجود، غير مدفوع، له رابط http. فحذف المصدر أو
     تحويله إلى مدفوع يُسقط صفحته (404) ويُخرجها من الخريطة دون خطوة
     إضافية — والمدفوع لا يُعرض أبداً ولو وُجد له سجلّ.
   ════════════════════════════════════════════════════════════ */

export interface LibraryRow {
  subject?: string;
  chapter?: string;
  title?: string;
  description?: string;
  fileUrl?: string;
  isPaid?: boolean;
  uploaderId?: string;
  uploaderName?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface LibrarySeoRow {
  slug: string;
  /** عنوان الصفحة في نتائج البحث (<title>) — حتى 70 حرفاً تقريباً */
  seoTitle: string;
  /** العنوان الظاهر في الصفحة (H1) */
  h1: string;
  /** الوصف التعريفي (meta description) — حتى 160 حرفاً تقريباً */
  description: string;
  /** نصّ الصفحة: فقرات يفصلها سطر فارغ، و«- » لعنصر قائمة، و«## » لعنوان فرعي */
  body: string;
  /** محتوى الملفّ أو المجلّد كما هو في Drive (أسماء الملفّات) */
  contents?: string[];
  /** من أعدّ المحتوى أو نشره أوّلاً — يُذكر في الصفحة */
  source?: string;
  /** الشعب المعنيّة، بأسمائها كما في حاسبة المعدّل */
  streams?: string[];
  keywords?: string[];
  published: boolean;
  publishedAt?: number;
  updatedAt: number;
  approvedBy?: string;
}

export interface LibraryPage extends LibrarySeoRow {
  id: string;
  /** الرابط التلقائي — يبقى صالحاً ويُحوَّل إلى `slug` حين يختلف */
  autoSlug: string;
  /** true: الصفحة مولَّدة من بيانات المصدر، لم يكتب لها الأدمن نصّاً */
  generated: boolean;
  subject: string;
  subjectLabel: string;
  chapter: string;
  fileUrl: string;
  createdAt: number;
}

/* نفس معرّفات المواد في المكتبة (`subjects-store`)؛ الاسم هنا للصفحات
   العامّة التي تُصيَّر على الخادم بلا قراءة سجلّ المواد. */
export const SUBJECT_LABELS: Record<string, string> = {
  arabic: "اللغة العربية وآدابها",
  islamic: "العلوم الإسلامية",
  math: "الرياضيات",
  science: "علوم الطبيعة والحياة",
  physics: "العلوم الفيزيائية",
  philosophy: "الفلسفة",
  "history-geo": "التاريخ والجغرافيا",
  french: "اللغة الفرنسية",
  english: "اللغة الإنجليزية",
  amazigh: "اللغة الأمازيغية",
  law: "القانون",
  accounting: "التسيير المحاسبي والمالي",
  economics: "الاقتصاد والمناجمنت",
  spanish: "اللغة الإسبانية",
  german: "اللغة الألمانية",
  italian: "اللغة الإيطالية",
  "elec-eng": "الهندسة الكهربائية",
  "mech-eng": "الهندسة الميكانيكية",
  "process-eng": "هندسة الطرائق",
  "civil-eng": "الهندسة المدنية",
};

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const DB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
const SECRET = process.env.FIREBASE_DB_SECRET || "";

async function read<T>(path: string): Promise<T | null> {
  if (!DB || !SECRET) return null;
  try {
    const res = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(SECRET)}`, {
      next: { revalidate: 3600, tags: ["library-seo"] },
    });
    if (!res.ok) return null;
    return (await res.json()) as T | null;
  } catch {
    return null;
  }
}

/** هل يُسمح بنشر هذا المصدر صفحةً عامّة؟ (مجّاني وله رابط) */
export function isPublishable(row: LibraryRow | null | undefined): row is LibraryRow {
  return !!row && row.isPaid !== true && typeof row.fileUrl === "string" && /^https?:\/\//.test(row.fileUrl.trim());
}

/** الرابط التلقائي الثابت لمصدر: المادّة + معرّفه في القاعدة */
export function autoSlug(id: string, subject?: string): string {
  const sub = (subject || "bac").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const key = id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `${sub}-${key}`.replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
}

const GENERIC_DESC = /^(ملف|ملفّ|مجلد|مجلّد) (PDF|ملفات|ملفّات)/;

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).trim()}…`;
}

/* نصائح المراجعة حسب طبيعة المادّة — تُضاف إلى الصفحات المولَّدة */
const STUDY_TIP: Record<string, string> = {
  math: "اقرأ الخاصية أو الطريقة أوّلاً، ثمّ طبّقها مباشرة على تمرين من مواضيع البكالوريا السابقة دون النظر إلى الحلّ، وارجع إلى الملخّص عند كلّ تعثّر.",
  physics: "راجع القوانين والوحدات مع شروط تطبيقها، ثمّ حلّ تمريناً كاملاً من البكالوريا وتأكّد من التحليل البُعدي ومن رسم البيانات.",
  science: "حوّل كلّ فقرة إلى رسم تخطيطي أو جدول مقارنة، وتدرّب على صياغة النصّ العلمي لأنّه الجزء الأكثر تنقيطاً في موضوع البكالوريا.",
  arabic: "ثبّت الظواهر البلاغية والإعرابية بأمثلة من النصوص المقرّرة، وتدرّب على أسئلة البناء الفكري واللغوي كما تُطرح في البكالوريا.",
  islamic: "احفظ النصوص الشرعية بدقّة مع شرح مفرداتها، ورتّب الأفكار في مخطّط قبل المقالة، فالمصحّح يكافئ الاستشهاد الصحيح والتنظيم.",
  philosophy: "استخرج من كلّ درس الإشكالية والمواقف وحججها والنقد، ثمّ تدرّب على كتابة مقالة كاملة بطريقة جدلية أو مقارنة أو استقصائية.",
  "history-geo": "احفظ التواريخ والمصطلحات والشخصيات في بطاقات قصيرة، ثمّ اكتب فقرة تركيبية لأنّ أسئلة البكالوريا تجمع بين الحفظ والتحليل.",
  french: "راجع قواعد اللغة والروابط المنطقية بأمثلة من النصوص المدروسة، ثمّ تدرّب على موضوع بكالوريا كامل: الفهم، ودراسة النصّ، والتعبير الكتابي.",
  english: "راجع قواعد كلّ وحدة ومفرداتها، ثمّ تدرّب على موضوع بكالوريا كامل: فهم النصّ، واستكشافه، والتعبير الكتابي.",
};
const DEFAULT_TIP = "اقرأ الملفّ على مراحل قصيرة، ولخّص كلّ جزء بكلماتك، ثمّ اختبر نفسك بمواضيع البكالوريا السابقة لتعرف ما بقي عليك.";

function generatedSeo(id: string, row: LibraryRow, subjectLabel: string): LibrarySeoRow {
  const title = (row.title || "").replace(/\s+/g, " ").trim();
  const chapter = (row.chapter || "").trim();
  const desc = (row.description || "").replace(/\s+/g, " ").trim();
  const usefulDesc = desc.length >= 25 && !GENERIC_DESC.test(desc) ? desc : "";
  const hasBac = /بكالوريا|باك|bac/i.test(title);
  const where = `مادة ${subjectLabel}${chapter && !title.includes(chapter) ? ` — ${chapter}` : ""}`;
  const seoTitle = clip(`${title}${hasBac ? "" : " بكالوريا"} PDF`, 70);
  const description = clip(
    usefulDesc
      ? `${title}: ${usefulDesc}`
      : `${title} في ${where}، مصدر مجاني لتلاميذ السنة الثالثة ثانوي المقبلين على البكالوريا في الجزائر، للمعاينة والتحميل بصيغة PDF.`,
    158,
  );
  const body = [
    `يضمّ هذا المصدر «${title}» في ${where}، وهو موجّه لتلاميذ السنة الثالثة ثانوي الذين يحضّرون لشهادة البكالوريا في الجزائر. أضافه فريق BacZone أو أحد الأساتذة إلى المكتبة بعد مراجعة رابطه، وهو متاح مجاناً للمعاينة مباشرة في هذه الصفحة أو للفتح والتحميل من Google Drive.`,
    usefulDesc ? `## عن الملفّ\n\n${usefulDesc}` : "",
    `## كيف تستفيد منه في المراجعة\n\n${STUDY_TIP[row.subject || ""] ?? DEFAULT_TIP}`,
    `تجد في آخر الصفحة مصادر أخرى في ${subjectLabel}، وفي BacZone ملخّصات الدروس وحاسبة المعدّل وتقويم المراجعة — كلّها مجانية.`,
  ].filter(Boolean).join("\n\n");
  return {
    slug: autoSlug(id, row.subject),
    seoTitle, h1: title, description, body,
    published: true,
    publishedAt: row.createdAt,
    updatedAt: row.updatedAt ?? row.createdAt ?? 0,
  };
}

/** كلّ الصفحات: سجلّات الأدمن أوّلاً، والمولَّدة لبقيّة المصادر المجّانية — الأحدث أوّلاً */
export async function getLibraryPages(): Promise<LibraryPage[]> {
  const [seo, lib] = await Promise.all([
    read<Record<string, LibrarySeoRow>>("librarySeo"),
    read<Record<string, LibraryRow>>("library"),
  ]);
  const out: LibraryPage[] = [];
  const used = new Set<string>();
  for (const [id, row] of Object.entries(lib ?? {})) {
    if (!isPublishable(row)) continue;
    const s = seo?.[id];
    if (s && s.published === false) continue; // أخفاه الأدمن
    const subject = row.subject || "";
    const subjectLabel = SUBJECT_LABELS[subject] ?? subject;
    const custom = !!(s?.published && s.slug && SLUG_RE.test(s.slug));
    const rec = custom ? s! : generatedSeo(id, row, subjectLabel);
    if (!rec.h1 || used.has(rec.slug)) continue;
    used.add(rec.slug);
    out.push({
      ...rec,
      id,
      autoSlug: autoSlug(id, row.subject),
      generated: !custom,
      subject,
      subjectLabel,
      chapter: row.chapter || "",
      fileUrl: row.fileUrl!.trim(),
      createdAt: row.createdAt ?? rec.publishedAt ?? rec.updatedAt,
    });
  }
  return out.sort((a, b) => (b.publishedAt ?? b.createdAt ?? 0) - (a.publishedAt ?? a.createdAt ?? 0));
}

/** الصفحة برابطها، أو برابطها التلقائي (فيُحوَّل المستدعي إلى `slug`) */
export async function getLibraryPage(slug: string): Promise<LibraryPage | null> {
  if (!SLUG_RE.test(slug)) return null;
  const all = await getLibraryPages();
  return all.find((p) => p.slug === slug) ?? all.find((p) => p.autoSlug === slug) ?? null;
}

export function resourcePath(p: { slug: string }): string {
  return `/resources/${p.slug}`;
}

/* ── روابط Google Drive ── */
export type DriveRef = { kind: "file" | "folder"; id: string } | null;

export function driveRef(url: string): DriveRef {
  const file = url.match(/drive\.google\.com\/file\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
  if (file) return { kind: "file", id: file[1] };
  const folder = url.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{20,})/);
  if (folder) return { kind: "folder", id: folder[1] };
  const open = url.match(/drive\.google\.com\/open\?id=([\w-]{20,})/);
  if (open) return { kind: "file", id: open[1] };
  return null;
}

/** رابط المعاينة المضمَّنة: عارض Drive للملفّ، وقائمة المجلّد للمجلّد */
export function previewUrl(url: string): string | null {
  const d = driveRef(url);
  if (!d) return null;
  return d.kind === "file"
    ? `https://drive.google.com/file/d/${d.id}/preview`
    : `https://drive.google.com/embeddedfolderview?id=${d.id}#list`;
}

/** رابط التحميل المباشر — للملفّ وحده (المجلّد يُفتح في Drive) */
export function downloadUrl(url: string): string | null {
  const d = driveRef(url);
  return d?.kind === "file" ? `https://drive.google.com/uc?export=download&id=${d.id}` : null;
}

/* ── نصّ الصفحة ── */
export type BodyBlock = { t: "p"; text: string } | { t: "h"; text: string } | { t: "ul"; items: string[] };

/** يحوّل النصّ المكتوب في لوحة الإدارة إلى كتل بسيطة (بلا HTML، فلا حقن) */
export function parseBody(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  for (const chunk of body.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.every((l) => l.startsWith("- "))) {
      blocks.push({ t: "ul", items: lines.map((l) => l.slice(2).trim()) });
    } else if (lines.length === 1 && lines[0].startsWith("## ")) {
      blocks.push({ t: "h", text: lines[0].slice(3).trim() });
    } else {
      blocks.push({ t: "p", text: lines.join(" ") });
    }
  }
  return blocks;
}
