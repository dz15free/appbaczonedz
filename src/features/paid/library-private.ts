"use client";

import { ref, get, set, update, remove, onValue } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

/* ════════════════════════════════════════════════════════════
   🔒 روابط الملخّصات المدفوعة

   كان رابط الملفّ المدفوع يُحفظ في `library/<id>/fileUrl`، وهذه العقدة
   يقرؤها كلّ مستخدم مسجّل. فكلّ من يعرف كيف يقرأ القاعدة كان يحصل على
   الرابط دون أن يشتري.

   الآن الرابط المدفوع في `libraryPrivate/<id>/fileUrl`، ولا يقرؤه إلّا:
   صاحب الملخّص، أو الأدمن، أو من له إثبات شراء (`purchases`) أو وصول
   (`userAccess`). وقاعدة `library` نفسها ترفض أيّ رابط في سجلّ مدفوع،
   فلا يعود التسريب حتى بالخطأ.
════════════════════════════════════════════════════════════ */

const privRef = (id: string) => ref(rtdb, `libraryPrivate/${id}/fileUrl`);

/** يحفظ الرابط المدفوع (بعد إنشاء السجلّ العامّ — القاعدة تتحقّق من صاحبه) */
export async function setPaidFileUrl(id: string, url: string) {
  await set(privRef(id), url);
}

export async function removePaidFileUrl(id: string) {
  await remove(ref(rtdb, `libraryPrivate/${id}`)).catch(() => {});
}

/** يستمع للرابط — يعود null لمن لا يحقّ له، فالقاعدة ترفض القراءة */
export function listenPaidFileUrl(id: string, cb: (url: string | null) => void) {
  return onValue(
    privRef(id),
    (snap) => cb(typeof snap.val() === "string" ? (snap.val() as string) : null),
    () => cb(null),
  );
}

/**
 * ينقل روابط الملخّصات المدفوعة القديمة إلى العقدة المحميّة ويمسحها من
 * السجلّ العامّ. يُشغَّل من لوحة الأدمن، ويُعاد بأمان (لا يلمس ما نُقل).
 */
export async function migratePaidLibraryLinks(): Promise<number> {
  let moved = 0;
  try {
    const snap = await get(ref(rtdb, "library"));
    const all = (snap.val() as Record<string, { isPaid?: boolean; fileUrl?: string }> | null) ?? {};
    for (const [id, e] of Object.entries(all)) {
      if (!e?.isPaid || !e.fileUrl) continue;
      try {
        await set(privRef(id), e.fileUrl);
        await update(ref(rtdb, `library/${id}`), { fileUrl: "" });
        moved++;
      } catch { /* نكمل البقيّة */ }
    }
  } catch { /* لا نُفشل اللوحة */ }
  return moved;
}
