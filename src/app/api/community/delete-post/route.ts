import { bearerUid, isDbKey } from "@/lib/firebase/server-auth";
import { dbGet, dbKeys, dbUpdate, isServerDbReady } from "@/lib/firebase/server-db";
import { postWipe } from "@/lib/community-server";
import { dropPostMedia } from "@/lib/storage/media";

export const runtime = "nodejs";

/* حذف منشور مع صوره وملفّه وتعليقاته — لصاحبه أو للأدمن.

   كان المتصفّح يحذف المنشور وحده ويترك صوره وتعليقاته في القاعدة إلى الأبد،
   وكانت القاعدة تسمح لأيّ حساب بمحو أيّ مرفق. الآن لا يمحو المتصفّح مرفقاً،
   والحذف كلّه هنا بعد التأكّد من صاحب الطلب. */
export async function POST(req: Request) {
  if (!isServerDbReady()) return Response.json({ error: "إعداد الخادم ناقص." }, { status: 503 });
  const uid = await bearerUid(req);
  if (!uid) return Response.json({ error: "انتهت جلسة الدخول. سجّل الدخول من جديد." }, { status: 401 });

  let postId: unknown;
  try { postId = ((await req.json()) as { postId?: unknown }).postId; } catch { /* يُرفض أدناه */ }
  if (!isDbKey(postId)) return Response.json({ error: "طلب غير صالح." }, { status: 400 });

  try {
    const authorId = await dbGet<string>(`community/posts/${postId}/authorId`);
    if (!authorId) return Response.json({ ok: true });            // حُذف من قبل
    if (authorId !== uid && (await dbGet<string>(`users/${uid}/role`)) !== "admin") {
      return Response.json({ error: "لا تملك حذف هذا المنشور." }, { status: 403 });
    }
    const wipe = await postWipe([postId]);
    /* إشارة جماعية: إشعارها في صندوق كلّ شخص بمفتاح المنشور، ويذهب معه */
    if (await dbGet<number>(`community/posts/${postId}/groupMentionAt`)) {
      for (const id of await dbKeys("notifications")) wipe[`notifications/${id}/${postId}`] = null;
    }
    await dbUpdate("", wipe);
    await dropPostMedia(Object.keys(wipe));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "تعذّر الحذف. أعد المحاولة." }, { status: 500 });
  }
}
