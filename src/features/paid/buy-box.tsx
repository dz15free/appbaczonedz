"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/auth-provider";
import { PurchaseOptions } from "@/features/paid/purchase-options";
import { listenHasAccess, type PaidItemType } from "@/features/paid/paid-access";
import { itemPath, sellPath } from "@/features/paid/item-link";

const OPEN: Record<PaidItemType, string> = { room: "ادخل الغرفة", library: "افتح الملخّص", course: "ابدأ الدورة" };

/** الدفع في صفحة البيع: الدخول أوّلاً لأنّ المحتوى يُفتح في حساب صاحبه */
export function BuyBox({ type, id, title, price }: { type: PaidItemType; id: string; title: string; price: number }) {
  const { user, loading } = useAuth();
  const [has, setHas] = useState(false);
  const uid = user?.uid;
  useEffect(() => (uid ? listenHasAccess(uid, type, id, setHas) : undefined), [uid, type, id]);

  if (loading) return <div className="h-40 animate-pulse rounded-2xl bg-border/60" aria-hidden="true" />;
  if (has) return <Link href={itemPath(type, id)} className="bz-buy-main">{OPEN[type]}</Link>;
  if (!uid) {
    const next = encodeURIComponent(sellPath(type, id));
    return (
      <div className="space-y-2.5">
        <p className="text-[13px] leading-relaxed text-text-muted">المحتوى يُفتح في حسابك، فادخل أوّلاً ثمّ ادفع من هذه الصفحة. الحساب مجّاني.</p>
        <Link href={`/register?next=${next}`} className="bz-buy-main">أنشئ حساباً وتابع</Link>
        <Link href={`/login?next=${next}`} className="bz-buy-alt">عندي حساب</Link>
      </div>
    );
  }
  return (
    <PurchaseOptions itemType={type} itemId={id} title={title} price={price} uid={uid} onDone={() => setHas(true)} />
  );
}
