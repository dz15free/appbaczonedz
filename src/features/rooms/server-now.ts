"use client";

import { onValue, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

/* ساعة الهاتف قد تتقدّم أو تتأخّر دقائق، فكان المؤقّت ينتهي عند تلميذ قبل
   زميله. الفرق عن ساعة الخادم يعطيه الاتّصال نفسه، بلا طلب إضافيّ. */
let skew = 0, on = false;
export function serverNow(): number {
  if (!on && typeof window !== "undefined") {
    on = true;
    try { onValue(ref(rtdb, ".info/serverTimeOffset"), (s) => { skew = Number(s.val()) || 0; }); } catch { on = false; }
  }
  return Date.now() + skew;
}
