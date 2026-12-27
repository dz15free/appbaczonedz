"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { authHeader } from "@/lib/firebase/auth-header";
import { useAppMode } from "@/lib/app-mode";
import type { PaidItemType } from "@/features/paid/paid-access";
import { transferReady, type PayConfig } from "@/features/paid/pay-config";
import { TransferSheet } from "@/features/paid/transfer-pay";

/* ════════════════════════════════════════════════════════════
   طريقة الدفع — اختيار واحد، وزرّ واحد

   • البطاقة: صفحة Chargily. الزرّ لا يعرف المفتاح ولا السعر: يرسل معرّف
     العنصر، والخادم يقرأ السعر من القاعدة. لو أرسلناه من هنا لاستطاع أيّ
     تلميذ تعديله.
   • التحويل: من حساب بريد الجزائر إلى حساب المنصّة مباشرة.
   طريقة متوقّفة تبقى ظاهرة بحالتها، فلا يبحث عنها من اعتاد عليها.
════════════════════════════════════════════════════════════ */

type Method = "card" | "transfer";

function Tile({ name, value, on, off, icon, title, hint, badge, onPick }: {
  name: string; value: Method; on: boolean; off?: boolean; icon: IconName; title: string; hint: string; badge?: string; onPick: (m: Method) => void;
}) {
  return (
    <label className="bz-pm-tile" data-on={on || undefined} data-off={off || undefined}>
      <input type="radio" name={name} value={value} checked={on} disabled={off} onChange={() => onPick(value)} />
      <span className="bz-pm-ico"><Icon name={icon} size={21} /></span>
      <span className="bz-pm-txt">
        <b>{title}</b>
        <small>{hint}</small>
        {badge && <em>{badge}</em>}
      </span>
      <span className="bz-pm-dot" aria-hidden="true"><Icon name="check" size={13} /></span>
    </label>
  );
}

export function PayMethods({ cfg, itemType, itemId, title, price, kind }: {
  cfg: PayConfig; itemType: PaidItemType; itemId: string; title: string;
  /** للعرض فقط — الخادم لا يثق به */
  price: number;
  kind: string;
}) {
  const id = useId();
  const canTransfer = transferReady(cfg);
  const canCard = !cfg.cardOff;
  const [picked, setPicked] = useState<Method | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [out, setOut] = useState(false);
  const appMode = useAppMode();
  /* رقم المحاولة: من عدل عن البطاقة لا تأخذه محاولته القديمة إلى Chargily */
  const attempt = useRef(0);

  /* 🐛 «أغلقت صفحة البطاقة فلم يعد زرّ الدفع يعمل»: عند الرجوع يعيد المتصفّح
     هذه الصفحة كما تركها (bfcache)، وزرّها ما زال «جارٍ فتح صفحة الدفع…». */
  useEffect(() => {
    const tries = attempt;
    const back = () => { tries.current++; setBusy(false); };
    window.addEventListener("pageshow", back);
    return () => { tries.current++; window.removeEventListener("pageshow", back); };
  }, []);

  /* ما اختاره التلميذ إن بقي متاحاً، وإلّا أوّل طريقة تعمل */
  const ok = (m: Method | null) => (m === "card" && canCard) || (m === "transfer" && canTransfer);
  const method: Method | null = ok(picked) ? picked : canCard ? "card" : canTransfer ? "transfer" : null;
  const amount = price.toLocaleString("en-US");

  async function payCard() {
    if (busy) return;
    const mine = ++attempt.current;
    setBusy(true);
    setErr("");
    setOut(false);
    try {
      const res = await fetch("/api/chargily/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ itemType, itemId }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (mine !== attempt.current) return;
      if (!res.ok || !data.url) {
        setErr(data.error || "تعذّر بدء الدفع.");
        setBusy(false);
        return;
      }
      // انتقال كامل لا نافذة منبثقة: النوافذ تُحجب على الهواتف كثيراً
      window.location.href = data.url;
      /* داخل التطبيق تُفتح الصفحة في المتصفّح، وتبقى هذه مكانها */
      if (appMode) { setBusy(false); setOut(true); }
      /* أوقف التلميذ الانتقال قبل أن يكتمل: لا حدث يخبرنا، فنحرّر الزرّ بعد مهلة */
      else setTimeout(() => { if (mine === attempt.current) setBusy(false); }, 12000);
    } catch {
      if (mine !== attempt.current) return;
      setErr("تعذّر الاتصال. تحقّق من الإنترنت.");
      setBusy(false);
    }
  }

  const pick = (m: Method) => { attempt.current++; setBusy(false); setOut(false); setPicked(m); setErr(""); };

  return (
    <div className="bz-pm" dir="rtl">
      <h4 id={`${id}-t`}>طريقة الدفع</h4>
      <div role="radiogroup" aria-labelledby={`${id}-t`} className="bz-pm-list">
        <Tile name={id} value="card" on={method === "card"} off={!canCard} icon="card" title="البطاقة الذهبية أو CIB"
          hint={canCard ? "يُفتح المحتوى مباشرة بعد الدفع" : "اختر التحويل عبر بريد الجزائر"} badge={canCard ? undefined : "غير متاحة الآن"} onPick={pick} />
        {canTransfer && (
          <Tile name={id} value="transfer" on={method === "transfer"} icon="bank" title="تحويل عبر بريد الجزائر"
            hint="من BaridiMob أو مكتب البريد، ثمّ ترسل الوصل" onPick={pick} />
        )}
      </div>

      {method && (
        <button type="button" className="bz-buy-main" disabled={busy} onClick={() => (method === "card" ? void payCard() : setSheet(true))}>
          {busy ? "جارٍ فتح صفحة الدفع…" : `ادفع ${amount} دج`}
        </button>
      )}
      {out && <p role="status" className="bz-pm-msg">أكمل الدفع في المتصفّح، ثمّ ارجع إلى هنا: يُفتح لك المحتوى وحده بعد التأكيد.</p>}
      {err && (
        <div role="alert" className="bz-pm-err">
          <p>{err}</p>
          {canTransfer && <button type="button" onClick={() => { pick("transfer"); setSheet(true); }}>ادفع بالتحويل عبر بريد الجزائر</button>}
        </div>
      )}
      {method === "card" && !err && !out && <p className="bz-pm-note"><Icon name="lock" size={13} />الدفع على صفحة Chargily الآمنة. لا نرى بيانات بطاقتك.</p>}
      {method === "transfer" && <p className="bz-pm-note"><Icon name="timer" size={13} />يُفتح المحتوى في حسابك بعد أن تتأكّد الإدارة من وصول المبلغ.</p>}

      {canTransfer && (
        <TransferSheet open={sheet} onClose={() => setSheet(false)} cfg={cfg} itemType={itemType} itemId={itemId} title={title} price={price} kind={kind} />
      )}
    </div>
  );
}
