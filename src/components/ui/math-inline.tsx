"use client";

import { useEffect, useRef } from "react";
import "katex/dist/katex.min.css";

/* ════════════════════════════════════════════════════════════
   معادلة داخل نصّ يكتبه الناس (منشور، تعليق، رسالة)

   يُحمَّل هذا الملفّ كلّه عند الطلب (next/dynamic في linkify.tsx):
   صفحة بلا معادلة لا تُنزّل KaTeX ولا تنسيقه.

   - KaTeX يُخرج HTML من نصّ TeX ولا ينفّذ وسوماً منه (trust: false
     افتراضيًّا)، و`throwOnError: false` يعرض الخطأ بدل أن يُسقط الصفحة.
   - المعادلة LTR دائماً: معادلة تُقرأ من اليمين معادلة خاطئة.
   - قبل التحميل وعند الفشل يظهر نصّها كما كُتب.
   ════════════════════════════════════════════════════════════ */

type Katex = typeof import("katex")["default"];
let loading: Promise<Katex | null> | null = null;
function loadKatex() {
  loading ??= import("katex").then((m) => m.default).catch(() => null);
  return loading;
}

export default function MathInline({ tex, display }: { tex: string; display: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let alive = true;
    loadKatex().then((katex) => {
      const el = ref.current;
      if (!alive || !el || !katex) return;
      try {
        katex.render(tex, el, { displayMode: display, throwOnError: false, output: "html" });
      } catch {
        /* يبقى النصّ الخام */
      }
    });
    return () => { alive = false; };
  }, [tex, display]);

  return (
    <span
      ref={ref}
      dir="ltr"
      className={display ? "my-2 block overflow-x-auto overflow-y-hidden text-center" : "inline-block max-w-full overflow-x-auto align-middle"}
    >
      {display ? `$$${tex}$$` : `$${tex}$`}
    </span>
  );
}
