/* ════════════════════════════════════════════════════════════
   رابط ملفّ المنشور — لكي يُفتح الـPDF في تطبيق الهاتف بلا تحديثه

   تطبيق الهاتف (1.1.2) يعرض اسم الملفّ المرفق نصّاً فقط ولا يفتحه، لكنّه
   يجعل كلّ رابط في نصّ المنشور قابلاً للضغط، ويفتح روابط baczone.app (غير
   /community و/rooms…) داخل متصفّحه بالحساب نفسه. فنضيف إلى نصّ المنشور
   العامّ ذي الملفّ سطراً أخيراً برابط /f/<id>، وتلك الصفحة تعرض الملفّ.

   في الموقع زرّ الملفّ موجود، فيُحذف هذا السطر من النصّ عند القراءة
   (stripFileLink) ويُعاد عند التعديل — لا يراه مستخدم الموقع.
   النطاق مكتوب صراحةً: التطبيق يتعرّف على baczone.app وحده.
════════════════════════════════════════════════════════════ */

export const FILE_LINK_ORIGIN = "https://baczone.app";

export function postFileUrl(postId: string): string {
  return `${FILE_LINK_ORIGIN}/f/${postId}`;
}

/** السطر الأخير الذي نضيفه: «📎 الاسم: الرابط» (أو «📎 الرابط» بلا اسم). */
const LINE_RE = /\n*📎[^\n]*https:\/\/(?:www\.)?baczone\.app\/f\/[A-Za-z0-9_-]+\s*$/u;

export function hasFileLink(text: string | undefined | null): boolean {
  return !!text && LINE_RE.test(text);
}

export function stripFileLink<T extends string | undefined | null>(text: T): T {
  if (!text) return text;
  return text.replace(LINE_RE, "") as T;
}

export function withFileLink(text: string, postId: string, fileName?: string | null): string {
  const base = stripFileLink(text).trim();
  const name = fileName?.trim().replace(/\s+/g, " ").slice(0, 120);
  const line = `📎 ${name ? `${name}: ` : ""}${postFileUrl(postId)}`;
  return base ? `${base}\n\n${line}` : line;
}
