import { after } from "next/server";
import { bearerUid, isDbKey } from "@/lib/firebase/server-auth";
import { dbGet, dbUpdate, dbQuery, isServerDbReady } from "@/lib/firebase/server-db";
import { pushAll, type PushUser } from "@/lib/push-all";
import { stripFileLink } from "@/features/community/post-file-link";
import { audienceOf, inAudience, withoutGroupMentions } from "@/features/community/group-mention";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   إشعار فئة كاملة بمنشور: @الأساتذة أو @التلاميذ أو @الجميع

   تُنادى بعد نشر الإدارة منشوراً فيه إشارة جماعية. الخادم يقرأ المنشور
   بنفسه: لا الفئة ولا النصّ يأتيان من المتصفّح.

   الإشعارات تُكتب كلّها في تحديث واحد (كلّها أو لا شيء)، في صندوق كلّ
   شخص: فتظهر في الموقع وفي تطبيق الهاتف بنسخته الحاليّة. ومفتاحها معرّف
   المنشور، فإعادة النداء لا تكرّرها وحذف المنشور يحذفها.
   ثمّ يُرسل إشعار الهاتف/المتصفّح لمن سجّل جهازه.
   ════════════════════════════════════════════════════════════ */

const MAX_AGE_MS = 15 * 60 * 1000;

interface StoredPost { authorId?: string; authorName?: string; text?: string; visibility?: string; createdAt?: number; groupMentionAt?: number }

export async function POST(req: Request) {
  if (!isServerDbReady()) return Response.json({ error: "إعداد الخادم ناقص." }, { status: 503 });
  const uid = await bearerUid(req);
  if (!uid) return Response.json({ error: "انتهت جلسة الدخول. سجّل الدخول من جديد." }, { status: 401 });

  let postId: unknown;
  try { postId = ((await req.json()) as { postId?: unknown }).postId; } catch { /* يُرفض أدناه */ }
  if (!isDbKey(postId)) return Response.json({ error: "طلب غير صالح." }, { status: 400 });

  try {
    if ((await dbGet<string>(`users/${uid}/role`)) !== "admin") {
      return Response.json({ error: "الإشارة الجماعية للإدارة وحدها." }, { status: 403 });
    }
    const post = await dbGet<StoredPost>(`community/posts/${postId}`);
    if (!post || post.authorId !== uid) return Response.json({ error: "المنشور غير موجود." }, { status: 404 });
    const text = stripFileLink(post.text ?? "");
    const audience = audienceOf(text);
    const now = Date.now();
    if (!audience || post.visibility !== "public" || post.groupMentionAt || now - (post.createdAt ?? 0) > MAX_AGE_MS) {
      return Response.json({ ok: true, count: 0 });
    }

    const users = audience === "teachers"
      ? await dbQuery<PushUser>("users", "role", "teacher")
      : (await dbGet<Record<string, PushUser>>("users")) ?? {};
    const targets = Object.entries(users).filter(([id, u]) => id !== uid && isDbKey(id) && inAudience(u?.role, audience));

    /* الرابط الطويل في نصّ الإشعار يأكل سطره، والضغط يفتح المنشور على كلّ حال */
    const said = withoutGroupMentions(text);
    const body = (said.replace(/https?:\/\/\S+/g, "").replace(/رابط الدخول\s*:?\s*$/, "").replace(/\s+/g, " ").trim() || said).slice(0, 140);
    const link = `/community/${postId}`;
    const updates: Record<string, unknown> = { [`community/posts/${postId}/groupMentionAt`]: now };
    for (const [id] of targets) {
      updates[`notifications/${id}/${postId}`] = {
        type: "mention", text: `إدارة BacZone: ${body}`, link, read: false, createdAt: now,
      };
    }
    await dbUpdate("", updates);

    after(() => pushAll(targets.map(([, u]) => u), { title: "إدارة BacZone", body, link, tag: `post-${postId}`, image: "/notif/news.jpg" }));
    return Response.json({ ok: true, count: targets.length });
  } catch (error) {
    console.error("[BacZone group mention]", String(error).slice(0, 200));
    return Response.json({ error: "تعذّر إرسال الإشعارات." }, { status: 500 });
  }
}
