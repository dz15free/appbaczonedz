"use client";

import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBuildingColumns, faChalkboardUser, faCreditCard, faDoorOpen, faFileLines, faKey, faLock } from "@fortawesome/free-solid-svg-icons";
import {
  ensureCodeLookups, listenOwnerCodes, splitAmount, type AccessCode, type PaidItemType,
} from "@/features/paid/paid-access";
import { listenTeacherSales, type TeacherSale } from "@/features/paid/teacher-sales";
import { payoutWindow, VIA_LABEL, VIA_WAIT, type PaidVia } from "@/features/paid/payout-time";

/* لوحة أرباح الأستاذ — يراها هو والإدارة وحدهما (القاعدة تفرض ذلك).

   سؤال الأستاذ الأوّل: «كم لي، وكم وصلني؟» — فهو الرقم الكبير والشريط
   تحته. ثمّ من أين جاء، ثمّ العمليات واحدةً واحدة. مبيعات الأكواد
   والبطاقة قائمة واحدة: لو انفصلتا لجمع أرباحه بنفسه.

   🐛 كانت خانة «المبيعات» تعدّ الأكواد وحدها وتنسى مبيعات البطاقة. */

interface Operation {
  id: string;
  title: string;
  itemType: PaidItemType;
  via: PaidVia;
  buyer?: string;
  buyerUid?: string;
  price: number;
  commission: number;
  net: number;
  settled: boolean;
  at: number;
}

function toOperations(codes: AccessCode[], sales: TeacherSale[]): Operation[] {
  const fromCodes = codes.filter((c) => c.redeemedBy).map((c): Operation => {
    const { commission, owner } = splitAmount(c.price, c.commissionPct);
    return {
      id: c.id, title: c.itemTitle, itemType: c.itemType, via: c.via === "transfer" ? "transfer" : "code", buyer: c.redeemedName, buyerUid: c.redeemedBy,
      price: c.price, commission, net: owner, settled: Boolean(c.settled), at: c.redeemedAt ?? c.createdAt,
    };
  });
  const fromCard = sales.map((s): Operation => ({
    id: s.id, title: s.itemTitle, itemType: s.itemType, via: "card", buyerUid: s.buyerUid,
    price: s.price || 0, commission: s.commission || 0, net: s.net || 0, settled: Boolean(s.settled), at: s.paidAt,
  }));
  return [...fromCodes, ...fromCard].sort((a, b) => b.at - a.at);
}

const sum = (list: Operation[], pick: (o: Operation) => number) => list.reduce((n, o) => n + pick(o), 0);
const money = (n: number) => n.toLocaleString("en-US");
const ITEM = {
  course: { label: "دورة", icon: faChalkboardUser },
  library: { label: "ملفّ", icon: faFileLines },
  room: { label: "غرفة", icon: faDoorOpen },
} as const;
const VIA_ICON = { card: faCreditCard, transfer: faBuildingColumns, code: faKey } as const;
const FIRST = 8;

