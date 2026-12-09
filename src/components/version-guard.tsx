"use client";

/* ════════════════════════════════════════════════════════════════
   🐛 بعد كلّ نشر كان التطبيق (والمتصفّح المفتوح طويلاً) يبقى على
   الإصدار القديم: الموقع صفحة واحدة لا تُعاد بين الانتقالات، فيدخل
   التلميذ الغرفة بشيفرة الأمس حتى يُغلق التطبيق كليّاً.

   الحارس يسأل الخادم عن بصمة بنائه (/api/version) عند الانتقال بين
   الصفحات وعند العودة إلى التطبيق (مرّة في الدقيقة على الأكثر، ودائماً
   عند دخول غرفة). إن
   اختلفت عن بصمة الصفحة المفتوحة أعاد التحميل —
   • عند الانتقال: لحظة طبيعية، الصفحة الجديدة تُفتح كاملة.
   • عند العودة: إلّا داخل غرفة حيّة، فلا يُقطع صوت ولا محاكاة؛ يُؤجَّل
     إلى أوّل انتقال بعدها.
   ════════════════════════════════════════════════════════════════ */

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const MINE = process.env.BZ_BUILD;
const inLiveRoom = (p: string) => /^\/rooms\/[^/]+$/.test(p) && p !== "/rooms/new";

export function VersionGuard() {
  const pathname = usePathname();
  const last = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    if (!MINE) return;
    const check = async (navigating: boolean) => {
      if (Date.now() - last.current < 60_000) return;
      last.current = Date.now();
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const live = res.ok ? (await res.text()).trim() : "";
        if (!live || live === MINE) return;
        if (navigating || !inLiveRoom(window.location.pathname)) window.location.reload();
      } catch { /* بلا شبكة: نحاول لاحقاً */ }
    };
    // أوّل تحميل جاء من الخادم نفسه فهو حديث؛ الانتقالات التالية تُفحص.
    if (first.current) first.current = false;
    else {
      // دخول غرفة يُفحص دائماً: هناك يهمّ أن تكون الشيفرة حديثة.
      if (inLiveRoom(pathname)) last.current = 0;
      void check(true);
    }
    const onVisible = () => { if (document.visibilityState === "visible") void check(false); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pathname]);

  return null;
}
