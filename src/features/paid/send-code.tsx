"use client";

import { useState } from "react";
import { get, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { Icon } from "@/components/ui/icon";
import { bzConfirm, bzPrompt } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import { createAccessCode, type PaidItemType } from "@/features/paid/paid-access";
import { itemPath, parseItemLink } from "@/features/paid/item-link";
import { sendSupportMessage } from "@/features/support/admin-chat";

/* ════════════════════════════════════════════════════════════
   كود الدخول من محادثة الدفع (الإدارة وحدها)

   من يدفع يدوياً يكتب للإدارة من زرّ الشراء، ورسالته تحمل رابط ما
   يريده. فيكفي بعد التأكّد من وصول المبلغ أن تضغط الإدارة زرّاً: يُولَّد
   الكود بسعر العنصر وصاحبه من قاعدة البيانات، ويصل للتلميذ في المحادثة.
════════════════════════════════════════════════════════════ */

const PATHS: Record<PaidItemType, string> = { library: "library", room: "rooms", course: "courses" };
const KIND: Record<PaidItemType, string> = { library: "الملخّص", room: "الغرفة", course: "الدورة" };

interface PaidItem { title: string; price: number; ownerId: string; ownerName: string }

async function readItem(type: PaidItemType, id: string): Promise<PaidItem | null> {
  const v = (await get(ref(rtdb, `${PATHS[type]}/${id}`))).val() as Record<string, unknown> | null;
  if (!v) return null;
  if (type === "course" ? v.type !== "paid" : !v.isPaid) return null;
  return {
    title: String(v.title ?? v.name ?? ""),
    price: Number(v.price) || 0,
    ownerId: String(v.uploaderId ?? v.ownerId ?? v.teacherId ?? ""),
    ownerName: String(v.uploaderName ?? v.ownerName ?? v.teacherName ?? ""),
  };
}

export function SendCodeBar({ me, other, texts }: {
  me: { uid: string; name: string }; other: { uid: string; name: string };
  /** نصوص رسائل التلميذ، من الأقدم إلى الأحدث */
  texts: string[];
}) {
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      let target = parseItemLink(texts.join("\n"));
      if (!target) {
        const link = await bzPrompt({ title: "ماذا اشترى؟", body: "الصق رابط الغرفة أو الدورة المدفوعة.", confirmLabel: "متابعة" });
        if (!link) return;
        target = parseItemLink(link);
        if (!target) { toast.error("هذا ليس رابط غرفة ولا دورة."); return; }
      }
      const item = await readItem(target.type, target.id);
      if (!item) { toast.error("العنصر غير موجود، أو هو مجّاني فلا يحتاج كوداً."); return; }
      const price = item.price.toLocaleString("en-US");
      const ok = await bzConfirm({
        title: "إرسال كود الدخول",
        body: `${KIND[target.type]} «${item.title}» بـ ${price} دج، إلى ${other.name}. أرسل الكود بعد أن تتأكّد من وصول المبلغ؛ يُسجَّل بيعاً عند استعماله.`,
        confirmLabel: "ولّد الكود وأرسله",
      });
      if (!ok) return;
      const code = await createAccessCode({
        itemType: target.type, itemId: target.id, itemTitle: item.title, price: item.price,
        ownerId: item.ownerId, ownerName: item.ownerName, createdBy: me.uid,
      });
      const path = itemPath(target.type, target.id);
      /* الكود وحده في رسالة ليُنسخ بلمسة، ثمّ الرابط والشرح في رسالة */
      await sendSupportMessage(me, other.uid, other.name, "payment",
        `وصلنا الدفع، شكراً لك.\n${KIND[target.type]}: ${item.title}\n\nافتح الرابط، والكود مكتوب فيه، ثمّ أكّد. وإن لم يظهر فالصقه في خانة «عندك كود دخول؟». يصلح لحساب واحد.\nhttps://baczone.app${path}${path.includes("?") ? "&" : "?"}code=${code}`, undefined, code);
      toast.success("وصل الكود إلى التلميذ في هذه المحادثة");
    } catch (e) {
      toast.error(errorText(e, "تعذّر إرسال الكود. أعد المحاولة."));
    } finally { setBusy(false); }
  }

  return (
    <button type="button" onClick={run} disabled={busy} className="bz-buy-alt mt-3">
      <Icon name="lock" size={16} />
      <span>{busy ? "لحظة…" : "وصل الدفع؟ أرسل كود الدخول"}</span>
    </button>
  );
}
