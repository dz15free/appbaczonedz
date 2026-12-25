"use client";

import { ref, get, set, update, push, onValue, remove, query, orderByChild, equalTo } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

/* ════════════════════════════════════════════
   نظام الوصول المدفوع بالأكواد (ملخّصات + غرف)
   - كل كود فريد، يُستخدم مرّة واحدة، يُقفل على أول حساب
   - عمولة الموقع نسبة مئوية (افتراضي 10%) يتحكّم بها الأدمن
════════════════════════════════════════════ */

/* «course» أُضيف لا استُبدل: الدورات تدخل نظام الملكية القائم بدل نظام
   ثانٍ. الأكواد وChargily ومنح الأدمن اليدوي تعمل عليها بلا تعديل. */
export type PaidItemType = "library" | "room" | "course";

export interface AccessCode {
  id: string;
  code: string;            // الكود الفريد (يُعطى للتلميذ)
  itemType: PaidItemType;
  itemId: string;          // معرّف الملخّص أو الغرفة
  itemTitle: string;       // للعرض في السجلّ
  price: number;           // السعر بالدينار
  commissionPct: number;   // نسبة عمولة الموقع وقت الإنشاء
  ownerId: string;         // الأستاذ/الناشر
  ownerName: string;
  createdBy: string;       // من ولّد الكود (أستاذ أو أدمن)
  createdAt: number;
  // بعد الاستخدام:
  redeemedBy?: string;     // uid التلميذ الذي قفل الكود
  redeemedName?: string;
  redeemedAt?: number;
  settled?: boolean;       // هل سوّى الأدمن حساب الأستاذ؟
  settledAt?: number;
  /** chargily: وصل بطاقة، بيعه مسجّل في teacherSales فلا يُحسب مرّتين.
      transfer: تحويل أكّدته الإدارة ففُتح مباشرة */
  via?: "chargily" | "transfer";
}

/** نسبة العمولة العامة (settings/commissionPct) */
export function useCommissionPct(): number {
  // قراءة متزامنة عبر hook بسيط
  return 10; // قيمة افتراضية تُستبدل عبر listenCommissionPct عند الحاجة
}
export async function getCommissionPct(): Promise<number> {
  try {
    const snap = await get(ref(rtdb, "settings/commissionPct"));
    const v = snap.val();
    return typeof v === "number" ? v : 10;
  } catch { return 10; }
}
export async function setCommissionPct(pct: number) {
  await set(ref(rtdb, "settings/commissionPct"), Math.max(0, Math.min(100, pct)));
}
export function listenCommissionPct(cb: (pct: number) => void) {
  return onValue(ref(rtdb, "settings/commissionPct"), (snap) => {
    const v = snap.val();
    cb(typeof v === "number" ? v : 10);
  });
}

