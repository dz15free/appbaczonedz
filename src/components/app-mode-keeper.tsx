"use client";

/* ════════════════════════════════════════════════════════════
   حارس وضع التطبيق — يُبقي `data-app="1"` على <html> داخل تطبيق BacZone.

   السكربت في <head> (APP_MODE_SCRIPT) يضع العلامة قبل الرسم، لكنّ React
   قد يعيد رسم <html> من الصفر (بعد إعادة تحميل الصفحة أو خطأ في الترطيب)
   فتسقط العلامة. حينها تعود أنماط المتصفّح العادي داخل التطبيق: على هاتف
   حقيقي ظهر شريط أبيض بارتفاع شريط الحالة فوق رأس الغرفة.
   هنا نراقب <html> ونعيد العلامة فور سقوطها.
   ════════════════════════════════════════════════════════════ */

import { useEffect } from "react";
import { APP_UA_MARK } from "@/lib/app-mode";

function inApp() {
  try {
    return navigator.userAgent.includes(APP_UA_MARK) || sessionStorage.getItem("bz-app") === "1";
  } catch { return false; }
}

export function AppModeKeeper() {
  useEffect(() => {
    if (!inApp()) return;
    const html = document.documentElement;
    const ensure = () => {
      if (html.getAttribute("data-app") === "1") return;
      html.setAttribute("data-app", "1");
      try { if (localStorage.getItem("bz-app-pay") === "1") html.setAttribute("data-app-pay", "1"); } catch { /* التخزين مغلق */ }
    };
    ensure();
    const obs = new MutationObserver(ensure);
    obs.observe(html, { attributes: true, attributeFilter: ["data-app"] });
    return () => obs.disconnect();
  }, []);
  return null;
}
