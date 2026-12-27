import "server-only";
import { isCustomTokenReady, signServiceJwt } from "@/lib/firebase/custom-token";

/* ════════════════════════════════════════════════════════════
   إشعارات تطبيق Android عبر FCM (HTTP v1)

   بحساب الخدمة نفسه الذي يوقّع رموز الدخول الموحّد
   (FIREBASE_SA_CLIENT_EMAIL / FIREBASE_SA_PRIVATE_KEY): لا أسرار جديدة.
   رموز الأجهزة يكتبها التطبيق في users/<uid>/fcm/<مفتاح> = { t, at, v }.
   `v: 2` (من 1.1.13): التطبيق يبني إشعار الحصّة بنفسه بزرّ «دخول»،
   ويسحبه حين تنتهي. ومن هو أقدم يبقى على الإشعار الجاهز كما كان.
   ════════════════════════════════════════════════════════════ */

const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function isFcmReady(): boolean {
  return isCustomTokenReady() && Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
}

let access: { token: string; exp: number } | null = null;

/** رمز وصول OAuth صالح ساعة؛ يُعاد استعماله في النسخة الحيّة حتى قبيل انتهائه. */
async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (access && access.exp - 120 > now) return access.token;
  const email = String(process.env.FIREBASE_SA_CLIENT_EMAIL || "");
  const assertion = await signServiceJwt({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`oauth ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  access = { token: data.access_token, exp: now + (data.expires_in || 3600) };
  return access.token;
}

export type AppPush = {
  title: string; body: string; link: string;
  /** مسار صورة في الموقع: يعرضها أندرويد كبيرة تحت النصّ، بلا نسخة جديدة من التطبيق */
  image?: string;
  /** الإشعار الجديد بالوسم نفسه يحلّ محلّ القديم بدل أن يتكدّسا */
  tag?: string;
  /** بالثواني: من كان هاتفه مغلقاً لا يصله «مباشر الآن» بعد انتهاء الحصّة */
  ttl?: number;
  /** للمتصفّح: أزرار «دخول» أو «شوف الموعد» (public/sw.js) */
  kind?: "live" | "plan";
  /** بعد هذا الوقت يختفي الإشعار من الهاتف وحده */
  until?: number;
};
const SITE = "https://baczone.app";
const BUTTON = { live: "دخول الآن", plan: "شوف الموعد" };

/** رسالة لتطبيق يبني إشعاره (PushService.kt). FCM لا يقبل في `data` إلّا نصوصاً. */
export function lessonMessage(token: string, msg: AppPush) {
  return {
    token,
    data: {
      act: "show", title: msg.title, body: msg.body, link: SITE + msg.link,
      ...(msg.image ? { image: SITE + msg.image } : {}), ...(msg.tag ? { tag: msg.tag } : {}),
      ...(msg.kind ? { button: BUTTON[msg.kind] } : {}), ...(msg.until ? { until: String(msg.until) } : {}),
    },
    android: { priority: "high", ...(msg.ttl ? { ttl: `${msg.ttl}s` } : {}) },
  };
}

/** سحب إشعار من الهاتف. أولويّة عاديّة: لا يوقظ هاتفاً نائماً ليُخفي شيئاً لا يُرى */
export function withdrawMessage(token: string, tag: string) {
  return { token, data: { act: "cancel", tag }, android: { priority: "normal", ttl: "7200s" } };
}

async function send(message: unknown): Promise<void> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  // 404 UNREGISTERED = التطبيق أُزيل أو خرج صاحبه: متوقّع، لا يُسجَّل.
  if (!res.ok && res.status !== 404) console.error("[BacZone fcm]", res.status, (await res.text()).slice(0, 200));
}
export const sendLesson = (token: string, msg: AppPush) => send(lessonMessage(token, msg));
export const withdrawPush = (token: string, tag: string) => send(withdrawMessage(token, tag));

/** يرسل إلى كل أجهزة المستلم. يُرجع عدد ما وصل (الرموز المنتهية تُتجاهل). */
export async function sendAppPush(tokens: string[], msg: AppPush): Promise<number> {
  if (!tokens.length || !isFcmReady()) return 0;
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const bearer = await accessToken();
  const url = `https://fcm.googleapis.com/v1/projects/${project}/messages:send`;
  const results = await Promise.allSettled(
    tokens.slice(0, 10).map(async (token) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: msg.title, body: msg.body, ...(msg.image ? { image: SITE + msg.image } : {}) },
            // الرابط الكامل: التطبيق يفتحه في صفحته (DeepLinks في baczone-app).
            data: { link: SITE + msg.link },
            android: {
              priority: "high",
              ...(msg.ttl ? { ttl: `${msg.ttl}s` } : {}),
              notification: {
                channel_id: "general", color: "#3044E0", visibility: "PUBLIC",
                ...(msg.tag ? { tag: msg.tag } : {}),
                ...(msg.kind === "live" ? { notification_priority: "PRIORITY_MAX" } : {}),
              },
            },
          },
        }),
      });
      if (!res.ok) throw new Error(`fcm ${res.status} ${(await res.text()).slice(0, 200)}`);
    }),
  );
  for (const r of results) {
    // 404 UNREGISTERED = التطبيق أُزيل أو خرج صاحبه: متوقّع، لا يُسجَّل.
    if (r.status === "rejected" && !String(r.reason).includes("fcm 404")) console.error("[BacZone fcm]", String(r.reason));
  }
  return results.filter((r) => r.status === "fulfilled").length;
}
