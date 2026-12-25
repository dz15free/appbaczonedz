"use client";

import { authHeader } from "@/lib/firebase/auth-header";
import type { PaidItemType } from "@/features/paid/paid-access";

export interface ApproveResult { title: string; price: number; already: boolean }

/** وصل التحويل: يُفتح المحتوى في حساب التلميذ مباشرة. `check` يسأل دون أن يفتح */
export async function approveTransfer(
  buyerUid: string, itemType: PaidItemType, itemId: string, check = false,
): Promise<ApproveResult> {
  const res = await fetch("/api/paid/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeader()) },
    body: JSON.stringify({ buyerUid, itemType, itemId, check }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ApproveResult> & { error?: string };
  if (!res.ok) throw new Error(data.error || "تعذّر فتح المحتوى. أعد المحاولة.");
  return data as ApproveResult;
}
