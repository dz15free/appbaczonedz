"use client";

import { authHeader } from "@/lib/firebase/auth-header";
import type { PaidItemType } from "@/features/paid/paid-access";

export interface ApproveResult { title: string; price: number; already: boolean; code?: string }

/** وصل التحويل. `open` يفتح المحتوى في حساب التلميذ ويُرجع كوده،
    و`code` يُنشئ الكود وحده فيُفتح حين يكتبه، و`check` يسأل ولا يغيّر شيئاً */
export async function approveTransfer(
  buyerUid: string, itemType: PaidItemType, itemId: string, action: "check" | "open" | "code",
): Promise<ApproveResult> {
  const res = await fetch("/api/paid/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeader()) },
    body: JSON.stringify({ buyerUid, itemType, itemId, action }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ApproveResult> & { error?: string };
  if (!res.ok) throw new Error(data.error || "تعذّر فتح المحتوى. أعد المحاولة.");
  return data as ApproveResult;
}
