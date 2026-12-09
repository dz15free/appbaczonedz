"use client";

import { useEffect, useState } from "react";

/* ════════════════════════════════════════════════════════════
   وضع التطبيق — صفحات الموقع داخل تطبيق BacZone (Android)

   التطبيق يفتح صفحات الموقع في WebView ويضيف `BacZoneApp/<إصدار>` إلى
   هويّة المتصفّح. سكربت في <head> (APP_MODE_SCRIPT) يضع
   `data-app="1"` على <html> قبل الرسم، فتختفي أجزاء الموقع التي يوفّرها
   التطبيق بنفسه (الرأس، الشريط السفلي، التذييل) دون وميض.

   وفي وضع التطبيق لا يُعرض أيّ زرّ شراء: سياسة Google Play تفرض فوترتها
   على المحتوى الرقمي المُباع داخل التطبيق. الشراء يبقى على الموقع،
   وتفعيل الأكواد يبقى متاحاً.

   `?app=1` بديل للاختبار من متصفّح عادي، ويبقى للجلسة وحدها.

   والتطبيق يضيف `theme/dark` أو `theme/light` إلى الهويّة نفسها، فتتبع
   الصفحات وضعه بدل أن ينتقل التلميذ من تطبيق داكن إلى صفحة بيضاء.
   ════════════════════════════════════════════════════════════ */

export const APP_UA_MARK = "BacZoneApp";

export const APP_MODE_SCRIPT = `
(function(){try{var q=new URLSearchParams(location.search);
if(q.get('app')==='1')sessionStorage.setItem('bz-app','1');
if(q.get('app')==='0')sessionStorage.removeItem('bz-app');
if(navigator.userAgent.indexOf('${APP_UA_MARK}')>-1||sessionStorage.getItem('bz-app')==='1'){document.documentElement.setAttribute('data-app','1');}
var m=new RegExp(' theme.(dark|light)').exec(navigator.userAgent);
if(m&&navigator.userAgent.indexOf('${APP_UA_MARK}')>-1){localStorage.setItem('bz-theme',m[1]);document.documentElement.classList.toggle('dark',m[1]==='dark');}
}catch(e){}})();
`;

export function isAppMode(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("data-app") === "1";
}

/** false على الخادم وفي أوّل رسم، ثمّ القيمة الحقيقية بعد التركيب */
export function useAppMode(): boolean {
  const [app, setApp] = useState(false);
  useEffect(() => { setApp(isAppMode()); }, []);
  return app;
}
