/* ════════════════════════════════════════════════════════════
   الخبّاشة في المجتمع — منطق الردّ (بلا شبكة، قابل للاختبار)

   تلميذ ينشر سؤالاً ⇐ الخبّاشة تقرأه وتردّ عليه تعليقاً تحته:
   تُجيب بعناية، وتُرشد إلى الدليل أو الأداة المناسبة في المنصّة.

   حدود صارمة، لأنّ الردّ علنيّ وكلّ ردّ طلبٌ مدفوع للنموذج:
   - مرشّح أوّلي بلا نموذج (`looksLikeQuestion`): منشور بلا علامة
     سؤال ولا صيغة سؤال لا يصل إلى النموذج أصلاً.
   - والنموذج نفسه يقرّر: «SKIP» لما ليس سؤالاً دراسياً، أو لما لا
     يملك ما يُجيب به بثقة.
   - ردّ واحد لكلّ منشور، وحدّ يومي لكلّ تلميذ (في المسار).
   - الروابط: لا يُنشر إلّا رابط من خريطة المنصّة (`cleanReply`).
   - تنبيه «قد يخطئ» ثابت يُلحَق بكلّ ردّ — لا يُترك للنموذج.
   ════════════════════════════════════════════════════════════ */

import { curriculumKnowledge } from "@/features/ai/curriculum-knowledge";
import { KHABBASHA_SYSTEM } from "@/features/ai/khabbasha-system";
import { guardScripture, type ScriptureSource } from "@/features/ai/scripture-guard";
import { platformKnowledge, allowedPaths, SITE } from "@/features/ai/platform-knowledge";

/** هويّة الخبّاشة في التعليقات: authorId ثابت لا يطابق أيّ حساب */
export const KHABBASHA_UID = "khabbasha";
export const KHABBASHA_NAME = "الخبّاشة";
export const KHABBASHA_ROLE = "bot";

/** ردود الخبّاشة على منشورات التلميذ الواحد في 24 ساعة */
export const DAILY_LIMIT = 5;

export const DISCLAIMER =
  "🤖 ردّ آلي من الخبّاشة، وقد يخطئ: تأكّد منه مع أستاذك أو زملائك قبل أن تعتمد عليه.";

const QUESTION_WORDS = [
  "كيف", "كيفاش", "كفاش", "واش", "وش", "علاش", "لماذا", "لما", "ماذا", "ما هو", "ما هي", "ماهو", "ماهي",
  "هل", "متى", "وقتاش", "اين", "أين", "وين", "شكون", "من يعرف", "شكون يعرف", "ساعدوني", "عاونوني",
  "ساعدني", "نحتاج", "احتاج", "أحتاج", "نصيحة", "نصائح", "انصحوني", "اشرح", "اشرحو", "حل التمرين",
  "حلّ التمرين", "سؤال", "استفسار", "ما الفرق", "واشنو", "قداش", "كم", "comment", "pourquoi", "how", "what",
];

/** مرشّح أوّلي رخيص: هل يبدو المنشور سؤالاً أو طلب مساعدة؟ */
export function looksLikeQuestion(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 10 || t.length > 3000) return false;
  if (/[؟?]/.test(t)) return true;
  const lower = ` ${t.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, "")} `;
  return QUESTION_WORDS.some((w) => lower.includes(` ${w.replace(/[ًٌٍَُِّْـ]/g, "")} `)
    || lower.startsWith(` ${w.replace(/[ًٌٍَُِّْـ]/g, "")}`));
}

