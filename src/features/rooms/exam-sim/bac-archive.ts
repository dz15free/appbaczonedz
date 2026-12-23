/* ════════════════════════════════════════════════════════════
   حوليات البكالوريا في المحاكاة — ربط أسماء المحاكي بأسماء الأرشيف

   المحاكي يسمّي «العلوم الفيزيائية» و«تاريخ وجغرافيا»… والأرشيف
   يسمّيها «الفيزياء» و«التاريخ والجغرافيا». الجدول هنا يوحّدها.

   🐛 كان للمحاكاة نسخة ثانية من الجدول توقّفت عند 2025، فلم تظهر
   مواضيع 2026 وهي في صفحة الحوليات. المصدر الآن واحد: جدول الحوليات.
════════════════════════════════════════════════════════════ */

import { loadCatalog, sessionLabel, solutionInPaper } from "@/features/annales/annales";
import { toPreviewUrl, type SimExam } from "@/features/rooms/exam-sim/exam-data";

const STREAM: Record<string, string> = {
  math: "رياضيات",
  science: "علوم تجريبية",
  tech_elec: "تقني رياضي",
  tech_civil: "تقني رياضي",
  tech_mech: "تقني رياضي",
  tech_process: "تقني رياضي",
  management: "تسيير واقتصاد",
  literature: "آداب وفلسفة",
  lang_german: "لغات أجنبية",
  lang_spanish: "لغات أجنبية",
  lang_italian: "لغات أجنبية",
};

const SUBJECT: Record<string, string> = {
  "العلوم الفيزيائية": "الفيزياء",
  "العلوم الطبيعية": "العلوم الطبيعية والحياة",
  "اللغة العربية": "اللغة العربية وآدابها",
  "تاريخ وجغرافيا": "التاريخ والجغرافيا",
  "التسيير المحاسبي والمالي": "المحاسبة",
};

/** مواضيع البكالوريا الرسمية لهذه المادّة في هذه الشعبة — الأحدث أوّلاً. */
export async function archiveExams(specKey: string, subjectName: string): Promise<SimExam[]> {
  const stream = STREAM[specKey], subject = SUBJECT[subjectName] ?? subjectName;
  const { papers } = await loadCatalog();
  return papers
    .filter((p) => p.stream === stream && p.subject === subject)
    .sort((a, b) => Number(b.session.slice(0, 4)) - Number(a.session.slice(0, 4)))
    .map((p) => {
      const examUrl = toPreviewUrl(p.links[0]);
      return {
        label: `بكالوريا ${sessionLabel(p.session)}`,
        source: "bac",
        examUrl,
        /* حتى 2024 الحلّ في آخر ملفّ الموضوع؛ ومن 2025 غياب ملفّ الحلّ = لا حلّ */
        solutionUrl: p.solution ? toPreviewUrl(p.solution) : solutionInPaper(p.session) ? examUrl : null,
        solutionInPaper: p.solutionInPaper,
        duration: null,
      };
    });
}
