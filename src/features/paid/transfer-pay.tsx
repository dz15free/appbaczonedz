"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { toast, errorText } from "@/components/ui/toast";
import { prepareFile } from "@/lib/upload";
import { useAuth } from "@/features/auth/auth-provider";
import { sendPaymentReceipt, useSupportInfo } from "@/features/support/admin-chat";
import type { PaidItemType } from "@/features/paid/paid-access";
import { itemPath } from "@/features/paid/item-link";
import { digits, ripText, type PayConfig } from "@/features/paid/pay-config";

/* ════════════════════════════════════════════════════════════
   الدفع بالتحويل عبر بريد الجزائر — بلا وسيط

   المال ينتقل من حساب التلميذ إلى حساب المنصّة مباشرة (BaridiMob أو
   شبّاك البريد). الموقع لا يلمسه ولا يعرف بطاقة أحد: يعرض الحساب
   والمبلغ، ويوصل صورة الوصل إلى الإدارة، ومنها يعود كود الدخول.
════════════════════════════════════════════════════════════ */

/* الحدّ الأدنى للتحويل بين حسابين كما أعلنه بريد الجزائر */
const MIN_BARIDIMOB = 500;

function CopyRow({ label, value, copy, big }: { label: string; value: string; copy: string; big?: boolean }) {
  const [done, setDone] = useState(false);
  async function run() {
    try {
      await navigator.clipboard.writeText(copy);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch { toast.error("تعذّر النسخ. انقله يدوياً."); }
  }
  return (
    <div className="bz-tr-row">
      <div className="min-w-0">
        <span>{label}</span>
        <b data-big={big || undefined}><bdi>{value}</bdi></b>
      </div>
      <button type="button" onClick={run} aria-label={`نسخ ${label}`}><Icon name={done ? "check" : "copy"} size={16} />{done ? "نُسخ" : "نسخ"}</button>
    </div>
  );
}

export function TransferSheet({ open, onClose, cfg, itemType, itemId, title, price, kind }: {
  open: boolean; onClose: () => void; cfg: PayConfig; itemType: PaidItemType; itemId: string; title: string; price: number;
  /** «غرفة»، «ملخّص»، «دورة» */
  kind: string;
}) {
  const { user } = useAuth();
  const info = useSupportInfo();
  const [file, setFile] = useState<{ kind: "image" | "file"; dataUrl: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const amount = price.toLocaleString("en-US");

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/") && f.type !== "application/pdf") { toast.error("أرفق صورة الوصل أو ملفّ PDF."); return; }
    try { setFile(await prepareFile(f)); } catch (err) { toast.error(errorText(err, "تعذّر فتح الصورة.")); }
  }

  async function send() {
    if (!file || !user || busy) return;
    if (!info.adminUid) { toast.error("تعذّر الوصول إلى الإدارة الآن. أعد المحاولة بعد قليل."); return; }
    setBusy(true);
    try {
      await sendPaymentReceipt({ uid: user.uid, name: user.displayName || "تلميذ" }, info.adminUid, info.adminName,
        `حوّلت ${amount} دج عبر بريد الجزائر، ثمن ${kind}: ${title}\nhttps://baczone.app${itemPath(itemType, itemId)}`, file);
      setSent(true);
    } catch (err) {
      toast.error(errorText(err, "لم يصل الوصل. تأكّد من الإنترنت وأعد الإرسال."));
    } finally { setBusy(false); }
  }

  return (
      <BottomSheet open={open} onClose={onClose} title="الدفع عبر بريد الجزائر" maxHeight="92vh">
        {sent ? (
          <div className="bz-tr-done">
            <span><Icon name="check" size={28} /></span>
            <h3>وصلنا الوصل</h3>
            <p>تتحقّق الإدارة من دخول المبلغ، ثمّ يصلك كود الدخول في رسائلك مع إشعار.</p>
            <Link href={`/messages/${info.adminUid}_pay`} className="bz-buy-main">افتح محادثة الدفع</Link>
          </div>
        ) : (
          <div className="bz-tr">
            <section>
              <h3><i>1</i>حوّل المبلغ إلى هذا الحساب</h3>
              <div className="bz-tr-box">
                <CopyRow label="المبلغ" value={`${amount} دج`} copy={String(price)} big />
                <CopyRow label="رقم الحساب (RIP)" value={ripText(cfg.rip ?? "")} copy={digits(cfg.rip ?? "")} />
                <CopyRow label="باسم" value={cfg.holder ?? ""} copy={cfg.holder ?? ""} />
              </div>
              <p>من BaridiMob: اختر التحويل، والصق رقم الحساب والمبلغ، وتأكّد من الاسم قبل التأكيد. ثمّ احفظ صورة الوصل.</p>
              {price < MIN_BARIDIMOB && <p className="bz-card-off">قد لا يقبل BaridiMob تحويلاً أقلّ من {MIN_BARIDIMOB} دج. ادفع هذا المبلغ من مكتب البريد، أو راسل الإدارة.</p>}
            </section>
            <section>
              <h3><i>2</i>أرفق صورة الوصل</h3>
              <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={pick} />
              <button type="button" className="bz-tr-file" onClick={() => input.current?.click()}>
                {file?.kind === "image"
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={file.dataUrl} alt="صورة الوصل" />
                  : <Icon name={file ? "file" : "image"} size={24} />}
                <span><b>{file ? "تغيير الوصل" : "اختر صورة الوصل"}</b><small>{file ? file.name : "لقطة من BaridiMob، أو صورة ورقة البريد"}</small></span>
              </button>
            </section>
            <button type="button" className="bz-buy-main w-full" disabled={!file || busy} onClick={send}>{busy ? "جارٍ الإرسال…" : "أرسل الوصل"}</button>
            <p className="bz-tr-note">يراه فريق الإدارة وحده. لا نطلب أبداً رقم بطاقتك ولا رمزها السرّي.</p>
          </div>
        )}
      </BottomSheet>
  );
}
