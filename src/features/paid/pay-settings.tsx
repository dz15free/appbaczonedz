"use client";

import { useEffect, useState } from "react";
import { bzConfirm } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import { ccpKeyOk, digits, postReady, ripKeyOk, savePayConfig, transferReady, usePayConfig } from "@/features/paid/pay-config";

/* لوحة «الدفع إلى حسابك مباشرة» — يكتب صاحب المنصّة أرقام حسابه بنفسه */

const FIELD = "h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary mt-1";
/* عزل الاتّجاه: بدونه تنعكس الأرقام داخل النصّ العربي */
const ltr = (s: string) => `\u2066${s}\u2069`;

type Draft = { rip: string; holder: string; ccp: string; ccpKey: string; address: string };
const EMPTY: Draft = { rip: "", holder: "", ccp: "", ccpKey: "", address: "" };

export function PaySettings() {
  const cfg = usePayConfig();
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setD({ rip: cfg.rip ?? "", holder: cfg.holder ?? "", ccp: cfg.ccp ?? "", ccpKey: cfg.ccpKey ?? "", address: cfg.address ?? "" });
  }, [cfg.rip, cfg.holder, cfg.ccp, cfg.ccpKey, cfg.address]);
  const on = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value }));

  async function save() {
    const rip = digits(d.rip), ccp = digits(d.ccp), ccpKey = digits(d.ccpKey);
    const holder = d.holder.trim(), address = d.address.trim();
    if (rip.length !== 20) { toast.error(`رقم RIP فيه 20 رقماً، وكتبت ${rip.length}.`); return; }
    if (holder.length < 3) { toast.error("اكتب اسم صاحب الحساب كما يظهر في BaridiMob."); return; }
    /* خانات الشبّاك اختيارية، لكنّ نصفها لا ينفع أحداً أمام العون */
    const post = Boolean(ccp || ccpKey || address);
    if (post && !postReady({ holder, ccp, ccpKey, address })) { toast.error("لمكتب البريد اكتب رقم CCP والمفتاح (رقمان) والعنوان معاً، أو اترك الثلاثة فارغة."); return; }

    const warn = [
      !ripKeyOk(rip) && "انتبه: آخر رقمين في RIP لا يطابقان الحساب المتوقّع. راجعه.",
      post && !ccpKeyOk(ccp, ccpKey) && "انتبه: المفتاح لا يطابق رقم CCP في الحساب المتوقّع. مفتاح CCP ليس آخر رقمين من RIP: تجده في الصكّ بجانب رقم الحساب.",
      post && rip.slice(8, 18) !== ccp.padStart(10, "0") && "انتبه: رقم CCP ليس هو الرقم الموجود داخل RIP.",
    ].filter(Boolean).join("\n");
    const ok = await bzConfirm({
      title: "هذا حسابك؟",
      body: [
        `RIP: ${ltr(rip)}`, `باسم: ${holder}`,
        post && `CCP: ${ltr(ccp)}، المفتاح: ${ltr(ccpKey)}`, post && `العنوان: ${address}`,
        warn, "كلّ من يشتري يدفع إلى هذا الحساب. راجعه رقماً رقماً.",
      ].filter(Boolean).join("\n"),
      confirmLabel: "نعم، احفظ وفعّل",
    });
    if (!ok) return;
    setBusy(true);
    try {
      /* null تحذف الخانة من القاعدة */
      await savePayConfig({ rip, holder, ccp: ccp || null, ccpKey: ccpKey || null, address: address || null, transferOn: true });
      toast.success("حُفظ حسابك، والدفع المباشر يعمل");
    } catch (e) { toast.error(errorText(e, "تعذّر الحفظ.")); }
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
  return (
    <div className="mb-4 rounded-2xl border border-border bg-surface p-4">
      <h3 className="mb-1 font-display text-base font-extrabold">الدفع إلى حسابك مباشرة</h3>
      <p className="mb-3 text-[12.5px] leading-relaxed text-text-muted">
        يحوّل المشتري المبلغ من BaridiMob أو البريد إلى حسابك بلا وسيط، ويرسل صورة الوصل. تتأكّد من دخول المبلغ، ثمّ تفتح له المحتوى بضغطة من محادثة الدفع.
      </p>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-[13px] font-extrabold">لمن يدفع من BaridiMob</legend>
        <label className="text-[12.5px] font-bold">رقم الحساب RIP (20 رقماً، بلا مسافات)
          <input value={d.rip} onChange={on("rip")} dir="ltr" inputMode="numeric" autoComplete="off" placeholder="00799999000000000000" className={FIELD} />
        </label>
        <label className="text-[12.5px] font-bold">اسم صاحب الحساب
          <input value={d.holder} onChange={on("holder")} autoComplete="off" maxLength={60} className={FIELD} />
        </label>
      </fieldset>
      <fieldset className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.4fr)]">
        <legend className="mb-2 text-[13px] font-extrabold">لمن يدفع في مكتب البريد</legend>
        <label className="text-[12.5px] font-bold">رقم CCP
          <input value={d.ccp} onChange={on("ccp")} dir="ltr" inputMode="numeric" autoComplete="off" maxLength={14} className={FIELD} />
        </label>
        <label className="text-[12.5px] font-bold">المفتاح (clé)
          <input value={d.ccpKey} onChange={on("ccpKey")} dir="ltr" inputMode="numeric" autoComplete="off" maxLength={2} className={FIELD} />
        </label>
        <label className="text-[12.5px] font-bold">عنوان صاحب الحساب
          <input value={d.address} onChange={on("address")} dir="auto" autoComplete="off" maxLength={120} className={FIELD} />
        </label>
      </fieldset>
      <p className="mt-2 text-[12px] leading-relaxed text-text-muted">
        {postReady(cfg) ? "خيار «مكتب البريد» ظاهر للمشتري." : "خيار «مكتب البريد» لا يظهر للمشتري حتّى تملأ الخانات الثلاث."} مفتاح CCP ليس آخر رقمين من RIP.
      </p>
      <button type="button" onClick={() => void save()} disabled={busy}
        className="mt-3 min-h-[44px] rounded-xl bg-primary px-5 text-sm font-bold text-white disabled:opacity-60">{busy ? "جارٍ الحفظ…" : "احفظ وفعّل"}</button>
      <div className="mt-4 divide-y divide-border border-t border-border text-[13px]">
        <Switch on={ready} disabled={!cfg.rip} label="استقبال التحويلات" hint={cfg.rip ? "يظهر التحويل مع البطاقة في «طريقة الدفع»" : "احفظ رقم الحساب أوّلاً"} onChange={(v) => flip("transferOn", v)} />
        <Switch on={!cfg.cardOff} label="زرّ البطاقة (Chargily)" hint="عند إيقافه تبقى البطاقة ظاهرة وعليها «غير متاحة الآن»" onChange={(v) => flip("cardOff", !v)} />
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
