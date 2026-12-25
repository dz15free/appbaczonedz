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
  /** لمن يدفع في مكتب البريد: رقم الحساب الجاري ومفتاحه وعنوان صاحبه */
  ccp?: string;
  ccpKey?: string;
  address?: string;
  cardOff?: boolean;
  appOn?: boolean;
}

export const digits = (s: string) => s.replace(/\D/g, "");

/* آخر رقمين مفتاح يُحسب من رقم الوكالة والحساب. تنبيه لا منع: لم نجد
   وثيقة رسمية من بريد الجزائر تثبّت الصيغة. */
export function ripKeyOk(rip: string): boolean {
  const d = digits(rip);
  if (d.length !== 20) return false;
  return 97 - Number((BigInt(d.slice(3, 18)) * BigInt(100)) % BigInt(97)) === Number(d.slice(18));
}

/* مفتاح CCP غير مفتاح RIP، ويُخلط بينهما: كلّ رقم من اليمين في 4، 5، 6…
   ثمّ آخر رقمين من المجموع. تنبيه لا منع، للسبب نفسه. */
export function ccpKeyOk(ccp: string, key: string): boolean {
  const sum = [...digits(ccp)].reverse().reduce((n, c, i) => n + Number(c) * (i + 4), 0);
  return sum % 100 === Number(digits(key));
}

/** بيانات الشبّاك كاملة؟ بدونها لا يظهر خيار «مكتب البريد» */
export const postReady = (c: PayConfig) =>
  Boolean(c.holder && c.address && digits(c.ccp ?? "").length >= 5 && digits(c.ccpKey ?? "").length === 2);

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

export const savePayConfig = (c: { [K in keyof PayConfig]?: PayConfig[K] | null }) => update(ref(rtdb, "settings/pay"), c);
