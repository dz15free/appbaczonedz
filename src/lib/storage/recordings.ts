import "server-only";
import { dbGet, dbSet } from "@/lib/firebase/server-db";
import { HttpError, addUsage, dbAdd, deleteObject } from "@/lib/video/server";

/* تسجيلات الحصص: `roomRecordings/$roomId/$recId`، يكتبها الخادم وحده ولا يقرؤها
   العميل مباشرة. المقاطع في التخزين: `room-rec/$roomId/$recId/$i.bzr`. */
export interface RecPart { size: number; ms: number; ok?: boolean }
export interface Recording {
  uid: string; by: string; title: string; at: number; lastAt: number;
  status: "rec" | "draft" | "published"; ms: number; size: number;
  parts?: Record<string, RecPart>;
}

/** سقف التسجيلات كلّها، من مساحة المنصّة: نحو مئة ساعة */
export const REC_CAP = 2 * 1024 ** 3;
export const REC_BYTES = "videoQuota/recBytes";
export const recPath = (roomId: string, recId: string) => `roomRecordings/${roomId}/${recId}`;
export const partKey = (roomId: string, recId: string, i: number) => `room-rec/${roomId}/${recId}/${i}.bzr`;

export async function dropRecording(roomId: string, recId: string, r: Recording) {
  /* السجلّ يبقى إن بقي مقطع واحد: بلا سجلّ لا أحد يعرف أنّ الملفّ يأخذ مساحة */
  for (const i of Object.keys(r.parts ?? {})) {
    if (!(await deleteObject(partKey(roomId, recId, Number(i))))) throw new HttpError(502, "لم يُحذف التسجيل كاملاً. أعد المحاولة بعد قليل.");
  }
  await dbSet(recPath(roomId, recId), null);
  if (r.size) { await addUsage(r.uid, -r.size); await dbAdd(REC_BYTES, -r.size); }
}

type All = Record<string, Record<string, Recording>>;
async function dropWhere(test: (roomId: string, r: Recording) => boolean | Promise<boolean>, max = 40) {
  let removed = 0, freedBytes = 0;
  for (const [roomId, recs] of Object.entries((await dbGet<All>("roomRecordings")) ?? {})) for (const [id, r] of Object.entries(recs)) {
    if (removed >= max) return { removed, freedBytes };
    if (!(await test(roomId, r))) continue;
    await dropRecording(roomId, id, r);
    removed++; freedBytes += r.size || 0;
  }
  return { removed, freedBytes };
}

/** مرّة في اليوم: تسجيل بلا صوت، وتسجيلات غرفة حُذفت */
export async function sweepRecordings() {
  const rooms = new Map<string, boolean>(), old = Date.now() - 86_400_000;
  return dropWhere(async (roomId, r) => {
    if ((r.lastAt || r.at) > old) return false;
    if (!r.size) return true;
    /* قراءة تفشل ترمي خطأ، فلا يُقرأ التعثّر «الغرفة محذوفة» */
    if (!rooms.has(roomId)) rooms.set(roomId, Boolean(await dbGet<string>(`rooms/${roomId}/ownerId`)));
    return !rooms.get(roomId);
  });
}

/** حذف الحساب: تسجيلاته تُحذف معه */
export const wipeRecordings = (uid: string) => dropWhere((_, r) => r.uid === uid, Infinity);
