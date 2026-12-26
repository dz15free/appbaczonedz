import { NextRequest, after } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";
import { stripFileLink } from "@/features/community/post-file-link";
import { dbGet, dbPush, dbUpdate, isServerDbReady } from "@/lib/firebase/server-db";
import { postAttachment } from "@/lib/storage/media";
import { sendWebPush, type PushSubscription } from "@/lib/webpush-native";
import { isFcmReady, sendAppPush } from "@/lib/firebase/fcm";
import {
  DAILY_LIMIT,
  KHABBASHA_NAME,
  KHABBASHA_ROLE,
  KHABBASHA_UID,
  cleanReply,
  communitySystemPrompt,
  isSkip,
  looksLikeQuestion,
  postPrompt,
} from "@/features/ai/community-reply";

import { scriptureSource } from "@/features/ai/scripture-source";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   الخبّاشة تردّ على أسئلة المجتمع

   ينادي هذا المسارَ صاحبُ المنشور نفسه بعد نشره (الموقع والتطبيق).
   يُجيب فوراً ويُكمل العمل بعد الإجابة (`after`)، فلا ينتظر التلميذ
   النموذج ولا يُقطع الردّ إن أغلق الصفحة.

   الحراسة:
   - التلميذ صاحب المنشور فقط، ومنشور عمره أقلّ من ربع ساعة.
   - منشورات الأساتذة والإدارة لا تُجاب: للتلاميذ فقط.
   - المنشورات الخاصّة لا تُقرأ.
   - ردّ واحد لكلّ منشور: الحقل `khabbashaAt` يُكتب قبل استدعاء النموذج.
   - DAILY_LIMIT ردوداً لكلّ تلميذ في 24 ساعة.
   - الكتابة بسرّ قاعدة البيانات (server-db) لأنّ التعليق باسم الخبّاشة
     لا باسم التلميذ، والقواعد تشترط أن يكتب كلٌّ باسمه.
   ════════════════════════════════════════════════════════════ */

const KEY = process.env.GEMINI_API_KEY;
const MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];
const MAX_AGE_MS = 15 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");

interface StoredPost {
  authorId?: string;
  text?: string;
  subject?: string;
  visibility?: string;
  createdAt?: number;
  khabbashaAt?: number;
  media?: { kind?: string; fullId?: string }[];
  attachmentId?: string;
  attachmentKind?: string;
}

export async function POST(req: NextRequest) {
  if (!KEY || !isServerDbReady()) return Response.json({ ok: false, reason: "off" }, { status: 503 });

  let body: { idToken?: string; postId?: string };
  try { body = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }

  const idToken = typeof body.idToken === "string" ? body.idToken : "";
  const postId = typeof body.postId === "string" ? body.postId : "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(postId)) return Response.json({ ok: false }, { status: 400 });

  const uid = await verifyFirebaseIdToken(idToken);
  if (!uid) return Response.json({ ok: false }, { status: 401 });

  // مفتاح الإدارة (لوحة الإدارة ← تطبيق الهاتف): false صريحة توقفها فوراً.
  const enabled = await dbGet<boolean>("settings/app/features/khabbashaReplies").catch(() => null);
  if (enabled === false) return Response.json({ ok: true, queued: false, reason: "off" });

  const post = await dbGet<StoredPost>(`community/posts/${postId}`).catch(() => null);
  if (!post || post.authorId !== uid) return Response.json({ ok: false }, { status: 403 });

  /* التلاميذ وحدهم: سؤال الأستاذ لتلاميذه تمرين مقصود، والجواب الآليّ تحته
     يفسده. والإدارة كذلك. الدور من القاعدة لا من المنشور. وإن تعذّرت
     قراءته لا نردّ. */
  const role = await dbGet<string>(`users/${uid}/role`).catch(() => "unknown");
  if (role && role !== "student") return Response.json({ ok: true, queued: false, reason: "staff" });

  const now = Date.now();
  const text = stripFileLink(post.text ?? "").trim();
  if (
    post.khabbashaAt ||
    post.visibility === "private" ||
    now - (post.createdAt ?? 0) > MAX_AGE_MS ||
    !looksLikeQuestion(text)
  ) {
    return Response.json({ ok: true, queued: false });
  }

  if ((await repliesToday(uid, now)) >= DAILY_LIMIT) {
    return Response.json({ ok: true, queued: false, reason: "limit" });
  }

  // يُحجز المنشور قبل النموذج: نداء ثانٍ لن يجد إلّا khabbashaAt.
  await dbUpdate(`community/posts/${postId}`, { khabbashaAt: now });

  after(async () => {
    try {
      await answer(postId, uid, idToken, post, text);
    } catch (error) {
      console.error("[Khabbasha community]", postId, String(error).slice(0, 200));
    }
  });
  return Response.json({ ok: true, queued: true });
}

