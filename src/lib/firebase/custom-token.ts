import "server-only";

/* ════════════════════════════════════════════════════════════
   رمز دخول مخصّص (Firebase custom token) — للدخول الموحّد مع التطبيق

   يُوقَّع بمفتاح «حساب خدمة» Firebase بخوارزمية RS256 عبر WebCrypto
   (تعمل في Cloudflare Workers بلا حزمة Admin SDK الثقيلة).

   الأسرار (wrangler secret put، لا تُكتب في الكود):
     FIREBASE_SA_CLIENT_EMAIL   بريد حساب الخدمة
     FIREBASE_SA_PRIVATE_KEY    المفتاح الخاصّ بصيغة PEM (كما في ملفّ JSON)
   ════════════════════════════════════════════════════════════ */

const AUD = "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";

export function isCustomTokenReady(): boolean {
  return Boolean(process.env.FIREBASE_SA_CLIENT_EMAIL && process.env.FIREBASE_SA_PRIVATE_KEY);
}

function b64url(input: ArrayBuffer | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let keyPromise: Promise<CryptoKey> | null = null;

function signingKey(): Promise<CryptoKey> {
  if (keyPromise) return keyPromise;
  const pem = String(process.env.FIREBASE_SA_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  keyPromise = crypto.subtle.importKey(
    "pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  keyPromise.catch(() => { keyPromise = null; });
  return keyPromise;
}

/** يوقّع JWT بمفتاح حساب الخدمة (RS256). يستعمله أيضاً إرسال FCM (fcm.ts). */
export async function signServiceJwt(payload: Record<string, unknown>): Promise<string> {
  const data = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify(payload))}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await signingKey(), new TextEncoder().encode(data));
  return `${data}.${b64url(sig)}`;
}

/** رمز صالح ساعة واحدة (أقصى ما يسمح به Firebase) لهذا المستخدم وحده */
export async function createCustomToken(uid: string): Promise<string> {
  const email = String(process.env.FIREBASE_SA_CLIENT_EMAIL || "");
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({ iss: email, sub: email, aud: AUD, iat: now, exp: now + 3600, uid }));
  const data = `${header}.${payload}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await signingKey(), new TextEncoder().encode(data));
  return `${data}.${b64url(sig)}`;
}
