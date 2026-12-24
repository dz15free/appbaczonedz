"use client";

import { useEffect, useState } from "react";
import { bzConfirm } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import { digits, ripKeyOk, ripText, savePayConfig, transferReady, usePayConfig } from "@/features/paid/pay-config";

/* لوحة «الدفع إلى حسابك مباشرة» — يكتب صاحب المنصّة رقم حسابه بنفسه */
export function PaySettings() {
  const cfg = usePayConfig();
  const [rip, setRip] = useState("");
  const [holder, setHolder] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setRip(ripText(cfg.rip ?? "")); setHolder(cfg.holder ?? ""); }, [cfg.rip, cfg.holder]);

  async function save() {
    const d = digits(rip);
    if (d.length !== 20) { toast.error(`رقم الحساب فيه 20 رقماً، وكتبت ${d.length}.`); return; }
    if (holder.trim().length < 3) { toast.error("اكتب اسم صاحب الحساب كما يظهر في BaridiMob."); return; }
    const ok = await bzConfirm({
      title: "هذا حسابك؟",
      /* عزل الاتّجاه: بدونه تنعكس مجموعات الرقم داخل النصّ العربي */
      body: `\u2066${ripText(d)}\u2069\nباسم: ${holder.trim()}\n${ripKeyOk(d) ? "" : "انتبه: آخر رقمين لا يطابقان الحساب المتوقّع، فقد يكون فيه خطأ في الكتابة.\n"}كلّ من يشتري يحوّل ماله إلى هذا الرقم. راجعه رقماً رقماً.`,
      confirmLabel: "نعم، احفظ وفعّل",
    });
    if (!ok) return;
    setBusy(true);
    try { await savePayConfig({ rip: d, holder: holder.trim(), transferOn: true }); toast.success("فُعّل الدفع المباشر إلى حسابك"); }
    catch (e) { toast.error(errorText(e, "تعذّر الحفظ.")); }
    setBusy(false);
  }
  const flip = (k: "transferOn" | "cardOff" | "appOn", v: boolean) =>
    savePayConfig({ [k]: v }).catch((e) => toast.error(errorText(e, "تعذّر الحفظ.")));

  async function flipApp(v: boolean) {
    if (v && !(await bzConfirm({
      title: "إظهار الشراء داخل التطبيق؟",
      body: "سياسة Google Play تمنع بيع المحتوى الرقمي في التطبيق بدفع خارجي. قد يحذفون التطبيق من المتجر، أو يوقفون حساب المطوّر نهائياً.",
      confirmLabel: "أفهم الخطر، أظهره",
    }))) return;
    await flip("appOn", v);
  }

  const ready = transferReady(cfg);
  const field = "h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary";
  return (
    <div className="mb-4 rounded-2xl border border-border bg-surface p-4">
      <h3 className="mb-1 font-display text-base font-extrabold">الدفع إلى حسابك مباشرة</h3>
      <p className="mb-3 text-[12.5px] leading-relaxed text-text-muted">
        يحوّل المشتري المبلغ من BaridiMob أو البريد إلى حسابك بلا وسيط، ويرسل صورة الوصل. تتأكّد من دخول المبلغ، ثمّ ترسل له كود الدخول بضغطة من محادثة الدفع.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[12.5px] font-bold">رقم الحساب RIP (20 رقماً)
          <input value={rip} onChange={(e) => setRip(e.target.value)} dir="ltr" inputMode="numeric" autoComplete="off" placeholder="007 99999 0000000000 00" className={`${field} mt-1`} />
        </label>
        <label className="text-[12.5px] font-bold">اسم صاحب الحساب
          <input value={holder} onChange={(e) => setHolder(e.target.value)} autoComplete="off" maxLength={60} className={`${field} mt-1`} />
        </label>
      </div>
      <button type="button" onClick={() => void save()} disabled={busy}
        className="mt-3 min-h-[44px] rounded-xl bg-primary px-5 text-sm font-bold text-white disabled:opacity-60">{busy ? "جارٍ الحفظ…" : "احفظ وفعّل"}</button>
      <div className="mt-4 divide-y divide-border border-t border-border text-[13px]">
        <Switch on={ready} disabled={!cfg.rip} label="استقبال التحويلات" hint={cfg.rip ? "يظهر التحويل مع البطاقة في «طريقة الدفع»" : "احفظ رقم الحساب أوّلاً"} onChange={(v) => flip("transferOn", v)} />
        <Switch on={!cfg.cardOff} label="زرّ البطاقة (Chargily)" hint="عند إيقافه تبقى البطاقة ظاهرة وعليها «متوقّفة مؤقّتاً»" onChange={(v) => flip("cardOff", !v)} />
        <Switch on={cfg.appOn === true} label="الشراء داخل تطبيق Android" hint="مغلق لأنّه يخالف سياسة Google Play للمحتوى الرقمي" onChange={(v) => void flipApp(v)} />
      </div>
    </div>
  );
}

function Switch({ on, label, hint, onChange, disabled }: { on: boolean; label: string; hint: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 py-2">
      <span><b className="block">{label}</b><span className="text-[12px] text-text-muted">{hint}</span></span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-[var(--bz-blue)]" />
    </label>
  );
}
