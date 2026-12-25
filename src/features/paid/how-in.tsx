"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useAuth } from "@/features/auth/auth-provider";
import { openOnSite } from "@/features/paid/saved-items";
import type { PaidItemType } from "@/features/paid/paid-access";

/* ════════════════════════════════════════════════════════════
   «كيف أدخل؟» داخل التطبيق — أربع خطوات، صورة لكلّ خطوة

   فتح اللوح يحفظ العنصر في «قائمتي» ويعلّمه: أوّل ما يدخل التلميذ الموقع
   بحسابه تُفتح له صفحته وحدها، فلا يبحث عنها.

   🔒 لا رابط ولا زرّ إلى الموقع ولا سعر هنا: سياسة Google Play تمنع أن
   يقود التطبيق إلى صفحة فيها دفع، وتسمح بأن يخبر أنّ الشراء في الموقع.
════════════════════════════════════════════════════════════ */

const W: Record<PaidItemType, { the: string; open: string; found: string; it: string }> = {
  room: { the: "الغرفة", open: "تُفتح", found: "مفتوحة", it: "اسمها" },
  course: { the: "الدورة", open: "تُفتح", found: "مفتوحة", it: "اسمها" },
  library: { the: "الملخّص", open: "يُفتح", found: "مفتوحاً", it: "اسمه" },
};

/** زرّ خارج البطاقة: داخل التطبيق يفتح الشرح، وفي الموقع ينزل إلى الدفع */
export function goToBuy(anchor: string) {
  const box = document.getElementById(anchor);
  const how = box?.querySelector<HTMLButtonElement>("[data-howin]");
  if (how?.getClientRects().length) how.click();
  else box?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function HowInSheet({ open, onClose, uid, itemType, itemId, title }: {
  open: boolean; onClose: () => void; uid: string; itemType: PaidItemType; itemId: string; title: string;
}) {
  const { user } = useAuth();
  const [at, setAt] = useState(0);
  const [saved, setSaved] = useState(true);
  const track = useRef<HTMLOListElement>(null);
  const w = W[itemType];

  useEffect(() => {
    if (!open) return;
    setAt(0);
    let alive = true;
    openOnSite(uid, itemType, itemId, title).then((ok) => { if (alive) setSaved(ok); });
    return () => { alive = false; };
  }, [open, uid, itemType, itemId, title]);

  const steps = [
    { img: "2-browser", y: "0%", title: "افتح المتصفّح واكتب baczone.app",
      text: "اخرج من التطبيق وافتح Chrome، أو أيّ برنامج تفتح به المواقع. اكتب baczone.app في الخانة التي في الأعلى، ثمّ اضغط زرّ الدخول في لوحة المفاتيح." },
    { img: "3-login", y: "100%", title: "سجّل الدخول بحسابك هذا",
      text: "اضغط «تسجيل الدخول»، واكتب البريد وكلمة المرور اللذين تستعملهما في التطبيق. تفعلها مرّة واحدة، ثمّ يتذكّرك المتصفّح.", mail: user?.email },
    { img: "10-item", y: "0%", title: saved ? `${w.open} لك صفحة ${w.the} وحدها` : `ابحث عن ${w.the} في الموقع`,
      text: "انزل في الصفحة، واختر طريقة الدفع التي تناسبك، واتبع ما يظهر أمامك.",
      more: saved ? `لم تظهر؟ تجد ${w.it} في «قائمتي» في الصفحة الرئيسية للموقع.` : "" },
    { img: "9-open", y: "38%", title: "ارجع إلى التطبيق وادرس",
      text: `بعد تأكيد الدفع يصلك إشعار، وتجد ${w.the} ${w.found} هنا. لا تحتاج إلى كود.` },
  ];
  const last = at === steps.length - 1;
  const go = (n: number) => track.current?.children[n]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });

  return (
    <BottomSheet open={open} onClose={onClose} title={`كيف أدخل ${w.the}؟`} maxHeight="94vh">
      <div className="bz-hin">
        <p className="bz-hin-lead">الشراء في الموقع، والدراسة هنا. أربع خطوات فقط.</p>
        <div className="bz-hin-bar" role="img" aria-label={`الخطوة ${at + 1} من ${steps.length}`}>
          {steps.map((s, i) => <i key={s.img} data-on={i <= at || undefined} />)}
        </div>
        <ol ref={track} className="bz-hin-track" tabIndex={0} aria-label="الخطوات"
          onScroll={(e) => { const t = e.currentTarget; if (t.clientWidth) setAt(Math.min(steps.length - 1, Math.round(Math.abs(t.scrollLeft) / t.clientWidth))); }}>
          {steps.map((s, i) => (
            <li key={s.img} aria-hidden={i !== at || undefined}>
              <Image src={`/guide/pay/${s.img}.webp`} alt="" width={624} height={800} unoptimized loading="eager" style={{ objectPosition: `50% ${s.y}` }} />
              <h4><i aria-hidden="true">{i + 1}</i>{s.title}</h4>
              <p>{s.text}</p>
              {s.mail && <p className="bz-hin-mail"><small>حسابك هنا</small><bdi dir="ltr">{s.mail}</bdi></p>}
              {s.more && <small>{s.more}</small>}
            </li>
          ))}
        </ol>
        <div className="bz-hin-nav">
          {at > 0 && <button type="button" className="bz-buy-alt" onClick={() => go(at - 1)}>السابق</button>}
          <button type="button" className="bz-buy-main" onClick={() => (last ? onClose() : go(at + 1))}>{last ? "فهمت" : "التالي"}{!last && <Icon name="chevLeft" size={18} />}</button>
        </div>
      </div>
    </BottomSheet>
  );
}
