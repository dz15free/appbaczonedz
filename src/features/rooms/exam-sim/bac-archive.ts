/* ════════════════════════════════════════════════════════════
   حوليات البكالوريا في المحاكاة — ربط أسماء المحاكي بأسماء الأرشيف

   المحاكي يسمّي «العلوم الفيزيائية» و«تاريخ وجغرافيا»… والأرشيف
   يسمّيها «الفيزياء» و«التاريخ والجغرافيا». الجدول هنا يوحّدها؛
   والبيانات نفسها تُحمَّل كسولاً من `bac-archive-data`.
════════════════════════════════════════════════════════════ */

import { solutionInPaper } from "@/features/annales/annales";
import type { SimExam } from "@/features/rooms/exam-sim/exam-data";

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

export function sessionLabel(key: string): string {
  const year = key.slice(0, 4);
  if (key.endsWith("-exp")) return `بكالوريا ${year} · الدورة الاستثنائية`;
  if (key.endsWith("-part")) return `بكالوريا ${year} · الدورة الجزئية`;
  return `بكالوريا ${year}`;
}

const drive = (id: string) => `https://drive.google.com/file/d/${id}/preview`;

/** مواضيع البكالوريا الرسمية لهذه المادّة في هذه الشعبة — الأحدث أوّلاً. */
export async function archiveExams(specKey: string, subjectName: string): Promise<SimExam[]> {
  const stream = STREAM[specKey];
  if (!stream) return [];
  const { BAC_ARCHIVE } = await import("@/features/rooms/exam-sim/bac-archive-data");
  const rows = BAC_ARCHIVE[`${stream}|${SUBJECT[subjectName] ?? subjectName}`] ?? [];
  return rows.map(([session, id, sol]) => ({
    label: sessionLabel(session),
    source: "bac",
    examUrl: drive(id),
    /* 🐛 كانت `null` حين لا ملفّ حلّ منفصل، فظهرت 1156 ورقة «بدون حل»
       وحلّها في آخر ملفّ الموضوع نفسه (كما يعرضها التطبيق: «الموضوع
       والحلّ»). هذا حتى 2024؛ ومن 2025 غياب ملفّ الحلّ = لا حلّ. */
    solutionUrl: sol ? drive(sol) : solutionInPaper(session) ? drive(id) : null,
    solutionInPaper: solutionInPaper(session, sol),
    duration: null,
  }));
}
