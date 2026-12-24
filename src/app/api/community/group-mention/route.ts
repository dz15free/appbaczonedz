import { after } from "next/server";
import { bearerUid, isDbKey } from "@/lib/firebase/server-auth";
import { dbGet, dbUpdate, dbQuery, isServerDbReady } from "@/lib/firebase/server-db";
import { isFcmReady, sendAppPush } from "@/lib/firebase/fcm";
import { sendWebPush, type PushSubscription } from "@/lib/webpush-native";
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
/** حدّ إشعارات الأجهزة في نداء واحد: لكلّ طلب في Workers سقف طلبات فرعية */
const MAX_PUSH = 700;
const BATCH = 25;

interface StoredPost { authorId?: string; authorName?: string; text?: string; visibility?: string; createdAt?: number; groupMentionAt?: number }
interface StoredUser { role?: string; pushSub?: PushSubscription; fcm?: Record<string, { t?: unknown }> }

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
      ? await dbQuery<StoredUser>("users", "role", "teacher")
      : (await dbGet<Record<string, StoredUser>>("users")) ?? {};
    const targets = Object.entries(users).filter(([id, u]) => id !== uid && isDbKey(id) && inAudience(u?.role, audience));

    const body = withoutGroupMentions(text).slice(0, 140);
    const link = `/community/${postId}`;
    const updates: Record<string, unknown> = { [`community/posts/${postId}/groupMentionAt`]: now };
    for (const [id] of targets) {
      updates[`notifications/${id}/${postId}`] = {
        type: "mention", text: `إدارة BacZone: ${body}`, link, read: false, createdAt: now,
      };
    }
    await dbUpdate("", updates);

    after(() => pushAll(targets.map(([, u]) => u), { title: "إدارة BacZone", body, link }));
    return Response.json({ ok: true, count: targets.length });
  } catch (error) {
    console.error("[BacZone group mention]", String(error).slice(0, 200));
    return Response.json({ error: "تعذّر إرسال الإشعارات." }, { status: 500 });
  }
}

async function pushAll(users: StoredUser[], payload: { title: string; body: string; link: string }) {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const email = process.env.VAPID_EMAIL || "mailto:admin@baczonedz.com";
  const jobs: (() => Promise<unknown>)[] = [];
  for (const u of users) {
    /* التطبيق أوّلاً: من عنده التطبيق لا يصله إشعاران */
    const tokens = isFcmReady()
      ? Object.values(u?.fcm ?? {}).map((v) => (typeof v?.t === "string" ? v.t : "")).filter((t) => t.length > 20 && t.length < 4096)
      : [];
    const sub = u?.pushSub;
    if (tokens.length) for (const t of tokens.slice(0, 3)) jobs.push(() => sendAppPush([t], payload));
    else if (pub && priv && sub?.endpoint) jobs.push(() => sendWebPush(sub, payload, pub, priv, email));
  }
  const now = jobs.slice(0, MAX_PUSH);
  for (let i = 0; i < now.length; i += BATCH) await Promise.allSettled(now.slice(i, i + BATCH).map((j) => j()));
}
