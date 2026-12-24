import type { PaidItemType } from "@/features/paid/paid-access";

/* رابط كلّ عنصر مدفوع في مكان واحد: رسالة الشراء، وصفحة نجاح الدفع،
   ولوحة إرسال الكود تقرأه من نصّ الرسالة. */
export function itemPath(type: PaidItemType, id: string): string {
  if (type === "room") return `/rooms/${id}`;
  if (type === "course") return `/courses/${id}`;
  return `/library?item=${id}`;
}

/** آخر رابط عنصر في نصّ (رسالة تلميذ أو رابط لصقته الإدارة) */
export function parseItemLink(text: string): { type: PaidItemType; id: string } | null {
  const all = [...text.matchAll(/\/(rooms|courses)\/([\w-]{6,80})|\/library\?item=([\w-]{6,80})/g)];
  const m = all[all.length - 1];
  if (!m) return null;
  if (m[3]) return { type: "library", id: m[3] };
  return { type: m[1] === "rooms" ? "room" : "course", id: m[2] };
}