/** ردود الخبّاشة على منشورات هذا التلميذ في آخر 24 ساعة */
async function repliesToday(uid: string, now: number): Promise<number> {
  try {
    const q = `orderBy=${encodeURIComponent('"authorId"')}&equalTo=${encodeURIComponent(JSON.stringify(uid))}`;
    const secret = process.env.FIREBASE_DB_SECRET || "";
    const res = await fetch(`${DB}/community/posts.json?${q}&auth=${encodeURIComponent(secret)}`, { cache: "no-store" });
    if (!res.ok) return DAILY_LIMIT; // لا نعرف ⇐ لا نردّ
    const posts = ((await res.json()) ?? {}) as Record<string, StoredPost>;
    return Object.values(posts).filter((p) => p?.khabbashaAt && now - p.khabbashaAt < DAY_MS).length;
  } catch {
    return DAILY_LIMIT;
  }
}

async function answer(postId: string, uid: string, idToken: string, post: StoredPost, text: string) {
  const parts: Record<string, unknown>[] = [{ text: postPrompt({ text, subject: post.subject }) }];
  const image = await firstImage(post);
  if (image) parts.push({ inline_data: image });

  const reply = await callGemini(parts, communitySystemPrompt(`${post.subject ?? ""} ${text}`));
  if (!reply || isSkip(reply)) return;

  const createdAt = Date.now();
  const commentId = await dbPush(`community/comments/${postId}`, {
    authorId: KHABBASHA_UID,
    authorName: KHABBASHA_NAME,
    authorRole: KHABBASHA_ROLE,
    text: cleanReply(reply, undefined, await scriptureSource()),
    createdAt,
  });
  await dbUpdate(`community/posts/${postId}`, { commentCount: { ".sv": { increment: 1 } } });

  const link = commentId ? `/community/${postId}#c-${commentId}` : `/community/${postId}`;
  await dbPush(`notifications/${uid}`, {
    type: "post_comment",
    text: "الخبّاشة ردّت على سؤالك",
    link,
    read: false,
    createdAt,
  }).catch(() => "");
  await notify(uid, idToken, link);
}

/** أوّل صورة في المنشور (سؤال مصوَّر) — نسختها الكاملة، بحدّ للحجم */
async function firstImage(post: StoredPost): Promise<{ mime_type: string; data: string } | null> {
  const id = post.media?.find((m) => m?.kind === "image" && m.fullId)?.fullId
    ?? (post.attachmentKind === "image" ? post.attachmentId : undefined);
  if (!id) return null;
  const dataUrl = await postAttachment(id).catch(() => null);
  const m = typeof dataUrl === "string" ? dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s) : null;
  if (!m || m[2].length > 6_000_000) return null;
  return { mime_type: m[1], data: m[2] };
}

async function callGemini(parts: Record<string, unknown>[], system: string): Promise<string> {
  for (const model of MODELS) {
    const thinking = model.startsWith("gemini-2.5")
      // تفكير قبل الإجابة: الردّ علنيّ، والدقّة أهمّ من السرعة هنا.
      ? { thinkingConfig: { thinkingBudget: model.includes("lite") ? 512 : 2048 } }
      : {};
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": KEY! },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 4096, ...thinking },
        }),
      });
      const data = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
      };
      if (response.ok) {
        const out = data.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text ?? "")
          .join("") ?? "";
        return out.trim();
      }
      if (response.status !== 429 && response.status !== 503) return "";
    } catch {
      /* نجرّب النموذج التالي */
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return "";
}

/** إشعار هاتف/متصفّح لصاحب المنشور — برمزه هو، كما في /api/push */
async function notify(uid: string, idToken: string, link: string) {
  const payload = { title: "الخبّاشة ردّت على سؤالك 🤖", body: "افتح منشورك لترى الجواب.", link };
  const read = async <T,>(path: string) => {
    const res = await fetch(`${DB}/users/${encodeURIComponent(uid)}/${path}.json?auth=${encodeURIComponent(idToken)}`);
    return res.ok ? ((await res.json()) as T | null) : null;
  };
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
  const vapidEmail = process.env.VAPID_EMAIL || "mailto:admin@baczonedz.com";
  await Promise.allSettled([
    (async () => {
      if (!vapidPublic || !vapidPrivate) return;
      const sub = await read<PushSubscription>("pushSub");
      if (sub?.endpoint) await sendWebPush(sub, payload, vapidPublic, vapidPrivate, vapidEmail);
    })(),
    (async () => {
      if (!isFcmReady()) return;
      const fcm = await read<Record<string, { t?: unknown }>>("fcm");
      const tokens = Object.values(fcm ?? {})
        .map((v) => (typeof v?.t === "string" ? v.t : ""))
        .filter((t) => t.length > 20 && t.length < 4096);
      if (tokens.length) await sendAppPush(tokens, payload);
    })(),
  ]);
}