/** توليد كود فريد قابل للقراءة */
function genCode(): string {
  const part = () => Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BZ-${part()}-${part()}`;
}

/** إنشاء كود دخول جديد لعنصر مدفوع */
export async function createAccessCode(input: {
  itemType: PaidItemType;
  itemId: string;
  itemTitle: string;
  price: number;
  ownerId: string;
  ownerName: string;
  createdBy: string;
}): Promise<string> {
  const commissionPct = await getCommissionPct();
  const code = genCode();
  const r = push(ref(rtdb, "accessCodes"));
  const data: Omit<AccessCode, "id"> = {
    code,
    itemType: input.itemType,
    itemId: input.itemId,
    itemTitle: input.itemTitle,
    price: input.price,
    commissionPct,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    createdBy: input.createdBy,
    createdAt: Date.now(),
  };
  await set(r, data);
  /* فهرس الكود ← معرّفه: الطريق الوحيد ليجد التلميذ كوده. السجلّ نفسه
     لم يعد قابلاً للسرد، فلا يرى أحد أكواد غيره غير المستعملة. */
  /* لا نُفشل التوليد إن رُفض الفهرس (قواعد لم تُنشر بعد): لوحة الأدمن
     تُكمل الفهرس الناقص تلقائياً عند فتحها. */
  await set(ref(rtdb, `accessCodeLookup/${code}`), r.key).catch(() => {});
  return code;
}

/* ════════════════════════════════════════════
   🔒 لماذا الفهرس

   كانت `accessCodes` مقروءة لكلّ مستخدم مسجّل، ومعها الأكواد التي لم
   تُستعمل بعد. أيّ حساب كان يستطيع سردها واستبدال كود اشتراه غيره،
   فيأخذ الملخّص أو الغرفة مجّاناً ويفقده صاحبه.

   الآن: السجلّ يُقرأ عنصراً عنصراً بمعرّفه، والسرد للأدمن ولصاحب
   الأكواد فقط. ويُوصَل إلى المعرّف من الكود نفسه عبر
   `accessCodeLookup/<الكود>`، وهذا الفهرس لا يُسرد أيضاً: من لا يملك
   الكود لا يجد شيئاً.
════════════════════════════════════════════ */

/** يُنشئ مدخل الفهرس للأكواد القديمة التي سبقته (الأدمن أو صاحب الكود) */
export async function ensureCodeLookups(codes: AccessCode[]) {
  for (const c of codes) {
    if (!c.code || c.redeemedBy) continue;
    try {
      const snap = await get(ref(rtdb, `accessCodeLookup/${c.code}`));
      if (!snap.exists()) await set(ref(rtdb, `accessCodeLookup/${c.code}`), c.id);
    } catch { /* القاعدة ترفض ما ليس لك — نتجاوزه */ }
  }
}

/** أكواد ولّدها مستخدم معيّن (أستاذ/أدمن) */
export function listenMyCodes(uid: string, cb: (codes: AccessCode[]) => void) {
  return onValue(query(ref(rtdb, "accessCodes"), orderByChild("createdBy"), equalTo(uid)), (snap) => {
    const val = (snap.val() as Record<string, Omit<AccessCode, "id">>) ?? {};
    cb(Object.entries(val).map(([id, c]) => ({ id, ...c })).filter((c) => c.via !== "chargily").sort((a, b) => b.createdAt - a.createdAt));
  });
}

/** أكواد مرتبطة بأستاذ (مالك المحتوى) — لإحصائياته الخاصّة */
export function listenOwnerCodes(ownerId: string, cb: (codes: AccessCode[]) => void) {
  return onValue(query(ref(rtdb, "accessCodes"), orderByChild("ownerId"), equalTo(ownerId)), (snap) => {
    const val = (snap.val() as Record<string, Omit<AccessCode, "id">>) ?? {};
    cb(Object.entries(val).map(([id, c]) => ({ id, ...c })).filter((c) => c.via !== "chargily").sort((a, b) => b.createdAt - a.createdAt));
  });
}

/** كل الأكواد (للأدمن: السجلّ المالي) */
export function listenAllCodes(cb: (codes: AccessCode[]) => void) {
  return onValue(query(ref(rtdb, "accessCodes"), orderByChild("createdAt")), (snap) => {
    const val = (snap.val() as Record<string, Omit<AccessCode, "id">>) ?? {};
    cb(Object.entries(val).map(([id, c]) => ({ id, ...c })).filter((c) => c.via !== "chargily").sort((a, b) => b.createdAt - a.createdAt));
  });
}

export async function deleteAccessCode(codeId: string, code?: string) {
  await remove(ref(rtdb, `accessCodes/${codeId}`));
  if (code) await remove(ref(rtdb, `accessCodeLookup/${code}`)).catch(() => {});
}

/** تعليم عملية بأنها سُوّيت (الأدمن دفع للأستاذ حصّته) */
export async function markSettled(codeId: string, settled: boolean) {
  await update(ref(rtdb, `accessCodes/${codeId}`), {
    settled,
    settledAt: settled ? Date.now() : null,
  });
}

/**
 * استبدال الكود من طرف التلميذ:
 * - يتحقّق من وجوده وعدم استخدامه
 * - يقفله على حساب التلميذ ويمنحه الوصول
 * يُرجع رسالة الخطأ أو null عند النجاح
 */
export async function redeemCode(code: string, uid: string, name: string): Promise<string | null> {
  const trimmed = code.trim().toUpperCase();
  if (!trimmed) return "أدخل الكود.";

  // الكود ← معرّفه عبر الفهرس (السجلّ لم يعد قابلاً للبحث المفتوح)
  if (!/^[A-Z0-9-]{4,40}$/.test(trimmed)) return "الكود غير صحيح.";
  let codeId: string | null = null;
  try {
    const idSnap = await get(ref(rtdb, `accessCodeLookup/${trimmed}`));
    codeId = typeof idSnap.val() === "string" ? (idSnap.val() as string) : null;
  } catch { codeId = null; }
  if (!codeId) return "الكود غير صحيح.";

  const snap = await get(ref(rtdb, `accessCodes/${codeId}`));
  const data = snap.val() as Omit<AccessCode, "id"> | null;
  if (!data || data.code !== trimmed) return "الكود غير صحيح.";

  if (data.redeemedBy) {
    if (data.redeemedBy === uid) {
      // أعد منح الوصول (مفيد إن فُقد)
      await grantAccess(uid, data.itemType, data.itemId, codeId);
      await recordPurchase(uid, data.itemType, data.itemId, codeId);
      return null;
    }
    return "هذا الكود مُستخدَم مسبقاً من حساب آخر.";
  }

  // اقفل الكود على هذا التلميذ وامنحه الوصول (عمليتان)
  await update(ref(rtdb, `accessCodes/${codeId}`), {
    redeemedBy: uid, redeemedName: name, redeemedAt: Date.now(),
  });
  await grantAccess(uid, data.itemType, data.itemId, codeId);
  await recordPurchase(uid, data.itemType, data.itemId, codeId);
  return null;
}

/**
 * إثبات شراء لا يمكن تزويره.
 * القيمة هي معرّف كود الدخول، وقاعدة Firebase تتحقّق أن هذا الكود
 * مُستهلَك فعلاً باسم هذا التلميذ ولهذا العنصر بالذات — فلا ينفع اختلاقه.
 * (بخلاف userAccess الذي يستطيع التلميذ الكتابة فيه بنفسه.)
 */
async function recordPurchase(uid: string, itemType: PaidItemType, itemId: string, codeId: string) {
  try {
    await set(ref(rtdb, `purchases/${uid}/${itemType}/${itemId}`), codeId);
  } catch { /* لا نُفشل عملية الاسترداد إن تعذّر التسجيل */ }
}

/** هل اشترى هذا التلميذ العنصر فعلاً؟ (يُستعمل لأهلية التقييم) */
export async function hasPurchased(uid: string, itemType: PaidItemType, itemId: string): Promise<boolean> {
  try {
    const snap = await get(ref(rtdb, `purchases/${uid}/${itemType}/${itemId}`));
    return snap.exists();
  } catch { return false; }
}

/**
 * منح الوصول لعنصر مدفوع.
 *
 * القيمة صارت معرّف كود الدخول بدل `true`، وقاعدة Firebase تتحقّق
 * أن هذا الكود مُستهلَك فعلاً باسم هذا التلميذ ولهذا العنصر — فلا
 * يستطيع أحد منح نفسه وصولاً دون شراء.
 *
 * القيم القديمة (`true`) تبقى صالحة عند القراءة، فلا يفقد أحد
 * وصولاً اشتراه قبل هذا التغيير.
 */
async function grantAccess(uid: string, itemType: PaidItemType, itemId: string, codeId: string) {
  try {
    await set(ref(rtdb, `userAccess/${uid}/${itemType}/${itemId}`), codeId);
  } catch {
    // الوصول ممنوح مسبقاً — القاعدة تمنع الكتابة فوقه، وهذا مقصود
  }
}

/** هل القيمة تعني وصولاً صالحاً؟ `true` قديمة أو معرّف كود جديد */
function isGranted(v: unknown): boolean {
  return v === true || (typeof v === "string" && v.length > 0);
}

/** هل لدى التلميذ وصول لعنصر؟ (استماع حيّ) */
export function listenHasAccess(uid: string, itemType: PaidItemType, itemId: string, cb: (has: boolean) => void) {
  return onValue(ref(rtdb, `userAccess/${uid}/${itemType}/${itemId}`), (snap) => {
    cb(isGranted(snap.val()));
  });
}

/** التحقّق مرّة واحدة */
export async function checkAccess(uid: string, itemType: PaidItemType, itemId: string): Promise<boolean> {
  try {
    const snap = await get(ref(rtdb, `userAccess/${uid}/${itemType}/${itemId}`));
    return isGranted(snap.val());
  } catch { return false; }
}

/** حساب توزيع المبلغ (عمولة الموقع وحصّة الأستاذ) */
export function splitAmount(price: number, commissionPct: number) {
  const commission = Math.round((price * commissionPct) / 100);
  const owner = price - commission;
  return { commission, owner };
}
