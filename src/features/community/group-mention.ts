/* ════════════════════════════════════════════════════════════
   الإشارة الجماعية: @الأساتذة، @التلاميذ، @الجميع — للإدارة وحدها

   من يكتبها من غير الإدارة تظهر شارةً في نصّه ولا يصل إشعار إلى أحد:
   الخادم (api/community/group-mention) يتحقّق من الدور قبل الإرسال.

   ملفّ نقيّ (لا متصفّح ولا قاعدة) لأنّ الواجهة والخادم يقرآن الكلمات
   نفسها، فلا يختلفان في من يُشعَر.
   ════════════════════════════════════════════════════════════ */

export type Audience = "teachers" | "students" | "all";

export const GROUP_MENTIONS: { audience: Audience; name: string; hint: string }[] = [
  { audience: "teachers", name: "الأساتذة", hint: "كلّ أساتذة المنصّة" },
  { audience: "students", name: "التلاميذ", hint: "كلّ التلاميذ" },
  { audience: "all", name: "الجميع", hint: "التلاميذ والأساتذة معاً" },
];

const WORDS: Record<string, Audience> = {
  "الأساتذة": "teachers", "الاساتذة": "teachers",
  "التلاميذ": "students",
  "الجميع": "all", "الكل": "all", "الكلّ": "all", all: "all",
};
/* الأطول أوّلاً، وحدّ الكلمة بعدها: لا تُلتقط `@allan` ولا `@الجميعي` */
const WORD = Object.keys(WORDS).sort((a, b) => b.length - a.length).join("|");
const FIND = new RegExp(`(^|\\s)@(${WORD})(?=\\s|$|[.,!?؟،؛:)])`, "gi");

/** من تشملهم إشارات هذا النصّ. «الجميع» تكفي وحدها، والفئتان معاً = الجميع. */
export function audienceOf(text: string): Audience | null {
  const found = new Set<Audience>();
  for (const m of (text ?? "").matchAll(FIND)) found.add(WORDS[m[2].toLowerCase()]);
  if (found.has("all") || found.size === 2) return "all";
  return found.values().next().value ?? null;
}

/** تقطيع للعرض: المقاطع ذات `group` تُرسم شارة */
export function splitGroupMentions(text: string): { text: string; group?: string }[] {
  const out: { text: string; group?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(FIND)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start > at) out.push({ text: text.slice(at, start) });
    const word = m[2];
    out.push({ text: `@${word}`, group: GROUP_MENTIONS.find((g) => g.audience === WORDS[word.toLowerCase()])!.name });
    at = start + word.length + 1;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** النصّ بلا الإشارات الجماعية — لنصّ الإشعار */
export function withoutGroupMentions(text: string): string {
  return text.replace(FIND, "$1").replace(/\s+/g, " ").trim();
}

/** هل يخصّ هذا الدورَ؟ الحسابات القديمة بلا `role` تلاميذ. */
export function inAudience(role: unknown, audience: Audience): boolean {
  if (audience === "all") return true;
  if (audience === "teachers") return role === "teacher";
  return role !== "teacher" && role !== "admin";
}
