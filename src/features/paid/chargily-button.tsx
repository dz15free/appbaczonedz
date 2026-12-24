"use client";

import { authHeader } from "@/lib/firebase/auth-header";
import { useState } from "react";
import { useAppMode } from "@/lib/app-mode";
import { Icon } from "@/components/ui/icon";

/* ════════════════════════════════════════════════════════════
   زرّ الدفع عبر Chargily

   لا يُلغي الدفع بالتواصل مع الإدارة — يقف بجانبه. بعض التلاميذ لا
   يملكون بطاقة، وبعضهم يفضّل الدفع الفوري؛ إغلاق أحد البابين يخسر
   قسماً منهم.

   الزرّ **لا يعرف المفتاح السرّي ولا السعر**: يرسل معرّف العنصر فقط،
   والخادم يقرأ السعر من قاعدة البيانات. لو أرسلنا السعر من هنا
   لاستطاع أي تلميذ تعديله قبل الإرسال.
════════════════════════════════════════════════════════════ */

export function ChargilyPayButton({
  itemType, itemId, price, className = "",
}: {
  itemType: "library" | "room" | "course";
  itemId: string;
  /** للعرض فقط — الخادم لا يثق به */
  price: number;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  /* داخل تطبيق Android: لا شراء لمحتوى رقمي (سياسة الدفع في Google Play).
     الشراء من الموقع، والتطبيق يفتح ما اشتُري. */
  const appMode = useAppMode();

  async function pay() {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/chargily/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ itemType, itemId }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setErr(data.error || "تعذّر بدء الدفع.");
        setBusy(false);
        return;
      }
      // انتقال كامل لا نافذة منبثقة: النوافذ تُحجب على الهواتف كثيراً
      window.location.href = data.url;
    } catch {
      setErr("تعذّر الاتصال. تحقّق من الإنترنت.");
      setBusy(false);
    }
  }

  if (appMode) return null;
  return (
    <div className={className}>
      {/* 🐛 كان النصّ يظهر مقلوباً: القفل يميناً والسعر ملتصقاً بحافّة
          الزرّ. السبب أنّ الزرّ لم يُصرّح باتجاهه، فورث اتجاه المحيط
          واختلط الرقم اللاتيني بالعربية.
          الآن `dir="rtl"` صريح على الزرّ، والسعر في سطر مستقلّ فلا
          يتزاحم مع الاسم. */}
      <button onClick={pay} disabled={busy} className="bz-pay-btn" dir="rtl">
        <span className="bz-pay-ico"><Icon name="lock" size={16} /></span>
        <span className="min-w-0 flex-1 text-start">
          <span className="block text-[13px] font-extrabold leading-snug">
            ادفع بالبطاقة الذهبية أو CIB
          </span>
          <span className="block text-[11px] leading-snug opacity-85">
            {busy ? "جارٍ التحويل إلى صفحة الدفع…" : `المبلغ: ${price.toLocaleString("en-US")} دج`}
          </span>
        </span>
        {!busy && <Icon name="chevLeft" size={15} className="shrink-0 opacity-85" />}
      </button>
      {err && <p role="alert" className="mt-2 text-[12.5px] font-bold leading-relaxed text-danger">{err}</p>}
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-text-muted">
        الدفع يتمّ على صفحة Chargily الآمنة — لا نرى بيانات بطاقتك ولا نحفظها.
      </p>
    </div>
  );
}