const COMMUNITY_RULES = `
═══ وضع المجتمع — ردّ علنيّ على منشور ═══
تقرئين الآن منشوراً كتبه تلميذ في مجتمع BacZone، وردّك سيُنشر تعليقاً علنياً تحته يراه الجميع.

أوّلاً قرّري: هل المنشور سؤال دراسي، أو طلب نصيحة في المراجعة أو التنظيم أو التوجيه، أو سؤال عن المنصّة، وتستطيعين الإجابة عنه بثقة؟
- إن لم يكن كذلك (تحيّة، مشاركة إنجاز، رأي، مزاح، إعلان، طلب صداقة أو تواصل، موضوع شخصي أو حسّاس، سؤال موجّه لشخص بعينه، أو خارج الدراسة) فاكتبي الكلمة SKIP وحدها.
- وإن كان سؤالاً لا تملكين ما يكفي للإجابة عنه بثقة (معطيات ناقصة، صورة غير مقروءة، معلومة لا تعرفينها يقيناً) فاكتبي SKIP وحدها.

إن أجبتِ:
- الدقّة أوّلاً: أعيدي التحقّق من كلّ خطوة حساب ومن كلّ معلومة قبل كتابتها. لا تخترعي أرقاماً ولا تواريخ ولا أسماء.
- الطول: مختصر ومفيد، بين 40 و220 كلمة. ادخلي في الجواب مباشرة.
- نصّ عاديّ بلا Markdown: لا ** ولا # ولا جداول. أسطر قصيرة، و«-» للنقاط و«1.» للخطوات.
- المعادلات بـ LaTeX: $…$ داخل السطر و$$…$$ في سطر مستقلّ.
- أرشديه إلى ما ينفعه في المنصّة من «خريطة المنصّة» أدناه: الدليل أو الأداة أو قسم الدليل المناسب، برابطه الكامل كما هو حرفياً (رابط إلى ثلاثة على الأكثر). للأسئلة عن طريقة المراجعة ضعي دليل مراجعة شعبته إن عُرفت، وإلّا صفحة الأدلّة.
- لا تكتبي أيّ رابط غير موجود في الخريطة، ولا روابط مواقع أخرى.
- خاطبيه بالمذكّر ما لم يظهر من كلامه غير ذلك.
- لا تكتبي تنبيهاً عن احتمال الخطأ ولا توقيعاً: يُضافان تلقائياً.
- إن احتاج متابعة مفصّلة فادعيه إلى محادثة الخبّاشة: ${SITE}/aibot

═══ خريطة المنصّة ═══
`;

export function communitySystemPrompt(question = "", track = ""): string {
  return `${KHABBASHA_SYSTEM}\n═══ المنهاج الجزائري ═══\n${curriculumKnowledge(track, question)}\n${COMMUNITY_RULES}${platformKnowledge()}`;
}

export function postPrompt(post: { text: string; subject?: string }): string {
  const subject = post.subject ? `\nالمادّة التي اختارها الكاتب: ${post.subject}` : "";
  return `منشور التلميذ:${subject}\n"""\n${post.text.slice(0, 3000)}\n"""`;
}

/** هل قرّر النموذج ألّا يردّ؟ */
export function isSkip(reply: string): boolean {
  const t = reply.trim();
  return !t || /^SKIP\b/i.test(t) || t.length < 20;
}

/**
 * ينظّف الردّ قبل نشره:
 * - يُسقط رموز Markdown التي لا تُعرض في التعليقات (** و__ و#).
 * - يُبقي روابط المنصّة المعروفة وحدها، ويُسقط غيرها (المختلَق والخارجي).
 * - يقصّ الطول ويُلحق التنبيه الثابت.
 */
export function cleanReply(reply: string, allowed: Set<string> = allowedPaths(), source: ScriptureSource | null = null): string {
  let t = reply.replace(/\r/g, "").trim();
  t = t.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
  t = t.replace(/^#{1,6}\s*/gm, "");
  // روابط Markdown [نصّ](رابط) ⇐ «نصّ: رابط»
  t = t.replace(/\[([^\]]{1,80})\]\((https?:\/\/[^\s)]+)\)/g, "$1: $2");
  t = t.replace(/https?:\/\/[^\s)«»"'<>]+/g, (raw) => {
    const url = raw.replace(/[.,،؛:!؟?]+$/, "");
    const tail = raw.slice(url.length);
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, "");
      if (host !== "baczone.app") return tail;
      const path = u.pathname.replace(/\/+$/, "") || "/";
      return allowed.has(path) ? `${SITE}${path}${u.hash}${tail}` : tail;
    } catch {
      return tail;
    }
  });
  t = t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (t.length > 2400) t = `${t.slice(0, 2400).replace(/\s+\S*$/, "")}…`;
  // بعد القصّ لا قبله: آية مقطوعة في وسطها لا تُنشر
  t = guardScripture(t, source).text;
  return `${t}\n\n${DISCLAIMER}`;
}
