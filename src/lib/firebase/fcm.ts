import "server-only";
import { isCustomTokenReady, signServiceJwt } from "@/lib/firebase/custom-token";

/* ════════════════════════════════════════════════════════════
   إشعارات تطبيق Android عبر FCM (HTTP v1)

   بحساب الخدمة نفسه الذي يوقّع رموز الدخول الموحّد
   (FIREBASE_SA_CLIENT_EMAIL / FIREBASE_SA_PRIVATE_KEY): لا أسرار جديدة.
   رموز الأجهزة يكتبها التطبيق في users/<uid>/fcm/<مفتاح> = { t, at }.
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

export type AppPush = { title: string; body: string; link: string };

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
            notification: { title: msg.title, body: msg.body },
            // الرابط الكامل: التطبيق يفتحه في صفحته (DeepLinks في baczone-app).
            data: { link: `https://baczone.app${msg.link}` },
            android: { priority: "high", notification: { channel_id: "general" } },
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
