"use client";

import { useEffect, useState } from "react";
import { toast, errorText } from "@/components/ui/toast";
import { listenCardPayments, markSaleSettled, type CardPayment } from "@/features/paid/teacher-sales";
import { payoutWindow } from "@/features/paid/payout-time";

/* 🐛 «السجلّ المالي» يعدّ الأكواد والتحويلات وحدها، ولم يكن لمبيعات البطاقة
   زرّ وسم في أيّ مكان: تحوّل الإدارة المبلغ ويبقى عند الأستاذ «ينتظر». */
const money = (n: number) => (n || 0).toLocaleString("en-US");

export function CardSales() {
  const [rows, setRows] = useState<CardPayment[] | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    const unsub = listenCardPayments(setRows);
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  async function mark(r: CardPayment) {
    setBusy(r.id);
    try { await markSaleSettled(r.ownerId, r.id, !r.settled); }
    catch (e) { toast.error(errorText(e, "تعذّر الحفظ.")); }
    setBusy("");
  }

  if (!rows) return <p className="py-4 text-center text-xs text-text-muted">جارٍ التحميل…</p>;
  if (!rows.length) return <p className="py-4 text-center text-xs text-text-muted">لا مبيعات بالبطاقة بعد.</p>;
  const waiting = rows.filter((r) => r.ownerId && !r.settled).reduce((n, r) => n + (r.net || 0), 0);
  return (
    <div>
      <p className="mb-3 text-sm">للأساتذة عندك من البطاقة: <b className="tabular-nums">{money(waiting)} دج</b></p>
      <ul className="max-h-72 space-y-2 overflow-y-auto">
        {rows.map((r) => {
          const due = r.settled ? null : payoutWindow("card", r.paidAt);
          return (
            <li key={r.id} className="rounded-lg border border-border bg-background p-2.5 text-xs">
              <p dir="auto" className="truncate font-bold">{r.itemTitle}</p>
              <p className="mt-1 text-text-muted">الأستاذ: {r.ownerName || "بلا أستاذ"} · {new Date(r.paidAt).toLocaleDateString("ar-DZ")}</p>
              <p className="mt-1">السعر <b>{money(r.price)}</b> · عمولتك <b>{money(r.commission)}</b> · للأستاذ <b>{money(r.net)} دج</b></p>
              {due && r.ownerId && <p className={`mt-1 font-bold ${due.late ? "text-danger" : "text-primary"}`}>{due.late ? "تجاوز موعد التحويل" : `حوّلها ${due.text}`}</p>}
              {r.ownerId && (
                <button type="button" disabled={busy === r.id} onClick={() => void mark(r)}
                  className="mt-2 min-h-[36px] w-full rounded-md bg-primary/10 font-bold text-primary transition hover:bg-primary/20 disabled:opacity-60">
                  {r.settled ? "حُوّلت للأستاذ · تراجع" : "وسم كـ«حُوّلت»"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
