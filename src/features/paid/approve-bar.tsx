"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { bzConfirm, bzPrompt } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import type { PaidItemType } from "@/features/paid/paid-access";
import { approveTransfer, type ApproveResult } from "@/features/paid/approve";
import { itemPath, parseItemLink, parseItemLinks } from "@/features/paid/item-link";
import { sendSupportMessage } from "@/features/support/admin-chat";

/* ════════════════════════════════════════════════════════════
   تأكيد التحويل من محادثة الدفع (الإدارة وحدها)

   رسالة التلميذ تحمل رابط ما اشتراه. فبعد التأكّد من وصول المبلغ تكفي
   ضغطة: يُفتح المحتوى في حسابه، وتصله رسالة وإشعار. لا كود يُنقل.
════════════════════════════════════════════════════════════ */

const KIND: Record<PaidItemType, string> = { library: "الملخّص", room: "الغرفة", course: "الدورة" };

type Target = { type: PaidItemType; id: string };

export function ApproveBar({ me, other, texts }: {
  me: { uid: string; name: string }; other: { uid: string; name: string };
  /** نصوص رسائل التلميذ، من الأقدم إلى الأحدث */
  texts: string[];
}) {
  const [busy, setBusy] = useState(false);

  /* أحدث ما طلبه ولم يُفتح له بعد */
  async function find(): Promise<{ target: Target; item: ApproveResult } | null> {
    let opened: string | null = null;
    for (const target of parseItemLinks(texts.join("\n")).slice(0, 5)) {
      const item = await approveTransfer(other.uid, target.type, target.id, true).catch(() => null);
      if (item && !item.already) return { target, item };
      if (item?.already) opened ??= item.title;
    }
    const link = await bzPrompt({
      title: opened ? "ما طلبه مفتوح له" : "ماذا اشترى؟",
      body: opened ? `«${opened}» مفتوح في حسابه. إن دفع ثمن شيء آخر، فالصق رابطه.` : "الصق رابط الغرفة أو الدورة أو الملخّص.",
      confirmLabel: "متابعة",
    });
    if (!link) return null;
    const target = parseItemLink(link);
    if (!target) { toast.error("هذا ليس رابط غرفة ولا دورة ولا ملخّص."); return null; }
    const item = await approveTransfer(other.uid, target.type, target.id, true);
    if (item.already) { toast.info(`«${item.title}» مفتوح له من قبل.`); return null; }
    return { target, item };
  }

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const found = await find();
      if (!found) return;
      const { target, item } = found;
      const ok = await bzConfirm({
        title: "وصل المبلغ؟",
        body: `${KIND[target.type]} «${item.title}» بـ ${item.price.toLocaleString("en-US")} دج، إلى ${other.name}. تأكّد من وصول المبلغ إلى حسابك أوّلاً: يُفتح له المحتوى فوراً وتُسجَّل المبيعة.`,
        confirmLabel: "وصل، افتحه له",
      });
      if (!ok) return;
      await approveTransfer(other.uid, target.type, target.id);
      toast.success(`فُتح «${item.title}» في حساب ${other.name}`);
      /* الرسالة مساعدة: فُتح له المحتوى ولو تعذّرت */
      await sendSupportMessage(me, other.uid, other.name, "payment",
        `وصلنا الدفع، شكراً لك.\n${KIND[target.type]}: ${item.title}\n\nالمحتوى مفتوح الآن في حسابك، في الموقع وفي التطبيق.\nhttps://baczone.app${itemPath(target.type, target.id)}`,
        undefined, "فُتح لك المحتوى").catch(() => toast.error("فُتح المحتوى، لكنّ الرسالة لم تصل. اكتب له بنفسك."));
    } catch (e) {
      toast.error(errorText(e, "تعذّر فتح المحتوى. أعد المحاولة."));
    } finally { setBusy(false); }
  }

  return (
    <button type="button" onClick={run} disabled={busy} className="bz-buy-alt mt-3">
      <Icon name="check" size={16} />
      <span>{busy ? "لحظة…" : "وصل المبلغ؟ افتح له المحتوى"}</span>
    </button>
  );
}
