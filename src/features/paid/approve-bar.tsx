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

   رسالة التلميذ تحمل رقم ما اشتراه، فلا يُفتح شيء قبل أن ترى الإدارة
   المبلغ في حسابها. ثمّ زرّان: الرابط مع الكود (ويُفتح المحتوى في
   حسابه)، أو الكود وحده (ويُفتح حين يكتبه).
════════════════════════════════════════════════════════════ */

const KIND: Record<PaidItemType, string> = { library: "الملخّص", room: "الغرفة", course: "الدورة" };

type Target = { type: PaidItemType; id: string };

export function ApproveBar({ me, other, texts }: {
  me: { uid: string; name: string }; other: { uid: string; name: string };
  /** نصوص رسائل التلميذ، من الأقدم إلى الأحدث */
  texts: string[];
}) {
  const [busy, setBusy] = useState<"open" | "code" | null>(null);

  /* أحدث ما طلبه ولم يُفتح له بعد */
  async function find(): Promise<{ target: Target; item: ApproveResult } | null> {
    let opened: string | null = null;
    for (const target of parseItemLinks(texts.join("\n")).slice(0, 5)) {
      const item = await approveTransfer(other.uid, target.type, target.id, "check").catch(() => null);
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
    const item = await approveTransfer(other.uid, target.type, target.id, "check");
    if (item.already) { toast.info(`«${item.title}» مفتوح له من قبل.`); return null; }
    return { target, item };
  }

  async function run(action: "open" | "code") {
    if (busy) return;
    setBusy(action);
    try {
      const found = await find();
      if (!found) return;
      const { target, item } = found;
      const ok = await bzConfirm({
        title: "وصل المبلغ؟",
        body: `${KIND[target.type]} «${item.title}» بـ ${item.price.toLocaleString("en-US")} دج، إلى ${other.name}. تأكّد من وصول المبلغ إلى حسابك أوّلاً. ${action === "open" ? "يُفتح له المحتوى فوراً، ويصله الرابط والكود، وتُسجَّل المبيعة." : "يصله الكود وحده، ويُفتح المحتوى وتُسجَّل المبيعة حين يكتبه. الكود لتلميذ واحد."}`,
        confirmLabel: action === "open" ? "وصل، أرسل الرابط والكود" : "وصل، أرسل الكود",
      });
      if (!ok) return;
      const { code } = await approveTransfer(other.uid, target.type, target.id, action);
      if (action === "code") {
        if (!code) throw new Error("لم يُنشأ الكود. أعد المحاولة.");
        await sendSupportMessage(me, other.uid, other.name, "payment", `وصلنا الدفع، شكرا ليك.\nهذا الكود تاع ${KIND[target.type]} «${item.title}»:\n${code}`, undefined, "وصلك الكود");
        toast.success(`أُرسل الكود إلى ${other.name}`);
        return;
      }
      toast.success(`فُتح «${item.title}» في حساب ${other.name}`);
      /* الرسالة مساعدة: فُتح له المحتوى ولو تعذّرت */
      await sendSupportMessage(me, other.uid, other.name, "payment",
        `وصلنا الدفع، شكرا ليك.\n${KIND[target.type]}: ${item.title}\n\nادخل من هنا، راه مفتوح في حسابك في الموقع وفي التطبيق:\nhttps://baczone.app${itemPath(target.type, target.id)}${code ? `\n\nوإذا طلبلك الكود، راهو هنا:\n${code}` : ""}`,
        undefined, "فُتح لك المحتوى").catch(() => toast.error("فُتح المحتوى، لكنّ الرسالة لم تصل. اكتب له بنفسك."));
    } catch (e) {
      toast.error(errorText(e, "تعذّر فتح المحتوى. أعد المحاولة."));
    } finally { setBusy(null); }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <b className="w-full text-xs text-text-muted">وصلك المبلغ في حسابك؟</b>
      <button type="button" onClick={() => run("open")} disabled={!!busy} className="bz-buy-alt flex-1">
        <Icon name="send" size={16} />
        <span>{busy === "open" ? "لحظة…" : "أرسل الرابط والكود"}</span>
      </button>
      <button type="button" onClick={() => run("code")} disabled={!!busy} className="bz-buy-alt flex-1">
        <Icon name="lock" size={16} />
        <span>{busy === "code" ? "لحظة…" : "أرسل الكود وحده"}</span>
      </button>
    </div>
  );
}
