"use client";

import { useEffect, useState } from "react";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "@/lib/firebase/config";

/* ════════════════════════════════════════════════════════════
   /app/enter#t=<رمز>&next=<مسار> — باب التطبيق إلى صفحات الموقع

   التطبيق يفتح هذه الصفحة بالرمز المخصّص في «#» (لا يصل إلى الخادم ولا
   إلى السجلّات)، فتُفتح الجلسة ثمّ يُحوَّل إلى الصفحة المطلوبة.
   `next` مسار داخلي فقط: أيّ رابط خارجي يُرفض ويُستبدل بـ /home.
   ════════════════════════════════════════════════════════════ */

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/home";
  return raw;
}

export default function AppEnterPage() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("t");
    const next = safeNext(params.get("next"));
    /* نمسح الرمز من شريط العنوان والسجلّ فوراً */
    history.replaceState(null, "", "/app/enter");
    if (!token) { window.location.replace(next); return; }
    signInWithCustomToken(auth, token)
      .then(() => window.location.replace(next))
      .catch(() => setFailed(true));
  }, []);

  return (
    <main dir="rtl" className="grid min-h-[100dvh] place-items-center bg-bg p-6 text-center">
      {failed ? (
        <div>
          <p className="font-bold">تعذّر فتح حسابك هنا.</p>
          <p className="mt-1 text-sm text-text-muted">ارجع وأعد المحاولة، أو سجّل الدخول من جديد.</p>
          <a href="/login" className="mt-4 inline-block rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white">تسجيل الدخول</a>
        </div>
      ) : (
        <div role="status" className="text-sm text-text-muted">
          <span className="mx-auto mb-3 block h-8 w-8 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          جارٍ فتح حسابك…
        </div>
      )}
    </main>
  );
}
