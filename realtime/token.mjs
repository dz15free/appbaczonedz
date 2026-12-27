/* رمز الدخول من Firebase: توقيع Google، والمشروع، والمدّة */
const KEYS = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let keys = new Map(), until = 0;

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

async function keyOf(kid) {
  if (!keys.has(kid) && Date.now() > until - 3_000_000 || Date.now() > until) {
    const res = await fetch(KEYS, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`keys ${res.status}`);
    const next = new Map();
    for (const k of (await res.json()).keys) next.set(k.kid, await crypto.subtle.importKey("jwk", k, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
    keys = next;
    until = Date.now() + 3_600_000;
  }
  return keys.get(kid);
}

/** {uid, token, exp}، أو null لرمز لا يصحّ. تعذّر الوصول إلى مفاتيح Google يُرمى */
export async function verify(token, project, local = false) {
  let head, body, parts;
  try {
    parts = String(token).split(".");
    if (parts.length !== 3) return null;
    [head, body] = [json(parts[0]), json(parts[1])];
  } catch { return null; }
  const uid = body.sub ?? body.user_id;
  if (typeof uid !== "string" || !uid || uid.length > 128) return null;
  /* المحاكي المحليّ وحده يقبل رمزاً بلا توقيع؛ `local` من عنوان القاعدة نفسه */
  if (local && head.alg === "none") return { uid, token, exp: body.iat ? body.exp : Infinity };   // رموز المكتبة الوهميّة iat = 0
  const now = Date.now() / 1000;
  if (head.alg !== "RS256" || body.aud !== project || body.iss !== `https://securetoken.google.com/${project}`) return null;
  if (!(body.exp > now) || !(body.iat < now + 300)) return null;
  const key = await keyOf(head.kid);
  if (!key) return null;
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  return ok ? { uid, token, exp: body.exp } : null;
}
