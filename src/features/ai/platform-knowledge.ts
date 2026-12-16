/* ════════════════════════════════════════════════════════════
   ما تعرفه الخبّاشة عن المنصّة — خريطة BacZone كنصّ واحد

   تُبنى من المصدرين اللذين يقرأهما التلميذ نفسه، فلا تتأخّر عنهما:
   - دليل المنصّة (/help) — GUIDE في features/help/guide-data.ts
   - أدلّة المراجعة والتوجيه (/guides/…) — GUIDES في guides-data.ts
   وقائمة ثابتة قصيرة لأدوات الموقع وأقسامه الرئيسية.

   القاعدة نفسها التي يقوم عليها الدليل: لا نصف ما لا تفعله المنصّة.
   ولذلك لا تُعطى الخبّاشة روابط إلّا من هنا، ويُتحقَّق من كلّ رابط في
   ردّها قبل نشره (`allowedPaths`).
   ════════════════════════════════════════════════════════════ */

import { GUIDE } from "@/features/help/guide-data";
import { GUIDES } from "@/features/guides/guides-data";
import { SUMMARY_STREAMS } from "@/features/summaries/summaries";

export const SITE = "https://baczone.app";

const PAGES: { path: string; what: string }[] = [
  { path: "/calculate", what: "حاسبة معدّل البكالوريا لكلّ الشعب بالمعاملات الرسمية" },
  { path: "/tools/weighted-average", what: "حاسبة المعدّل الموزون للتوجيه الجامعي" },
  { path: "/specialties", what: "دليل التخصّصات الجامعية: البحث عن تخصّص ومعرفة الشعب المقبولة فيه" },
  { path: "/guides", what: "أدلّة المراجعة لكلّ شعبة وأدلّة التوجيه" },
  { path: "/summaries", what: "ملخّصات البكالوريا المجّانية (PDF) لكلّ الموادّ، وحدةً بوحدة، مفتوحة بلا حساب" },
  { path: "/annales", what: "حوليات البكالوريا 2008–2026 بحلولها لكلّ الشعب والمواد، مع علامة «أنجزته» والتقدّم في كلّ مادّة، بلا حساب" },
  ...SUMMARY_STREAMS.map((s) => ({ path: `/summaries/${s.slug}`, what: `ملخّصات شعبة ${s.name}: كلّ موادّها ووحداتها` })),
  { path: "/library", what: "المكتبة: الحوليات (مواضيع البكالوريا السابقة بحلولها) وملفّات الأساتذة" },
  { path: "/tools/exam-simulator", what: "محاكاة الامتحان: موضوع حقيقي بوقته الرسمي ثمّ التصحيح بالحلّ النموذجي" },
  { path: "/tools/pomodoro", what: "مؤقّت التركيز (بومودورو)" },
  { path: "/tools/study-planner", what: "مخطّط المراجعة" },
  { path: "/tools/tasks", what: "مهامي: قائمة مهامّ المراجعة" },
  { path: "/tools/flashcards", what: "البطاقات التعليمية للحفظ" },
  { path: "/tools/youtube-channels", what: "دليل قنوات يوتيوب المفيدة لكلّ مادّة" },
  { path: "/rooms", what: "الغرف: مراجعة جماعية بالصوت والسبورة والدردشة ومشاركة الشاشة من الحاسوب، وحصص الأساتذة" },
  { path: "/community", what: "المجتمع: منشورات وأسئلة وتعليقات بين التلاميذ والأساتذة" },
  { path: "/aibot", what: "الخبّاشة: المساعدة الذكية لشرح الدروس وحلّ التمارين ووضع الخطط" },
  { path: "/help", what: "دليل المنصّة: كيف يعمل كلّ قسم خطوة بخطوة" },
];

/** المسارات التي يحقّ للخبّاشة أن تضع روابطها (بلا #) */
export function allowedPaths(): Set<string> {
  const set = new Set<string>(PAGES.map((p) => p.path));
  for (const g of GUIDES) set.add(`/guides/${g.slug}`);
  set.add("/help");
  return set;
}

let cached = "";

/** الخريطة نصّاً للنموذج — تُبنى مرّة في عمر الخادم */
export function platformKnowledge(): string {
  if (cached) return cached;
  const lines: string[] = [];

  lines.push("## أقسام الموقع الرئيسية");
  for (const p of PAGES) lines.push(`- ${SITE}${p.path} — ${p.what}`);

  lines.push("", "## أدلّة المراجعة والتوجيه (اقرأ الدليل الكامل في الرابط)");
  for (const g of GUIDES) {
    lines.push(`- ${SITE}/guides/${g.slug} — ${g.title}: ${clip(g.description, 160)}`);
    for (const s of g.sections) lines.push(`  · ${s.title}: ${SITE}/guides/${g.slug}#${s.id}`);
  }

  lines.push("", "## دليل المنصّة (كيف يعمل كلّ قسم)");
  for (const c of GUIDE) {
    lines.push(`### ${c.title}`);
    for (const s of c.sections) {
      const where = s.where ? ` أين: ${clip(s.where, 120)}` : "";
      lines.push(`- ${s.title} (${SITE}/help#${s.id}): ${clip(s.lead, 220)}${where}`);
    }
  }

  cached = lines.join("\n");
  return cached;
}

function clip(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
