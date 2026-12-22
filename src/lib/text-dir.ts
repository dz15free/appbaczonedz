const STRONG = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
// روابط وإشارات (@اسم) ومعادلات: لاتينية دائمًا فلا تدلّ على لغة النصّ
const SKIP = /https?:\/\/\S+|@\S+|\$[^$]+\$/g;

/** اتّجاه نصّ كتبه مستعمل من أوّل حرف فيه: منشور إنجليزي أو فرنسي يُقرأ من
 *  اليسار. لا نستعمل `dir="auto"` لأنّه ينقلب بمعادلة أو إشارة في أوّل النصّ. */
export function textDir(text: string): "ltr" | "rtl" {
  const c = text.replace(SKIP, " ").match(STRONG)?.[0];
  return c && c.charCodeAt(0) < 0x0590 ? "ltr" : "rtl";
}
