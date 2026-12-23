/* ════════════════════════════════════════════════════════════
   بنية المدوّنة — ولماذا عقدتان لا واحدة

   المشكلة التي تحلّها هذه البنية: صفحة الفهرس تعرض عشرين مقالاً. لو
   كان نصّ كل مقال داخل سجلّه لَنزّل الخادمُ **نصوص المقالات العشرين
   كاملةً** ليعرض عناوينها — عشرات الكيلوبايتات لتُقرأ منها الأسطر
   الأولى. ولذلك:

     blog/index/{id}    ← بطاقة خفيفة: عنوان، رابط، مقتطف، صورة، حالة
     blog/content/{id}  ← جسم المقال (HTML) — لا يُقرأ إلّا في صفحته

   والفصل ليس تحسيناً مبكّراً: هو الفرق بين فهرسٍ يُبنى في ٣٠ms وآخر
   يُبنى في ثانية، وبين باقة Firebase مجّانية تكفي وأخرى تنفد.

   ── القراءة العامّة بلا سرّ ──
   عقدة `blog` مقروءة علناً بالقواعد (كما `guide` تماماً)، فتُقرأ من
   الخادم عبر REST بلا مفتاح ولا حزمة Firebase. والكتابة للأدمن وحده.

   ── الروابط القديمة ──
   `oldSlugs` تُرافق كل مقال. تغييرُ الرابط بعد الفهرسة يقتل ترتيبه
   في Google ما لم يُحوَّل تحويلاً دائماً — فنحفظ ما مضى ونُحوّل إليه
   بـ301 بدل أن نُعطي 404.
   ════════════════════════════════════════════════════════════ */

export type PostStatus = "draft" | "published";

/** البطاقة الخفيفة — تُقرأ في الفهرس وخريطة الموقع */
export interface BlogIndexEntry {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  /** صورة الغلاف: رابط مطلق */
  cover?: string;
  /** نصّ بديل للصورة — إلزاميّ للوصولية ولا يُترك فارغاً */
  coverAlt?: string;
  labels?: string[];
  status: PostStatus;
  /** بالميلي ثانية */
  publishedAt?: number;
  updatedAt?: number;
  authorName?: string;
  /** دقائق القراءة المقدَّرة — تُحسب عند الحفظ لا عند العرض */
  readMinutes?: number;
  /** روابط سابقة لهذا المقال — تُحوَّل إليه بـ301 */
  oldSlugs?: string[];
  /* ── سيو ── */
  seoTitle?: string;
  seoDescription?: string;
  /** رابط أساسيّ مخصّص — يُترك فارغاً في الأغلب */
  canonical?: string;
  /** يمنع الفهرسة لهذا المقال وحده */
  noindex?: boolean;
}

/** جسم المقال — يُقرأ في صفحته وحدها */
export interface BlogContent {
  html: string;
}

export interface BlogPost extends BlogIndexEntry {
  html: string;
}

/** التصنيفات المعروضة في الفهرس */
export const BLOG_LABELS: { id: string; label: string }[] = [
  { id: "organize", label: "تنظيم المراجعة" },
  { id: "subjects", label: "حسب المادّة" },
  { id: "branches", label: "حسب الشعبة" },
  { id: "mindset", label: "المهارات والنفسية" },
  { id: "tools", label: "أدوات BacZone" },
];

export function labelName(id: string): string {
  return BLOG_LABELS.find((l) => l.id === id)?.label ?? id;
}

/** رابط نظيف من عنوان عربي أو لاتيني */
export function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    /* المحارف العربية تبقى: رابط عربي مقروء أفضل من ترجمة صوتية
       مشوّهة، والمتصفّحات تُرمّزه تلقائياً. */
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/** تقدير دقائق القراءة من HTML — يُحسب مرّةً عند الحفظ */
export function estimateReadMinutes(html: string): number {
  const words = html.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  /* ١٨٠ كلمة/دقيقة: العربية أبطأ قراءةً من الإنجليزية (٢٢٠) */
  return Math.max(1, Math.round(words / 180));
}

/* ── مدّة القراءة ──
   🐛 المقالات المستوردة قديماً تحمل قيمة مخزّنة خاطئة: «7 دقائق» على مقال من 400
   كلمة (دقيقتان) و«دقيقتان» على مقال من 750. صفحة المقال تحسبها الآن من نصّه
   بالمعيار نفسه الذي يحفظ به المحرّر (estimateReadMinutes). */
export function readingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

type Dated = Pick<BlogIndexEntry, "publishedAt" | "updatedAt">;

/** تاريخ التحديث إن كان حقيقيّاً (بعد يوم من النشر على الأقلّ)، وإلّا 0 */
export function realUpdate(p: Dated): number {
  return p.updatedAt && p.publishedAt && p.updatedAt - p.publishedAt > 86_400_000 ? p.updatedAt : 0;
}

/** التاريخ الذي يراه القارئ على البطاقة، وبه وحده تُرتَّب القوائم */
export const postDate = (p: Dated): number => realUpdate(p) || p.publishedAt || p.updatedAt || 0;

/** من الأجدد إلى الأقدم بيوم الجزائر، وفي اليوم الواحد الأحدث نشراً أوّلاً */
export function byNewest(a: Dated, b: Dated): number {
  const day = (p: Dated) => Math.floor((postDate(p) + 3_600_000) / 86_400_000);
  return day(b) - day(a) || (b.publishedAt ?? 0) - (a.publishedAt ?? 0);
}

/** «15 ديسمبر 2026» أو «حُدّث في 23 ديسمبر 2026» */
export function postDateLabel(p: Dated): string {
  const ms = postDate(p);
  if (!ms) return "";
  const d = new Intl.DateTimeFormat("ar-DZ", { year: "numeric", month: "long", day: "numeric", timeZone: "Africa/Algiers" }).format(new Date(ms));
  return realUpdate(p) ? `حُدّث في ${d}` : d;
}

/** «دقيقة» · «دقيقتان» · «3 دقائق» · «11 دقيقة» — العدد العربي يغيّر معدوده */
export function minutesLabel(n: number): string {
  if (n <= 1) return "دقيقة واحدة";
  if (n === 2) return "دقيقتان";
  return n <= 10 ? `${n} دقائق` : `${n} دقيقة`;
}

/* «يُضاف درس جديد كلّ يومين» كان وعداً مكتوباً باليد لا يعرف ما نُشر فعلاً:
   الجدولة كانت تتوقّف أسابيع (1 ← 19 نوفمبر) والجملة باقية. الآن تقول الصفحة
   ما حدث فعلاً: تاريخ آخر درس منشور، محسوباً من الدروس نفسها. */
export function latestLessonLine(posts: { publishedAt?: number }[]): string {
  const last = Math.max(0, ...posts.map((p) => p.publishedAt ?? 0));
  if (!last) return "";
  const d = new Date(last).toLocaleDateString("ar-DZ", { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn", timeZone: "Africa/Algiers" });
  return `آخر درس أُضيف في ${d}.`;
}
