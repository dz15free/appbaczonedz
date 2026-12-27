"use client";

import { useEffect, useState } from "react";
import { ref, push, set, update, onValue, query, limitToLast, get } from "firebase/database";
import { isFirebaseConfigured, rtdb } from "@/lib/firebase/config";
import { threadId, addNotification } from "@/features/community/social";
import { tryPushNotification } from "@/lib/push";
import { authHeader } from "@/lib/firebase/auth-header";

/* ════════════════════════════════════════════════════════════
   دردشة الدعم مع إدارة الموقع

   لا نظام رسائل جديد: نُعيد استعمال عقدة dms الموجودة.
   خيطان منفصلان حتى لا تختلط أسئلة الدفع بالأسئلة العامة:

     dms/{a_b}       → الدردشة العامة (نفس خيط الرسائل الخاصة)
     dms/{a_b}_pay   → دردشة الدفع وحدها

   قاعدة dms الحالية تشترط أن يحوي اسم الخيط هوية الكاتب،
   واللاحقة _pay لا تكسر ذلك — فلا حاجة لتعديل القواعد.
════════════════════════════════════════════════════════════ */

export type SupportKind = "general" | "payment";

export interface SupportInfo {
  adminUid?: string;
  adminName: string;
  adminEmail: string;
}

export const SUPPORT_DEFAULTS = {
  adminName: "BaczoneDz",
  adminEmail: "aouina.said.netfer@gmail.com",
};

export interface SupportMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: number;
  /** وصل الدفع: صورة أو ملفّ */
  type?: "text" | "image" | "file";
  attachmentId?: string;
  fileName?: string;
}

export function supportThreadId(uid: string, adminUid: string, kind: SupportKind) {
  const base = threadId(uid, adminUid);
  return kind === "payment" ? `${base}_pay` : base;
}

