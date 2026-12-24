"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { ChargilyPayButton } from "@/features/paid/chargily-button";
import { SupportChatSheet } from "@/features/support/support-chat";
import { redeemCode, type PaidItemType } from "@/features/paid/paid-access";

/* ════════════════════════════════════════════════════════════
   خيارات الشراء — واحدة للغرفة والدورة والملخّص

   كانت أربع نسخ متقاربة، وفي نسختين منها حقل الكود بلا `min-w-0`:
   عرضه الأدنى يفوق الشاشة الضيّقة فيخرج من البطاقة ويختفي زرّ الدخول.
════════════════════════════════════════════════════════════ */

/** حقل كود الوصول: سطر واحد حين يتّسع المكان، وإلّا نزل الزرّ تحته كاملاً */
export function AccessCodeBox({ uid, onDone, action = "تفعيل" }: { uid: string; onDone: () => void; action?: string }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setErr("");
    let error: string | null;
    try { error = await redeemCode(code, uid, ""); } catch { error = "تعذّر التحقّق من الكود. تأكّد من الإنترنت وأعد المحاولة."; }
    setBusy(false);
    if (error) { setErr(error); return; }
    setCode("");
    onDone();
  }

  return (
    <form onSubmit={submit} className="bz-code" noValidate>
      <label htmlFor={id}>عندك كود وصول؟</label>
      <div className="bz-code-row">
        <input id={id} value={code} dir="ltr" placeholder="BZ-XXXX-XXXX" maxLength={40}
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(""); }}
          autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go"
          aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-e` : undefined} />
        <button type="submit" disabled={busy || !code.trim()}>{busy ? "جارٍ التحقّق…" : action}</button>
      </div>
      {err && <p id={`${id}-e`} role="alert" className="bz-code-err">{err}</p>}
    </form>
  );
}

/** رأس لوح الشراء: السعر، وزرّ يقفز إلى الدفع لمن لا يحتاج قراءة النبذة */
export function PriceHead({ title, by, price, anchor }: { title: string; by?: string; price: React.ReactNode; anchor: string }) {
  return (
    <div>
      <p className="font-display text-[19px] font-extrabold leading-snug text-text-primary"><bdi>{title}</bdi></p>
      {by && <p className="mt-0.5 text-[12.5px] text-text-muted">{by}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div data-app-hide className="min-w-0">{price}</div>
        <button type="button" className="bz-buy-jump" onClick={() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
          <span data-app-hide>إلى الدفع</span><span data-app-only>أدخل الكود</span>
        </button>
      </div>
    </div>
  );
}

export function PurchaseOptions({ itemType, itemId, price, uid, onDone, action, note }: {
  itemType: PaidItemType; itemId: string; price: number; uid: string; onDone: () => void;
  action?: string;
  /** ما يحدث بعد الدفع */
  note?: string;
}) {
  const [support, setSupport] = useState(false);
  return (
    <div className="space-y-3">
      {/* داخل تطبيق الهاتف: الكود وحده (سياسة Google Play للمحتوى الرقمي) */}
      <div data-app-hide className="space-y-2.5">
        <ChargilyPayButton itemType={itemType} itemId={itemId} price={price} />
        <button type="button" onClick={() => setSupport(true)} className="bz-buy-alt">
          <Icon name="chat" size={16} />
          <span>ما عندكش بطاقة؟ ادفع بالتواصل مع الإدارة</span>
        </button>
      </div>
      <AccessCodeBox uid={uid} onDone={onDone} action={action} />
      {note && <p data-app-hide className="text-[11.5px] leading-relaxed text-text-muted">{note}</p>}
      <SupportChatSheet open={support} onClose={() => setSupport(false)} initialKind="payment" />
    </div>
  );
}
