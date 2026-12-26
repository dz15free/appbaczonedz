/* صور الحسابات من R2 مباشرة، قبل Next.js: جزء من ألف من وقت المعالج الذي
   تأخذه صفحة. الرابط يحمل بصمة الصورة فلا يُخمَّن ولا يتغيّر محتواه. */
const AVATAR = /^\/media\/a\/([A-Za-z0-9_-]{1,128})\/([a-z0-9]{6,12}-[0-9a-f]{32})$/;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

const plain = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** جواب، أو null إن لم يكن الطلب لنا */
export async function media(request, env) {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith("/media/a/")) return null;
  const m = AVATAR.exec(pathname);
  if (!m || !env.MEDIA_BUCKET) return plain(404);
  if (request.method !== "GET" && request.method !== "HEAD") return plain(405);
  const etag = `"${m[2]}"`;
  const headers = {
    ETag: etag, "Cache-Control": "public, max-age=2592000, immutable",
    "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  let o;
  try { o = await env.MEDIA_BUCKET.get(`avatars/${m[1]}/${m[2]}`); } catch { return plain(503); }
  if (!o) return plain(404);
  const type = o.httpMetadata?.contentType;
  return new Response(request.method === "HEAD" ? null : o.body, {
    headers: { ...headers, "Content-Type": TYPES.includes(type) ? type : "application/octet-stream", "Content-Length": String(o.size) },
  });
}
