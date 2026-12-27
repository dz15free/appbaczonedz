"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { toast, errorText } from "@/components/ui/toast";
import { prepareFile } from "@/lib/upload";
import { useAuth } from "@/features/auth/auth-provider";
import { sendPaymentReceipt, useSupportInfo } from "@/features/support/admin-chat";
import type { PaidItemType } from "@/features/paid/paid-access";
import { itemRef } from "@/features/paid/item-link";
import { digits, postReady, type PayConfig } from "@/features/paid/pay-config";

/* ════════════════════════════════════════════════════════════
   الدفع بالتحويل عبر بريد الجزائر — بلا وسيط

   المال ينتقل من حساب التلميذ إلى حساب المنصّة مباشرة (BaridiMob أو
   شبّاك البريد). الموقع لا يلمسه ولا يعرف بطاقة أحد: يعرض الحساب
   والمبلغ، ويوصل صورة الوصل إلى الإدارة، وبتأكيدها يُفتح المحتوى.

   طريقان لا يحتاجان المعلومات نفسها: BaridiMob يطلب RIP، وعون الشبّاك
   يطلب رقم CCP ومفتاحه واسم صاحبه وعنوانه.
════════════════════════════════════════════════════════════ */

/* الحدّ الأدنى للتحويل بين حسابين كما أعلنه بريد الجزائر */
const MIN_BARIDIMOB = 500;

type Way = "mob" | "post";

/* ورقة الشبّاك صورةً في الهاتف: تُعرض على العون بلا إنترنت */
function savePostCard(cfg: PayConfig, amount: string) {
  const rows: [string, string][] = [
    ["رقم CCP", digits(cfg.ccp ?? "")], ["المفتاح (clé)", digits(cfg.ccpKey ?? "")],
    ["الاسم واللقب", cfg.holder ?? ""], ["العنوان", cfg.address ?? ""], ["المبلغ", `${amount} دج`],
  ];
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 250 + rows.length * 170;
  const g = c.getContext("2d");
  if (!g) return;
  const font = getComputedStyle(document.body).fontFamily;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#3044E0"; g.fillRect(0, 0, c.width, 150);
  g.textAlign = "right"; g.direction = "rtl";
  g.fillStyle = "#fff"; g.font = `800 50px ${font}`; g.fillText("الدفع في مكتب البريد", 1010, 94);
  rows.forEach(([label, value], i) => {
    const y = 240 + i * 170;
    g.fillStyle = "#5A6480"; g.font = `500 34px ${font}`; g.fillText(label, 1010, y);
    g.fillStyle = "#141B34"; g.font = `800 54px ${font}`; g.fillText(value, 1010, y + 66, 940);
  });
  const a = document.createElement("a");
  a.href = c.toDataURL("image/png"); a.download = "BacZone-CCP.png";
  a.click();
}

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

