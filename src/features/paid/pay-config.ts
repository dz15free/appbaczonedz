"use client";

import { useEffect, useState } from "react";
import { onValue, ref, update } from "firebase/database";
import { isFirebaseConfigured, rtdb } from "@/lib/firebase/config";
import { setAppPay } from "@/lib/app-mode";

/* ════════════════════════════════════════════════════════════
   إعداد الدفع — يضبطه الأدمن من لوحة التحكّم، ويسري فوراً

   • transferOn: التلميذ يحوّل مباشرة إلى حساب المنصّة في بريد الجزائر
   • cardOff:    إيقاف زرّ البطاقة حين تتعطّل البوابة
   • appOn:      إظهار الشراء داخل تطبيق الهاتف. مغلق افتراضياً: يخالف
                 سياسة Google Play، فلا يُفتح إلّا بقرار صاحب المنصّة
════════════════════════════════════════════════════════════ */
export interface PayConfig {
  transferOn?: boolean;
  rip?: string;
  holder?: string;
  cardOff?: boolean;
  appOn?: boolean;
}

export const digits = (s: string) => s.replace(/\D/g, "");
/** 20 رقماً في مجموعات يسهل نقلها: 007 99999 0012345678 90 */
export const ripText = (rip: string) => digits(rip).replace(/^(\d{3})(\d{5})(\d{10})(\d{2})$/, "$1 $2 $3 $4");

/* آخر رقمين مفتاح يُحسب من رقم الوكالة والحساب. تنبيه لا منع: لم نجد
   وثيقة رسمية من بريد الجزائر تثبّت الصيغة. */
export function ripKeyOk(rip: string): boolean {
  const d = digits(rip);
  if (d.length !== 20) return false;
  return 97 - Number((BigInt(d.slice(3, 18)) * BigInt(100)) % BigInt(97)) === Number(d.slice(18));
}

export const transferReady = (c: PayConfig) => Boolean(c.transferOn && c.holder && digits(c.rip ?? "").length === 20);

export function usePayConfig(): PayConfig {
  const [cfg, setCfg] = useState<PayConfig>({});
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsub = onValue(ref(rtdb, "settings/pay"), (s) => {
      const v = (s.val() as PayConfig | null) ?? {};
      setCfg(v);
      setAppPay(v.appOn === true);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);
  return cfg;
}

export const savePayConfig = (c: Partial<PayConfig>) => update(ref(rtdb, "settings/pay"), c);
