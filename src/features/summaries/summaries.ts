/* ════════════════════════════════════════════════════════════
   ملخّصات BacZone — شعبة ← مادّة ← وحدة ← دروس

   المصدر: `summaries-data.json`، يولّده `scripts/import-summaries.py`
   من حزمة المكتبة (تحديث بالمعرّف والبصمة، لا إضافة مكرّرة). لا تعدّله
   يدوياً: أعد تشغيل السكربت على الحزمة الجديدة.

   الملخّص الواحد قد يخدم عدّة شعب (العربية للآداب واللغات مثلاً): يظهر
   في صفحة كلّ شعبة، وصفحته الأصلية (canonical) واحدة — تحت أوّل شعبة له —
   فلا يرى محرّك البحث نسخاً مكرّرة.

   أسماء الدروس من `curriculum.ts` نفسه الذي يستعمله متتبّع الدروس —
   `lessons` هنا معرّفاتها فقط، فلا يفترق الاسمان أبداً.
════════════════════════════════════════════════════════════ */
import RAW from "./summaries-data.json";
import { LESSONS, type Lesson } from "@/features/study/curriculum";
import { BRANCHES } from "@/features/calculator/branches";

export interface Summary {
  id: string;
  slug: string;
  title: string;
  subject: string;
  unit: string;
  unitNo: number;
  streams: string[];
  track: string;
  lessons: string[];
  /** معامل المادّة في كلّ شعبة من شعب الملخّص */
  coef: Record<string, number>;
  pages: number;
  sha256: string;
  version: string;
  addedAt: string;
  updatedAt: string;
}

export const SUMMARIES = RAW as Summary[];

export interface SummaryStream {
  slug: string;
  name: string;
  color: string;
}

/* نفس روابط حاسبة المعدّل (/calculate/<slug>) — شعبة واحدة باسم واحد في الموقع كلّه */
export const SUMMARY_STREAMS: SummaryStream[] = BRANCHES.map((b) => ({ slug: b.slug, name: b.ar, color: b.color }));

export function streamBySlug(slug: string): SummaryStream | null {
  return SUMMARY_STREAMS.find((s) => s.slug === slug) ?? null;
}
export function streamByName(name: string): SummaryStream | null {
  return SUMMARY_STREAMS.find((s) => s.name === name) ?? null;
}

export function summaryBySlug(slug: string): Summary | null {
  return SUMMARIES.find((s) => s.slug === slug) ?? null;
}

/** الشعبة التي تُنسب إليها الصفحة الأصلية للملخّص */
export function primaryStream(s: Summary): SummaryStream {
  return streamByName(s.streams[0]) ?? SUMMARY_STREAMS[0];
}

export function summaryPath(s: Summary, stream?: SummaryStream): string {
  return `/summaries/${(stream ?? primaryStream(s)).slug}/${s.slug}`;
}

/** رابط الملفّ؛ `v` يتغيّر مع البصمة فيُكسر الكاش بعد كلّ تحديث */
export function summaryFile(s: Summary): string {
  return `/summaries/files/${s.slug}.pdf?v=${s.sha256.slice(0, 10)}`;
}

const LESSON_BY_ID = new Map(LESSONS.map((l) => [l.id, l]));
export function lessonsOf(s: Summary): Lesson[] {
  return s.lessons.map((id) => LESSON_BY_ID.get(id)).filter((l): l is Lesson => !!l);
}

export interface SubjectGroup {
  /** المعرّف هو نسخة المنهج: «التكنولوجيا» في تقني رياضي أربع نسخ لأربعة اختصاصات */
  track: string;
  subject: string;
  coef: number;
  units: Summary[];
  lessons: number;
}

/** موادّ الشعبة مرتّبة بالمعامل ثمّ بالاسم، ووحدات كلّ مادّة بترتيبها في البرنامج */
export function subjectsOfStream(stream: SummaryStream): SubjectGroup[] {
  const groups = new Map<string, SubjectGroup>();
  for (const s of SUMMARIES) {
    if (!s.streams.includes(stream.name)) continue;
    const g = groups.get(s.track) ?? { track: s.track, subject: s.subject, coef: s.coef[stream.name] ?? 0, units: [], lessons: 0 };
    g.units.push(s);
    g.lessons += s.lessons.length;
    groups.set(s.track, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, units: g.units.sort((a, b) => a.unitNo - b.unitNo) }))
    .sort((a, b) => b.coef - a.coef || a.subject.localeCompare(b.subject, "ar"));
}

export function streamStats(stream: SummaryStream) {
  const subjects = subjectsOfStream(stream);
  return {
    subjects: subjects.length,
    units: subjects.reduce((n, g) => n + g.units.length, 0),
    lessons: subjects.reduce((n, g) => n + g.lessons, 0),
  };
}

/** «درس واحد / درسان / 5 دروس / 12 درساً» */
export function lessonsWord(n: number): string {
  if (n === 1) return "درساً واحداً";
  if (n === 2) return "درسين";
  return `${n} ${n >= 3 && n <= 10 ? "دروس" : "درساً"}`;
}

/** «صفحتان / 6 صفحات / 12 صفحة» */
export function pagesWord(n: number): string {
  if (n === 2) return "صفحتان";
  return `${n} ${n >= 3 && n <= 10 ? "صفحات" : "صفحة"}`;
}

/** وصف الصفحة من بيانات موثوقة (لا من نصّ PDF المستخرَج — العربي فيه يتشوّش) */
export function summaryDescription(s: Summary): string {
  const titles = lessonsOf(s).map((l) => l.title);
  const shown = (titles.length <= 5 ? titles : titles.slice(0, 4)).join("، ");
  const more = titles.length > 5 ? "، وغيرها" : "";
  return `ملخّص ${s.subject} لبكالوريا 2027 — الوحدة ${s.unitNo}: ${s.unit}. يغطّي ${lessonsWord(titles.length)} (${shown}${more}) في ${s.pages === 2 ? "صفحتين" : pagesWord(s.pages)} PDF مجّانية — ${s.streams.length > 1 ? "لشعب" : "لشعبة"} ${s.streams.join("، ")}.`;
}

export const SUMMARIES_UPDATED = SUMMARIES.reduce((d, s) => (s.updatedAt > d ? s.updatedAt : d), "");

/** اسم الوحدة بلا التكرار «الوحدة الأولى:» (العنوان الأصلي «ملخص الوحدة 1: الوحدة الأولى: …») */
export function unitName(s: Summary): string {
  return s.unit.replace(/^الوحدة\s+[^:]{1,20}:\s*/, "").trim() || s.unit;
}

/** لغة محتوى الملخّص — اللغات الأجنبية تُكتب بلغتها (اتّجاه وفهرسة صحيحان) */
export function summaryLang(s: Summary): string {
  const p = s.track.split("-")[0];
  return ({ en: "en", fr: "fr", esp: "es", ger: "de", ita: "it" } as Record<string, string>)[p] ?? "ar";
}

/** «علوم تجريبية» حين تخصّ المادّة شعبة أو شعبتين — تمييز «رياضيات علوم» عن «رياضيات تقني» في البحث */
export function streamsLabel(s: Summary): string {
  return s.streams.length <= 2 ? s.streams.join(" و") : "كل الشعب العلمية والأدبية";
}

export function summarySeoTitle(s: Summary): string {
  return `ملخص ${unitName(s)} — ${s.subject} ${s.streams.length <= 2 ? streamsLabel(s) + " " : ""}بكالوريا 2027 PDF`;
}
