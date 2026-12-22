/* ════════════════════════════════════════════════════════════
   ما تعرفه الخبّاشة عن المنهاج — من بيانات المنصّة نفسها

   المصدر الوحيد: `features/study/curriculum.ts` (البرنامج الذي يراه
   التلميذ في «تقدّمي الدراسي»). لا يُكتب هنا درس بخطّ اليد.

   شعبة السائل تُعطى كاملةً درساً درساً. وبقيّة الشعب تُعطى للسؤال الذي
   يذكرها، فلا يُرسل 508 دروس مع كلّ «شكراً».
   ════════════════════════════════════════════════════════════ */

import { STREAMS, partOf, subjectsOf, tracksOf, unitsOf } from "@/features/study/curriculum";

/** تطبيع عربيّ خفيف للمقارنة: بلا تشكيل ولا اختلاف همزات */
export function fold(s: string): string {
  return s
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

/** كلمات تدلّ على المادّة كما يكتبها التلاميذ */
const SUBJECT_HINTS: [RegExp, string][] = [
  [/شريعه|اسلاميه|تربيه اسلام|علوم اسلام/, "العلوم الإسلامية"],
  [/تاريخ|جغرافيا|اجتماعيات/, "التاريخ والجغرافيا"],
  [/رياضيات|ماط|math/, "الرياضيات"],
  [/فيزياء|فيزيا|كيمياء|physi/, "العلوم الفيزيائية"],
  [/علوم الطبيعه|علوم طبيعيه|بيولوجيا|svt/, "علوم الطبيعة والحياة"],
  [/فلسف/, "الفلسفة"],
  [/فرنسيه|فرونسي|francais|français/, "اللغة الفرنسية"],
  [/انجليزي|انقليزي|english|anglais/, "اللغة الإنجليزية"],
  [/لغه عربيه|ادب عربي|العربيه وادابها|بلاغه|نصوص ادبيه/, "اللغة العربية وآدابها"],
  [/محاسب/, "التسيير المحاسبي والمالي"],
  [/مناجمنت|اقتصاد/, "الاقتصاد والمناجمنت"],
  [/قانون/, "القانون"],
  [/اسباني/, "اللغة الإسبانية"],
  [/الماني/, "اللغة الألمانية"],
  [/ايطالي/, "اللغة الإيطالية"],
  [/هندسه كهربائيه|كهرباء تقني/, "التكنولوجيا — هندسة كهربائية"],
  [/هندسه ميكانيكيه/, "التكنولوجيا — هندسة ميكانيكية"],
  [/هندسه مدنيه/, "التكنولوجيا — هندسة مدنية"],
  [/هندسه الطرائق/, "التكنولوجيا — هندسة الطرائق"],
];

const STREAM_HINTS: [RegExp, string][] = [
  [/علوم تجريبيه|سيونس|\bse\b/, "علوم تجريبية"],
  [/شعبه رياضيات|ماطيم/, "رياضيات"],
  [/تقني رياضي|تقني/, "تقني رياضي"],
  [/تسيير واقتصاد|جيستيون|gestion/, "تسيير واقتصاد"],
  [/اداب وفلسفه|شعبه ادب/, "آداب وفلسفة"],
  [/لغات اجنبيه|شعبه لغات/, "لغات أجنبية"],
];

export function subjectsMentioned(text: string): string[] {
  const t = fold(text);
  return [...new Set(SUBJECT_HINTS.filter(([re]) => re.test(t)).map(([, s]) => s))];
}

export function streamsMentioned(text: string): string[] {
  const t = fold(text);
  return STREAM_HINTS.filter(([re]) => re.test(t)).map(([, s]) => s);
}

/** برنامج مادّة في شعبة: الوحدات ودروسها مرقّمة بترتيب المنهاج */
export function subjectProgramme(stream: string, subject: string): string {
  const lines: string[] = [];
  let n = 0;
  for (const { unit, lessons } of unitsOf(stream, subject)) {
    const items = lessons.map((l) => {
      n += 1;
      const part = partOf(l);
      return `${n}. ${l.title}${part ? ` (${part})` : ""} [ف${l.trimester}]`;
    });
    lines.push(`  - ${unit}: ${items.join(" ؛ ")}`);
  }
  return n ? `### ${subject} (${n} درساً)\n${lines.join("\n")}` : "";
}

/** المنهاج المناسب لهذا السؤال وهذا السائل */
export function curriculumKnowledge(track: string, question: string): string {
  const own = STREAMS.includes(track) ? track : "";
  const asked = streamsMentioned(question).filter((s) => s !== own);
  const subjects = subjectsMentioned(question);
  const out: string[] = [
    "رقم الدرس هو ترتيبه في برنامج المادّة، و[ف1] تعني الفصل الأوّل.",
    "موادّ كلّ شعبة:",
    ...STREAMS.map((s) => `- ${s}: ${subjectsOf(s).join("، ")}`),
  ];

  if (own) {
    out.push("", `## برنامج شعبة السائل كاملاً: ${own}`);
    for (const s of subjectsOf(own)) out.push(subjectProgramme(own, s));
  }

  // شعبة أخرى مذكورة: موادّها المسؤول عنها، أو كلّها إن لم تُحدَّد مادّة
  for (const stream of asked.slice(0, 2)) {
    const list = subjectsOf(stream).filter((s) => !subjects.length || subjects.includes(s));
    if (!list.length) continue;
    out.push("", `## برنامج شعبة ${stream}`);
    for (const s of list) out.push(subjectProgramme(stream, s));
  }

  // مادّة مذكورة ولا تُدرَّس في شعبة السائل، أو سائل بلا شعبة (أستاذ مثلاً):
  // كلّ نسخة منهاج لهذه المادّة مرّة واحدة.
  if (!asked.length) {
    for (const subject of subjects) {
      if (own && subjectsOf(own).includes(subject)) continue;
      const seen = new Set<string>();
      for (const stream of STREAMS) {
        const t = tracksOf(stream).find((x) => x.subject === subject);
        if (!t || seen.has(t.id)) continue;
        seen.add(t.id);
        out.push("", `## ${subject} — برنامج: ${t.streams.join("، ")}`, subjectProgramme(stream, subject));
      }
    }
  }
  return out.filter((l, i) => l || i > 0).join("\n");
}