/** هوية جهة الدعم — يضبطها الأدمن مرّة من لوحة التحكّم */
export function useSupportInfo(): SupportInfo {
  const [info, setInfo] = useState<SupportInfo>({ ...SUPPORT_DEFAULTS });
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsub = onValue(ref(rtdb, "settings/support"), (snap) => {
      const v = (snap.val() as Partial<SupportInfo> | null) ?? {};
      setInfo({
        adminUid: v.adminUid,
        adminName: v.adminName || SUPPORT_DEFAULTS.adminName,
        adminEmail: v.adminEmail || SUPPORT_DEFAULTS.adminEmail,
      });
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);
  return info;
}

export async function setSupportAccount(adminUid: string, adminName: string, adminEmail: string) {
  await update(ref(rtdb, "settings/support"), { adminUid, adminName, adminEmail });
}

export function listenSupportMessages(
  uid: string, adminUid: string, kind: SupportKind, cb: (list: SupportMessage[]) => void
) {
  const tid = supportThreadId(uid, adminUid, kind);
  const q = query(ref(rtdb, `dms/${tid}/messages`), limitToLast(200));
  return onValue(q, (snap) => {
    const val = (snap.val() as Record<string, Omit<SupportMessage, "id">>) ?? {};
    cb(
      Object.entries(val)
        .map(([id, m]) => ({ id, ...m }))
        .sort((a, b) => a.createdAt - b.createdAt)
    );
  });
}

/**
 * إرسال في خيط الدعم — يعمل في الاتجاهين.
 * التلميذ يراسل الإدارة، والإدارة تردّ عليه، بنفس الدالة.
 * الإشعار يذهب دائماً إلى الطرف الآخر باسم المُرسِل.
 */
export async function sendSupportMessage(
  me: { uid: string; name: string },
  otherUid: string,
  otherName: string,
  kind: SupportKind,
  text: string,
  attachment?: { kind: "image" | "file"; dataUrl: string; name: string },
  /** عنوان إشعار الهاتف حين يكون للرسالة خبر محدّد */
  pushTitle?: string
) {
  const trimmed = text.trim();
  if (!trimmed || !otherUid) return;
  const tid = supportThreadId(me.uid, otherUid, kind);
  const suffix = kind === "payment" ? "_pay" : "";

  /* المرفق أوّلاً: إن تعذّر لم تصل رسالة تقول «هذا الوصل» بلا وصل */
  let attachmentId: string | null = null;
  if (attachment) {
    const a = push(ref(rtdb, `dms/${tid}/attachments`));
    await set(a, attachment.dataUrl);
    attachmentId = a.key;
  }
  const now = Date.now();
  await push(ref(rtdb, `dms/${tid}/messages`), {
    senderId: me.uid,
    text: trimmed.slice(0, 2000),
    createdAt: now + 1,
  });
  if (attachment && attachmentId) {
    await push(ref(rtdb, `dms/${tid}/messages`), {
      senderId: me.uid, text: "", type: attachment.kind, attachmentId, fileName: attachment.name.slice(0, 120), createdAt: now + 2,
    });
  }

  /* وصل من تلميذ: ردّ فوريّ بأنّ التحقّق جارٍ. الخادم يتجاهله إن كان
     المُرسِل هو الإدارة. والوصل وصل ولو تعذّر الردّ. */
  const replyToReceipt = kind === "payment" && attachment
    ? async () => fetch("/api/paid/receipt", {
        method: "POST", headers: { "Content-Type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ at: now + 2 }),
      }).catch(() => {})
    : null;

  // قائمة المحادثات لكلا الطرفين. المفتاح يحمل لاحقة _pay ليظهر خيط
  // الدفع منفصلاً، وصفحة الرسائل تعرف كيف تفكّها (parseThreadUid).
  const tag = kind === "payment" ? " — الدفع" : "";
  await update(ref(rtdb, `dmThreads/${me.uid}`), {
    [`${otherUid}${suffix}`]: { name: `${otherName}${tag}`, lastText: trimmed, lastAt: Date.now() },
  });
  await update(ref(rtdb, `dmThreads/${otherUid}`), {
    [`${me.uid}${suffix}`]: { name: `${me.name}${tag}`, lastText: trimmed, lastAt: Date.now() },
  });

  // إشعار للطرف الآخر — باسم المُرسِل صريحاً، وبرابط يفتح الخيط الصحيح
  const link = `${kind === "payment" ? "/pay/chat" : "/messages"}/${me.uid}?name=${encodeURIComponent(me.name)}`;
  // اسم مختلف عن وسيط الدالة text تفادياً لإعادة التعريف
  const notifText = kind === "payment"
    ? `💳 ${me.name} — بشأن الدفع: ${trimmed.slice(0, 60)}`
    : `💬 ${me.name}: ${trimmed.slice(0, 60)}`;

  await addNotification(otherUid, {
    type: kind === "payment" ? "payment" : "support",
    text: notifText,
    link,
  });

  // ويصل أيضاً كإشعار متصفّح والموقع مغلق
  // الرمز في العنوان وحده: كان يتكرّر في العنوان والنصّ معاً.
  tryPushNotification(otherUid, {
    title: pushTitle ?? (kind === "payment" ? "محادثة الدفع" : "💬 رسالة جديدة"),
    body: `${me.name}: ${trimmed.slice(0, 60)}`,
    link,
  });
  if (replyToReceipt) await replyToReceipt();
}

/** وصل تحويل من التلميذ إلى الإدارة، في محادثة الدفع */
export const sendPaymentReceipt = (
  me: { uid: string; name: string }, adminUid: string, adminName: string, text: string,
  receipt: { kind: "image" | "file"; dataUrl: string; name: string }
) => sendSupportMessage(me, adminUid, adminName, "payment", text, receipt);

/** يفكّ لاحقة _pay من معرّف المحادثة القادم من قائمة الرسائل */
export function parseThreadUid(raw: string): { uid: string; kind: SupportKind } {
  return raw.endsWith("_pay")
    ? { uid: raw.slice(0, -4), kind: "payment" }
    : { uid: raw, kind: "general" };
}

/** عدد الرسائل غير المقروءة تقريبياً — آخر رسالة من الطرف الآخر */
export async function hasUnreadFromAdmin(uid: string, adminUid: string, kind: SupportKind) {
  const tid = supportThreadId(uid, adminUid, kind);
  const snap = await get(query(ref(rtdb, `dms/${tid}/messages`), limitToLast(1)));
  const val = (snap.val() as Record<string, SupportMessage> | null) ?? null;
  if (!val) return false;
  const last = Object.values(val)[0];
  return last?.senderId === adminUid;
}
