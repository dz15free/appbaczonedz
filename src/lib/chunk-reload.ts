/* ════════════════════════════════════════════════════════════
   صفحة قديمة بعد نشر جديد — «Loading chunk … failed»

   🐛 من فتح صفحة ثمّ نُشر الموقع، تبقى صفحته تطلب ملفّات JavaScript
   بأسماء النسخة السابقة (page-8a769d….js). النشر الجديد استبدلها،
   فيفشل التحميل حين ينتقل إلى صفحة لم يزرها بعد (وقع عند المدير
   بالدخول إلى اللوحة من التطبيق). و«إعادة المحاولة» العاديّة تعيد
   الرسم بالملفّات القديمة نفسها فتفشل مجدّداً.

   العلاج الوحيد الصحيح: تحميل الصفحة كاملةً من جديد، فتأتي بأسماء
   النسخة الحالية. مرّة واحدة فقط في 30 ثانية — إن تكرّر الفشل فالعطب
   حقيقيّ (لا اتصال مثلاً) فنعرض الخطأ بدل حلقة تحميل لا تنتهي.
════════════════════════════════════════════════════════════ */

const KEY = "bz-chunk-reload-at";

/** ملفّ من نسخة سابقة أخذ مكان الجديد: يطلب webpack وحدة لا وجود لها، فيقع
    TypeError في ملفّه هو («e[a] is not a function»). علاجه التحميل الكامل أيضاً. */
function isMissingModule(error: object): boolean {
  if (!(error instanceof TypeError)) return false;
  const frame = (error.stack ?? "").split("\n").find((l) => l.includes("://")) ?? "";
  return /\/_next\/static\/chunks\/webpack-/.test(frame);
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; message?: string };
  return (
    e.name === "ChunkLoadError" ||
    isMissingModule(error) ||
    /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i
      .test(e.message ?? "")
  );
}

/** يعيد تحميل الصفحة إن لم نفعل ذلك قبل قليل؛ true إن بدأ التحميل. */
export function reloadForFreshChunks(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* التخزين ممنوع: نحمّل مرّة على كلّ حال */
  }
  window.location.reload();
  return true;
}
