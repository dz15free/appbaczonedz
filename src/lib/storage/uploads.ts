import "server-only";
import { dbGet, dbSet } from "@/lib/firebase/server-db";
import { addUsage, deleteObject } from "@/lib/video/server";

/* سجلّ ما رُفع من الأجهزة: `roomObjects/$id`، يكتبه الخادم وحده.

     room    ملفّ في الغرفة: يبقى ما دام في قائمتها
     group   ملفّ في مجموعة: يبقى ما دام في قائمتها
     work    ورقة تلميذ في المحاكاة أو التحدّي: يراها هو وصاحب الغرفة
     task    مرفق تمرين التحدّي: يراه كلّ من في الغرفة
   و`work` و`task` يُحذفان بعد 30 يوماً. */
export type UploadKind = "room" | "group" | "work" | "task";
export interface Upload {
  uid: string; key: string; name: string; size: number; status: "uploading" | "done"; createdAt: number;
  /** السجلّات الأولى بلا نوع: كلّها ملفّات غرف */
  kind?: UploadKind; roomId?: string; groupId?: string; expiresAt?: number;
}

export const WORK_TTL = 30 * 24 * 3600 * 1000;
const STALE = 2 * 3600 * 1000;

const listPath = (o: Upload) => (o.kind === "group" ? `groupFiles/${o.groupId}` : `rooms/${o.roomId}/files`);
const listed = (o: Upload) => !o.kind || o.kind === "room" || o.kind === "group";

export async function dropUpload(id: string, o: Upload) {
  await deleteObject(o.key);
  await dbSet(`roomObjects/${id}`, null);
  await addUsage(o.uid, -o.size);
}

async function dropMany(gone: [string, Upload][]) {
  const back = new Map<string, number>();
  let bytes = 0;
  try {
    for (const [id, o] of gone) {
      await deleteObject(o.key);
      await dbSet(`roomObjects/${id}`, null);
      back.set(o.uid, (back.get(o.uid) ?? 0) + o.size); bytes += o.size;
    }
  } finally {
    /* المساحة تعود ولو توقّف الحذف في منتصفه */
    for (const [uid, n] of back) await addUsage(uid, -n);
  }
  return { removed: gone.length, freedBytes: bytes };
}

/** مرّة في اليوم: ما انتهت مدّته، ورفعٌ لم يكتمل، وما حُذف من غرفته أو حُذفت غرفته */
export async function sweepUploads() {
  const all = Object.entries((await dbGet<Record<string, Upload>>("roomObjects")) ?? {});
  const now = Date.now(), lists = new Map<string, Record<string, unknown>>(), gone: [string, Upload][] = [];
  for (const [id, o] of all) {
    if (gone.length >= 200) break;
    if (o.expiresAt && o.expiresAt < now) { gone.push([id, o]); continue; }
    if (now - o.createdAt < STALE) continue;
    if (o.status === "uploading") { gone.push([id, o]); continue; }
    if (!listed(o)) continue;
    const p = listPath(o);
    /* قراءة تفشل ترمي خطأ، فلا يُقرأ التعثّر «القائمة فارغة» */
    if (!lists.has(p)) { if (lists.size >= 300) continue; lists.set(p, (await dbGet<Record<string, unknown>>(p)) ?? {}); }
    if (!lists.get(p)![id]) gone.push([id, o]);
  }
  return { files: all.length, ...(await dropMany(gone)) };
}

/** حذف الحساب: ملفّاته تُحذف معه، ومن القوائم التي ظهرت فيها */
export async function wipeUploads(uid: string) {
  const mine = Object.entries((await dbGet<Record<string, Upload>>("roomObjects")) ?? {}).filter(([, o]) => o.uid === uid);
  for (const [id, o] of mine) if (listed(o)) await dbSet(`${listPath(o)}/${id}`, null);
  return dropMany(mine);
}