export function TeacherEarnings({ uid, forAdmin = false }: { uid: string; forAdmin?: boolean }) {
  const [codes, setCodes] = useState<AccessCode[] | null>(null);
  const [sales, setSales] = useState<TeacherSale[] | null>(null);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let indexed = false;
    return listenOwnerCodes(uid, (list) => {
      setCodes(list);
      // فهرسة أكواد الأستاذ القديمة — كما كانت تفعل اللوحة السابقة، من حسابه هو
      if (!forAdmin && !indexed) { indexed = true; void ensureCodeLookups(list.filter((c) => c.createdBy === uid)); }
    });
  }, [uid, forAdmin]);
  useEffect(() => listenTeacherSales(uid, setSales), [uid]);

  const ops = useMemo(() => toOperations(codes ?? [], sales ?? []), [codes, sales]);

  if (codes === null || sales === null) {
    return <div className="h-[260px] animate-pulse rounded-3xl bg-border/60" aria-hidden />;
  }

  const net = sum(ops, (o) => o.net);
  const paid = sum(ops.filter((o) => o.settled), (o) => o.net);
  const pending = net - paid;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const thisMonth = sum(ops.filter((o) => o.at >= monthStart.getTime()), (o) => o.net);
  const buyers = new Set(ops.map((o) => o.buyerUid).filter(Boolean)).size;
  const filtered = pendingOnly ? ops.filter((o) => !o.settled) : ops;
  const shown = all ? filtered : filtered.slice(0, FIRST);

  return (
    <section aria-label="لوحة الأرباح" className="overflow-hidden rounded-3xl border border-border bg-surface">
      <div className="bz-earnings-top p-5 text-white sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-extrabold">{forAdmin ? "أرباح الأستاذ" : "أرباحي"}</h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-white/75">
            <FontAwesomeIcon icon={faLock} className="h-2.5 w-2.5" /> {forAdmin ? "له وللإدارة فقط" : "لك وللإدارة فقط"}
          </span>
        </div>
        <p className="mt-4 text-sm text-white/75">الصافي بعد العمولة</p>
        <p className="font-display text-4xl font-extrabold leading-tight tabular-nums sm:text-5xl">
          {money(net)} <span className="text-lg font-bold text-white/75">دج</span>
        </p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/20" role="img" aria-label={`حُوّل ${money(paid)} دج من ${money(net)}`}>
          <div className="h-full rounded-full bg-white" style={{ width: net ? `${(paid / net) * 100}%` : 0 }} />
        </div>
        <dl className="mt-3 flex justify-between gap-4 text-sm">
          <div><dt className="text-xs text-white/75">{forAdmin ? "حُوّل إليه" : "حُوّل إليك"}</dt><dd className="font-extrabold tabular-nums">{money(paid)} دج</dd></div>
          <div className="text-end"><dt className="text-xs text-white/75">ينتظر التحويل</dt><dd className="font-extrabold tabular-nums">{money(pending)} دج</dd></div>
        </dl>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-x-reverse divide-border border-b border-border text-center">
        {[["هذا الشهر", `${money(thisMonth)} دج`], ["المبيعات", money(ops.length)], ["المشترون", money(buyers)]].map(([label, value]) => (
          <div key={label} className="px-2 py-4">
            <dd className="text-lg font-extrabold tabular-nums text-text-primary">{value}</dd>
            <dt className="mt-0.5 text-xs text-text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      <div className="p-4 sm:p-6">
        {ops.length === 0 ? (
          <p className="mx-auto max-w-sm py-8 text-center text-sm leading-relaxed text-text-muted">
            {forAdmin ? "لا مبيعات لهذا الأستاذ بعد." : "لا مبيعات بعد. تظهر هنا كلّ عملية شراء لدورة أو ملفّ أو غرفة مدفوعة لحظة إتمامها."}
          </p>
        ) : (
          <>
            {/* كم دخل وكم أخذ الموقع، بلا حساب يدوي */}
            <p className="text-sm leading-relaxed text-text-muted">
              مجموع المبيعات <b className="tabular-nums text-text-primary">{money(sum(ops, (o) => o.price))} دج</b>،
              وعمولة الموقع <b className="tabular-nums text-text-primary">{money(sum(ops, (o) => o.commission))} دج</b>.
            </p>
            {/* من أين جاء الربح، ومتى يصل: لكلّ طريقة دفع موعدها */}
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {(["card", "transfer", "code"] as const).map((via) => {
                const mine = ops.filter((o) => o.via === via);
                if (via === "code" && !mine.length) return null;
                const waiting = sum(mine.filter((o) => !o.settled), (o) => o.net);
                return (
                  <li key={via} className="flex items-start gap-3 rounded-2xl border border-border p-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                      <FontAwesomeIcon icon={VIA_ICON[via]} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-muted">{VIA_LABEL[via]}</p>
                      <p className="text-lg font-extrabold tabular-nums text-text-primary">{money(sum(mine, (o) => o.net))} دج</p>
                      <p className="text-xs leading-relaxed text-text-muted">
                        {waiting > 0 && <><b className="tabular-nums text-warning">{money(waiting)} دج ينتظر</b> · </>}
                        {via === "code" ? "تتّفق على موعده مع الإدارة" : <>{forAdmin ? "يصله" : "يصلك"} {VIA_WAIT[via]}</>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 flex items-center justify-between gap-3">
              <h3 className="font-display text-sm font-extrabold text-text-primary">العمليات</h3>
              <button
                type="button"
                aria-pressed={pendingOnly}
                onClick={() => { setPendingOnly((v) => !v); setAll(false); }}
                className={`min-h-[38px] rounded-full border px-4 text-xs font-bold transition ${pendingOnly ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-primary"}`}
              >
                ما ينتظر التحويل
              </button>
            </div>
            <ul className="mt-2 divide-y divide-border">
              {shown.map((o) => {
                const due = o.settled ? null : payoutWindow(o.via, o.at);
                return (
                <li key={`${o.via}-${o.id}`} className="flex items-center gap-3 py-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                    <FontAwesomeIcon icon={ITEM[o.itemType]?.icon ?? faFileLines} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-sm font-bold text-text-primary">{o.title}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-text-muted">
                      <FontAwesomeIcon icon={VIA_ICON[o.via]} className="h-2.5 w-2.5" />
                      <bdi>{VIA_LABEL[o.via]}</bdi> · <bdi>{new Date(o.at).toLocaleDateString("ar-DZ", { day: "numeric", month: "short", year: "numeric" })}</bdi>
                      {o.buyer && <> · <bdi>{o.buyer}</bdi></>}
                    </span>
                    {due && (
                      <span className={`mt-0.5 block text-xs font-bold ${due.late ? "text-danger" : "text-primary"}`}>
                        {due.late ? (forAdmin ? "تجاوز موعد التحويل" : "تجاوز الموعد، راسل الإدارة") : `${forAdmin ? "يصله" : "يصلك"} ${due.text}`}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block text-sm font-extrabold tabular-nums text-text-primary">{money(o.net)} دج</span>
                    <span className={`mt-0.5 block text-xs font-bold ${o.settled ? "text-text-muted" : "text-warning"}`}>{o.settled ? "حُوّل" : "ينتظر"}</span>
                  </span>
                </li>
                );
              })}
            </ul>
            {shown.length === 0 && <p className="py-6 text-center text-sm text-text-muted">حُوّلت المبالغ كلّها.</p>}
            {filtered.length > shown.length && (
              <button type="button" onClick={() => setAll(true)} className="mt-2 min-h-[44px] w-full rounded-full border border-border text-sm font-bold text-primary transition hover:bg-primary/5">
                كلّ العمليات ({filtered.length})
              </button>
            )}
          </>
        )}
        <p className="mt-4 text-xs leading-relaxed text-text-muted">
          {forAdmin
            ? "لوسم عملية كـ«محوّلة» استعمل السجلّ المالي في لوحة الإدارة."
            : `تصل المبالغ إلى حساب المنصّة أوّلاً، ثمّ تحوّلها الإدارة إليك بعد خصم العمولة: ${VIA_WAIT.card} إن دفع التلميذ بالبطاقة، و${VIA_WAIT.transfer} إن دفع عبر CCP أو بريدي موب.`}
        </p>
      </div>
    </section>
  );
}
