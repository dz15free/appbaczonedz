"use client";

import { useState } from "react";
import { authHeader } from "@/lib/firebase/auth-header";

type Status = { ok: boolean; mode: "live" | "test"; kind: "live" | "test" | "unknown" | "none"; status?: number; error?: string };

function explain(s: Status): string {
  if (s.error) return s.error;
  const mode = s.mode === "live" ? "المباشر" : "التجريبي";
  if (s.ok) return `Chargily يقبل المفتاح في الوضع ${mode}. الدفع يعمل.`;
  if (s.kind === "none") return "لا يوجد مفتاح CHARGILY_SECRET_KEY في Cloudflare.";
  if (s.kind === "unknown") return "المفتاح المحفوظ لا يبدأ بـ live_sk_ ولا test_sk_. الصق المفتاح السرّي لا العامّ.";
  if (s.kind !== s.mode) return `المفتاح من نوع ${s.kind}_sk_ والوضع الحالي ${mode}. غيّر أحدهما ليتطابقا.`;
  if (s.status === 401 || s.status === 403) return "Chargily يرفض الطلب (Unauthenticated). إن أعلنوا عن عطل فانتظر عودة خدمتهم وأعد الفحص. وإن كانت خدمتهم تعمل فالمفتاح حُذف أو جُدّد: أنشئ واحداً جديداً في حسابك عندهم وضعه في Cloudflare باسم CHARGILY_SECRET_KEY.";
  return "تعذّر الوصول إلى Chargily الآن. أعد الفحص بعد قليل.";
}

/** «افحص المفتاح»: قراءة رصيد فقط، لا تُنشئ عملية دفع */
export function ChargilyKeyCheck() {
  const [res, setRes] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/chargily/status", { headers: await authHeader(), cache: "no-store" });
      setRes((await r.json()) as Status);
    } catch { setRes({ ok: false, mode: "live", kind: "live", error: "تعذّر الفحص. تأكّد من الإنترنت." }); }
    setBusy(false);
  }
  return (
    <div className="mt-3 border-t border-border pt-3">
      <button type="button" onClick={() => void check()} disabled={busy}
        className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-bold text-text-primary transition hover:border-primary hover:text-primary disabled:opacity-60">
        {busy ? "جارٍ الفحص…" : "افحص المفتاح"}
      </button>
      {res && <p role="status" className={`mt-2 text-[12.5px] font-bold leading-relaxed ${res.ok ? "text-primary" : "text-danger"}`}>{explain(res)}</p>}
    </div>
  );
}