const WAYS: { id: Way; name: string; hint: string }[] = [
  { id: "mob", name: "BaridiMob", hint: "من هاتفك" },
  { id: "post", name: "مكتب البريد", hint: "في الشبّاك" },
];
const OPENS: Record<PaidItemType, string> = { room: "باب الغرفة", library: "الملخّص", course: "محتوى الدورة" };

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
  const id = useId();
  const canPost = postReady(cfg);
  const small = price < MIN_BARIDIMOB;
  const [picked, setPicked] = useState<Way | null>(null);
  /* مبلغ لا يقبله BaridiMob يبدأ من الشبّاك */
  const way: Way = canPost ? picked ?? (small ? "post" : "mob") : "mob";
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
        `${way === "post" ? `دفعت ${amount} دج في مكتب البريد` : `حوّلت ${amount} دج عبر ${canPost ? "BaridiMob" : "بريد الجزائر"}`}، ثمن ${kind}: ${title}\nرقم الطلب: ${itemRef(itemType, itemId)}`, file);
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
            <h3>رانا نتحقّقو من الوصل</h3>
            <p>كي يدخل المبلغ، يتفتحلك {OPENS[itemType]} ويوصلك إشعار، ومعاه رابط الدخول والكود في محادثة الدفع. ما تعاودش تخلّص.</p>
            <Link href={`/messages/${info.adminUid}_pay`} className="bz-buy-main">افتح محادثة الدفع</Link>
          </div>
        ) : (
          <div className="bz-tr">
            {canPost && (
              <div className="bz-tr-way" role="radiogroup" aria-label="من أين تدفع؟">
                {WAYS.map((w) => (
                  <label key={w.id} data-on={way === w.id || undefined}>
                    <input type="radio" name={id} checked={way === w.id} onChange={() => setPicked(w.id)} />
                    <b>{w.name}</b><small>{w.hint}</small>
                  </label>
                ))}
              </div>
            )}
            {way === "mob" ? (
              <section>
                <h3><i>1</i>حوّل المبلغ إلى هذا الحساب</h3>
                <div className="bz-tr-box">
                  <CopyRow label="المبلغ" value={`${amount} دج`} copy={String(price)} big />
                  <CopyRow label="رقم الحساب (RIP)" value={digits(cfg.rip ?? "")} copy={digits(cfg.rip ?? "")} />
                  <CopyRow label="باسم" value={cfg.holder ?? ""} copy={cfg.holder ?? ""} />
                </div>
                <p>في BaridiMob اختر التحويل، والصق رقم الحساب والمبلغ، وتأكّد من الاسم قبل التأكيد. ثمّ احفظ صورة الوصل.</p>
                {small && <p className="bz-card-off">قد لا يقبل BaridiMob تحويلاً أقلّ من {MIN_BARIDIMOB} دج. {canPost ? "اختر «مكتب البريد» لهذا المبلغ." : "ادفع هذا المبلغ من مكتب البريد، أو راسل الإدارة."}</p>}
              </section>
            ) : (
              <section>
                <h3><i>1</i>أعطِ هذه المعلومات لعون الشبّاك</h3>
                <dl className="bz-tr-box bz-tr-post">
                  <div><dt>رقم CCP</dt><dd><bdi>{digits(cfg.ccp ?? "")}</bdi></dd></div>
                  <div><dt>المفتاح (clé)</dt><dd><bdi>{digits(cfg.ccpKey ?? "")}</bdi></dd></div>
                  <div data-wide><dt>الاسم واللقب</dt><dd><bdi>{cfg.holder}</bdi></dd></div>
                  <div data-wide><dt>العنوان</dt><dd><bdi>{cfg.address}</bdi></dd></div>
                  <div data-wide><dt>المبلغ</dt><dd data-big>{amount} دج</dd></div>
                </dl>
                <button type="button" className="bz-buy-alt mt-3" onClick={() => savePostCard(cfg, amount)}><Icon name="image" size={16} /><span>احفظها صورة في هاتفك</span></button>
                <p>ادفع، ثمّ خذ وصل الدفع من العون واحتفظ به.</p>
              </section>
            )}
            <section>
              <h3><i>2</i>أرفق صورة الوصل</h3>
              <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={pick} />
              <button type="button" className="bz-tr-file" onClick={() => input.current?.click()}>
                {file?.kind === "image"
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={file.dataUrl} alt="صورة الوصل" />
                  : <Icon name={file ? "file" : "image"} size={24} />}
                <span><b>{file ? "تغيير الوصل" : "اختر صورة الوصل"}</b><small>{file ? file.name : way === "post" ? "صوّر ورقة الوصل كاملة وواضحة" : "لقطة الشاشة بعد نجاح التحويل"}</small></span>
              </button>
            </section>
            <button type="button" className="bz-buy-main w-full" disabled={!file || busy} onClick={send}>{busy ? "جارٍ الإرسال…" : "أرسل الوصل"}</button>
            <p className="bz-tr-note">يراه فريق الإدارة وحده. لا نطلب أبداً رقم بطاقتك ولا رمزها السرّي.</p>
          </div>
        )}
      </BottomSheet>
  );
}
