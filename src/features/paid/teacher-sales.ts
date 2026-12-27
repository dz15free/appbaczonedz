"use client";

import { ref, onValue, set, update, remove } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { contactHref, type ContactKey } from "@/features/paid/contact-links";

/* ════════════════════════════════════════════════════════════
   مبيعات الأستاذ عبر الدفع الإلكتروني · وبيانات تواصله

   **مبيعات الأكواد ومبيعات Chargily تظهران في لوحة واحدة.** لوحتان
   منفصلتان تعنيان أن يجمع الأستاذ أرباحه بنفسه — وهو أوّل مصدر للشكّ
   في المنصّة.

   والعمولة **مجمّدة مع كل عملية** لا محسوبة وقت العرض: لو حُسبت عند
   الفتح لتغيّرت أرباح مبيعات قديمة كلّما عدّل الأدمن النسبة.
════════════════════════════════════════════════════════════ */

export interface TeacherSale {
  id: string;
  buyerUid: string;
  itemType: "library" | "room" | "course";
  itemId: string;
  itemTitle: string;
  price: number;
  commissionPct: number;
  commission: number;
  net: number;
  method: "chargily";
  settled: boolean;
  paidAt: number;
}

/** مبيعات أستاذ واحد — يقرأها هو والأدمن فقط */
export function listenTeacherSales(uid: string, cb: (rows: TeacherSale[]) => void) {
  return onValue(ref(rtdb, `teacherSales/${uid}`), (snap) => {
    const val = (snap.val() as Record<string, Omit<TeacherSale, "id">> | null) ?? {};
    const rows = Object.entries(val).map(([id, r]) => ({ id, ...r }));
    rows.sort((a, b) => b.paidAt - a.paidAt);   // الأحدث أوّلاً
    cb(rows);
  });
}

/** سجلّ البطاقة كلّه — للإدارة وحدها (القاعدة تفرض ذلك) */
export interface CardPayment extends Omit<TeacherSale, "buyerUid"> { ownerId: string; ownerName: string }
export function listenCardPayments(cb: (rows: CardPayment[]) => void) {
  return onValue(ref(rtdb, "chargilyPayments"), (snap) => {
    const val = (snap.val() as Record<string, Omit<CardPayment, "id">> | null) ?? {};
    cb(Object.entries(val).map(([id, r]) => ({ ...r, id })).sort((a, b) => b.paidAt - a.paidAt));
  }, () => cb([]));
}

/** يُعلّم الأدمن العملية بعد تحويل المبلغ فعلاً إلى الأستاذ */
export async function markSaleSettled(ownerId: string, saleId: string, settled: boolean) {
  /* كتابة واحدة: لا يرى الأستاذ «حُوّل» والإدارة «ينتظر» إن انقطع الاتّصال بينهما */
  await update(ref(rtdb), {
    [`teacherSales/${ownerId}/${saleId}/settled`]: settled,
    [`chargilyPayments/${saleId}/settled`]: settled,
  });
}

/* ── بيانات تواصل الأستاذ ── */

export type ContactAudience = "admin" | "students" | "all";

export interface TeacherContact {
  /** رقم الهاتف — اختياري تماماً */
  phone?: string;
  /** روابط: فيسبوك · تيليغرام · إنستغرام · موقع… (`label` مفتاح الشبكة) */
  links?: { label: string; url: string }[];
  /** من يراها — قرار الأستاذ */
  audience: ContactAudience;
}

/* 🐛 «وضعتُ رقمي ولا يظهر»: كنّا نخزّن الجمهور في `visibility` بقيم
   admin/students/all، وقاعدة البيانات لا تقبل فيه إلّا public/private —
   فتُرفض كتابة البيانات كلّها. الآن `visibility` بلغة القاعدة (هل يقرؤها
   غير الإدارة؟) و`audience` يحمل اختيار الأستاذ بالضبط. */
function readAudience(v: { audience?: string; visibility?: string }): ContactAudience {
  const a = v.audience ?? v.visibility;
  if (a === "all" || a === "public") return "all";
  if (a === "students") return "students";
  return "admin";
}

export function listenTeacherContact(uid: string, cb: (c: TeacherContact | null) => void) {
  return onValue(ref(rtdb, `teacherContact/${uid}`), (snap) => {
    const v = snap.val() as (Omit<TeacherContact, "audience"> & { audience?: string; visibility?: string }) | null;
    cb(v ? { phone: v.phone, links: Object.values(v.links ?? {}), audience: readAudience(v) } : null);
  }, () => cb(null)); // خاصّة: القاعدة ترفض القراءة، فلا شيء يُعرض
}

export async function saveTeacherContact(uid: string, c: TeacherContact) {
  const links = (c.links ?? [])
    .filter((l) => l.url?.trim() && l.label?.trim())
    .slice(0, 6)
    .map((l) => ({ label: l.label.trim().slice(0, 40), url: contactHref(l.label.trim() as ContactKey, l.url) }));
  /* `set` لا `update`: كان مسح الرقم من الخانة لا يحذفه من القاعدة،
     فيبقى ظاهراً للتلاميذ بعد أن سحبه صاحبه. */
  await set(ref(rtdb, `teacherContact/${uid}`), {
    visibility: c.audience === "admin" ? "private" : "public",
    audience: c.audience,
    phone: c.phone?.trim().slice(0, 40) || null,
    links: links.length ? links : null,
    updatedAt: Date.now(),
  });
}

export async function clearTeacherContact(uid: string) {
  await remove(ref(rtdb, `teacherContact/${uid}`));
}
