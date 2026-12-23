import type { GlyphName } from "@/features/rooms/qism/glyph";
import { ALL_SUBJECTS } from "@/lib/constants";
import { mathSubject } from "@/features/rooms/qism/laws";

/* الزرّان الظاهران في حافّة الطباشير حسب المادّة: ما يستعمله أستاذها
   في كلّ حصّة، بضغطة واحدة ودون فتح الحقيبة. */
export interface Quick { id: string; label: string; glyph: GlyphName }

const EQ: Quick = { id: "eq", label: "معادلة", glyph: "fx" };
const CURVE: Quick = { id: "curve", label: "منحنى", glyph: "graph" };
const TABLE: Quick = { id: "table", label: "جدول", glyph: "table" };

const OTHER: Record<string, Quick[]> = {
  science: [EQ, { id: "chain", label: "مخطّط", glyph: "flag" }],
  accounting: [EQ, { id: "t", label: "حساب T", glyph: "table" }], economics: [EQ, CURVE], law: [{ id: "law", label: "خطوات", glyph: "flag" }, TABLE],
  "history-geo": [{ id: "time", label: "خطّ زمني", glyph: "clock" }, { id: "cmp", label: "مقارنة", glyph: "table" }],
  philosophy: [{ id: "dial", label: "مقالة", glyph: "flag" }, { id: "args", label: "حجّة ونقدها", glyph: "table" }],
  arabic: [{ id: "study", label: "دراسة نصّ", glyph: "flag" }, { id: "irab", label: "إعراب", glyph: "table" }],
  islamic: [{ id: "lesson", label: "هيكل الدرس", glyph: "flag" }, { id: "def", label: "تعريفات", glyph: "table" }],
  french: [{ id: "plan", label: "Plan", glyph: "flag" }, { id: "gram", label: "Tableau", glyph: "table" }],
  english: [{ id: "plan", label: "Plan", glyph: "flag" }, { id: "gram", label: "Table", glyph: "table" }],
};
OTHER.amazigh = OTHER.arabic;
for (const l of ["spanish", "german", "italian"]) OTHER[l] = [{ id: "plan", label: "مخطّط", glyph: "flag" }, TABLE];

/** الغرف القديمة تحفظ اسم المادّة لا معرّفها */
export const subjectId = (s?: string | null) => ALL_SUBJECTS.find((k) => k.name === s)?.id ?? s ?? null;

export function quickFor(subject?: string | null): Quick[] {
  const id = subjectId(subject);
  if (id && OTHER[id]) return OTHER[id];
  return !id || mathSubject(id) ? [EQ, CURVE] : [TABLE, EQ];
}
