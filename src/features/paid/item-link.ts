import type { PaidItemType } from "@/features/paid/paid-access";

/* رابط كلّ عنصر مدفوع في مكان واحد: رسالة الشراء، وصفحة نجاح الدفع،
   ولوحة إرسال الكود تقرأه من نصّ الرسالة. */
export function itemPath(type: PaidItemType, id: string): string {
  if (type === "room") return `/rooms/${id}`;
  if (type === "course") return `/courses/${id}`;
  return `/library?item=${id}`;
}

/* رابط البيع: صفحة يقرؤها من لا حساب له، ولا يخطفها التطبيق. روابط
   `/rooms` و`/library` و`/courses` تُفتح في تطبيق Android إن كان مثبّتاً،
   ولا شراء هناك؛ فمن يُرسَل ليشتري يُرسَل إلى `/buy`. */
export const sellPath = (type: PaidItemType, id: string) => `/buy/${type}/${id}`;

/** روابط العناصر في نصّ، من الأحدث إلى الأقدم وبلا تكرار */
export function parseItemLinks(text: string): { type: PaidItemType; id: string }[] {
  const seen = new Set<string>();
  return text.split(/\s+/).map(parseItemLink).reverse()
    .filter((x): x is { type: PaidItemType; id: string } => !!x && !seen.has(`${x.type}/${x.id}`) && !!seen.add(`${x.type}/${x.id}`));
}

/** آخر رابط عنصر في نصّ (رسالة تلميذ أو رابط لصقته الإدارة) */
export function parseItemLink(text: string): { type: PaidItemType; id: string } | null {
  const all = [...text.matchAll(/\/(rooms|courses)\/([\w-]{6,80})|\/library\?item=([\w-]{6,80})/g)];
  const m = all[all.length - 1];
  if (!m) return null;
  if (m[3]) return { type: "library", id: m[3] };
  return { type: m[1] === "rooms" ? "room" : "course", id: m[2] };
}
