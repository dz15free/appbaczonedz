"use client";

import { useEffect, useId, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { PayMethods } from "@/features/paid/pay-methods";
import { SupportChatSheet } from "@/features/support/support-chat";
import { redeemCode, type PaidItemType } from "@/features/paid/paid-access";
import { itemPath } from "@/features/paid/item-link";
import { usePayConfig } from "@/features/paid/pay-config";

/* ════════════════════════════════════════════════════════════
   خيارات الشراء — واحدة للغرفة والدورة والملخّص

   كانت أربع نسخ متقاربة، وفي نسختين منها حقل الكود بلا `min-w-0`:
   عرضه الأدنى يفوق الشاشة الضيّقة فيخرج من البطاقة ويختفي زرّ الدخول.
════════════════════════════════════════════════════════════ */

/** حقل كود الدخول: سطر واحد حين يتّسع المكان، وإلّا نزل الزرّ تحته كاملاً */
export function AccessCodeBox({ uid, onDone, action = "تفعيل" }: { uid: string; onDone: () => void; action?: string }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  /* رابط رسالة الكود يحمله معه، فلا يُنقل يدوياً */
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code") ?? "";
    if (/^BZ-[A-Z0-9-]{4,30}$/.test(c)) setCode(c);
  }, []);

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
      <label htmlFor={id}>عندك كود دخول؟</label>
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
        <div data-buy-hide className="min-w-0">{price}</div>
        <button type="button" className="bz-buy-jump" onClick={() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
          <span data-buy-hide>إلى الدفع</span><span data-buy-only>أدخل الكود</span>
        </button>
      </div>
    </div>
  );
}

const NAME: Record<PaidItemType, string> = { library: "ملخّص", room: "غرفة", course: "دورة" };
const KIND: Record<PaidItemType, string> = { library: "ملخّص", room: "الدخول إلى غرفة", course: "دورة" };
const THIS: Record<PaidItemType, string> = { library: "هذا الملخّص", room: "هذه الغرفة", course: "هذه الدورة" };

/* داخل التطبيق لا بيع، لكنّ خانة كود بلا شرح تترك التلميذ حائراً.
   Google Play تسمح للتطبيق الذي لا يبيع بأن يذكر الموقع نصّاً بلا رابط. */
function HowToGetIn({ itemType }: { itemType: PaidItemType }) {
  return (
    <div data-buy-only className="bz-howin">
      <h4>كيف تحصل على الدخول؟</h4>
      <ol>
        <li>افتح موقع BacZone من متصفّح هاتفك، وادخل بحسابك نفسه.</li>
        <li>افتح {THIS[itemType]} هناك واشترِ الدخول.</li>
        <li>ارجع إلى التطبيق: تجد المحتوى مفتوحاً. وإن وصلك كود، فاكتبه هنا.</li>
      </ol>
    </div>
  );
}

export function PurchaseOptions({ itemType, itemId, title, price, uid, onDone, action, note }: {
  itemType: PaidItemType; itemId: string; title: string; price: number; uid: string; onDone: () => void;
  action?: string;
  /** ما يحدث بعد الدفع */
  note?: string;
}) {
  const [support, setSupport] = useState(false);
  const cfg = usePayConfig();
  return (
    <div className="space-y-3">
      {/* داخل تطبيق الهاتف يُوقف هذا الجزء من لوحة التحكّم عند الحاجة */}
      <div data-buy-hide className="space-y-2.5">
        <PayMethods cfg={cfg} itemType={itemType} itemId={itemId} title={title} price={price} kind={NAME[itemType]} />
        <button type="button" onClick={() => setSupport(true)} className="bz-buy-alt">
          <Icon name="chat" size={16} />
          <span>عندك سؤال عن الدفع؟ راسل الإدارة</span>
        </button>
      </div>
      <HowToGetIn itemType={itemType} />
      <AccessCodeBox uid={uid} onDone={onDone} action={action} />
      {note && <p data-buy-hide className="text-[11.5px] leading-relaxed text-text-muted">{note}</p>}
      <SupportChatSheet open={support} onClose={() => setSupport(false)} initialKind="payment"
        draft={`السلام عليكم، أريد شراء ${KIND[itemType]} «${title}» بـ ${price.toLocaleString("en-US")} دج. كيف أدفع؟\nhttps://baczone.app${itemPath(itemType, itemId)}`} />
    </div>
  );
}
