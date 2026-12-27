"use client";

import { ref, onValue, query, limitToLast, get, set } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { keepWarm } from "@/lib/firebase/shared-read";
import type { AppNotification } from "@/features/community/social";
import { ENDED_TYPE } from "@/features/rooms/lesson-notice";

/* ════════════════════════════════════════════════════════════
   البثّ العامّ — القراءة

   سجلّ واحد في `broadcasts` يقرؤه كلّ مستخدم، و«مقروء» عنده هو
   (`broadcastReads/{uid}/{id}`).

   يكتب فيه الخادم وحده حصص الأساتذة (api/rooms/announce): «مباشر الآن»
   و«حصّة جديدة». أمّا الإشارة الجماعية في المنشورات صارت إشعاراً
   في صندوق كلّ شخص (community/group-mention.ts ومساره على الخادم)، لأنّ
   المنشور يبقى في صندوق صاحبه، والحصّة تنتهي بعد ساعات.
════════════════════════════════════════════════════════════ */

export interface Broadcast {
  id: string;
  type: string;
  text: string;
  link?: string;
  /** نطاق البثّ: كل الموقع أو غرفة/مجموعة بعينها */
  scope: "site" | "room" | "group";
  scopeId?: string;
  fromUid: string;
  fromName: string;
  createdAt: number;
  /** المنشور الذي وُلد منه البثّ — لحذفه معه */
  sourceId?: string;
  /** للتلاميذ وحدهم: لا يظهر عند بقيّة الأساتذة */
  audience?: "students";
  /** بعدها لا يظهر: حصّة انتهت */
  expiresAt?: number;
  roomId?: string;
  roomName?: string;
  subject?: string | null;
  startsAt?: number;
  paid?: boolean;
}

/* حذف بثّ منشور معيّن.
   الإشعار المرتبط بمنشور محذوف يقود إلى صفحة مفقودة، وهو أسوأ من عدم
   وجوده. فنحذفه مع مصدره. */
export async function deleteBroadcastsFor(sourceId: string) {
  if (!sourceId) return;
  const snap = await get(ref(rtdb, "broadcasts"));
  const val = (snap.val() as Record<string, Broadcast> | null) ?? {};
  for (const [id, b] of Object.entries(val)) {
    if (b?.sourceId === sourceId) {
      await set(ref(rtdb, `broadcasts/${id}`), null);
    }
  }
}

/**
 * يقرأ البثّ ويحوّله إلى إشعارات كإشعارات المستخدم العادية.
 * `scopes` = الغرف/المجموعات التي ينتمي إليها — فلا يرى بثّ غرفة ليس فيها.
 */
export function listenBroadcasts(
  uid: string,
  scopes: string[],
  cb: (list: AppNotification[]) => void,
  role?: string,
) {
  const q = query(ref(rtdb, "broadcasts"), limitToLast(30));
  keepWarm("broadcasts:30", q, 60);
  return onValue(q, async (snap) => {
    const val = (snap.val() as Record<string, Omit<Broadcast, "id">> | null) ?? {};
    let reads: Record<string, boolean> = {};
    try {
      const r = await get(ref(rtdb, `broadcastReads/${uid}`));
      reads = (r.val() as Record<string, boolean> | null) ?? {};
    } catch { /* الأسوأ أن تظهر غير مقروءة — لا ضرر */ }

    const list: AppNotification[] = Object.entries(val)
      // لا نُشعر صاحب البثّ ببثّه، ولا نُظهر بثّ نطاق لا ينتمي إليه
      .filter(([, b]) => !(b.audience === "students" && role === "teacher") && !(b.expiresAt && b.expiresAt < Date.now()))
      .filter(([, b]) => b.fromUid !== uid && (b.scope === "site" || scopes.includes(b.scopeId ?? "")))
      .map(([id, b]) => ({
        id: `bc_${id}`,
        type: b.type || "announcement",
        text: b.text,
        link: b.link ?? "",
        /* حصّة انتهت ليست خبراً جديداً: لا تزيد عدّاد الجرس */
        read: Boolean(reads[id]) || b.type === ENDED_TYPE,
        createdAt: b.createdAt,
        ...(b.roomName ? { lesson: { teacherUid: b.fromUid, teacher: b.fromName, room: b.roomName, subject: b.subject, startsAt: b.startsAt, paid: b.paid, roomId: b.roomId } } : {}),
      })) as AppNotification[];

    list.sort((a, b) => b.createdAt - a.createdAt);
    cb(list);
  });
}

/** معرّف البثّ يبدأ بـ`bc_` — لتمييزه عن الإشعار الشخصي عند التعليم كمقروء */
export function isBroadcastId(id: string): boolean {
  return id.startsWith("bc_");
}

export async function markBroadcastRead(uid: string, notifId: string) {
  if (!isBroadcastId(notifId)) return;
  await set(ref(rtdb, `broadcastReads/${uid}/${notifId.slice(3)}`), true);
}
