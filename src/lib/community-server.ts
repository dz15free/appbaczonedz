import "server-only";
import { dbGet } from "@/lib/firebase/server-db";
import { isDbKey } from "@/lib/firebase/server-auth";

interface StoredPost {
  authorId?: string;
  attachmentId?: string;
  media?: { thumbId?: string; fullId?: string }[] | Record<string, { thumbId?: string; fullId?: string }>;
}

const attachmentsOf = (p: StoredPost | null | undefined): string[] =>
  [p?.attachmentId, ...Object.values(p?.media ?? {}).flatMap((m) => [m?.thumbId, m?.fullId])].filter(isDbKey);

/**
 * كلّ ما يُمحى مع منشورات: هي وتعليقاتها وصورها وملفّاتها.
 *
 * المرفق نصّ بلا اسم صاحب، ومعرّفه يكتبه المتصفّح داخل المنشور: فلو محونا
 * ما يذكره المنشور بلا سؤال، لكفى أن يذكر أحدهم صورة غيره ثمّ يحذف منشوره.
 * لذلك لا نمحو مرفقاً يذكره منشور آخر باقٍ.
 */
export async function postWipe(ids: string[]): Promise<Record<string, null>> {
  const wipe: Record<string, null> = {};
  const gone = new Set(ids.filter(isDbKey));
  if (!gone.size) return wipe;
  const all = (await dbGet<Record<string, StoredPost>>("community/posts")) ?? {};
  const kept = new Set<string>();
  for (const [id, p] of Object.entries(all)) if (!gone.has(id)) attachmentsOf(p).forEach((a) => kept.add(a));
  for (const id of gone) {
    wipe[`community/posts/${id}`] = null;
    wipe[`community/comments/${id}`] = null;
    for (const a of attachmentsOf(all[id])) if (!kept.has(a)) wipe[`community/postAttachments/${a}`] = null;
  }
  return wipe;
}
