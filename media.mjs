/* صور الحسابات من R2 مباشرة، قبل Next.js: جزء من ألف من وقت المعالج الذي
   تأخذه صفحة. الرابط يحمل بصمة الصورة فلا يُخمَّن ولا يتغيّر محتواه. */
const AVATAR = /^\/media\/a\/([A-Za-z0-9_-]{1,128})\/([a-z0-9]{6,12}-[0-9a-f]{32})$/;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/* فيديوهات الشرح: guide/<اسم>.mp4 وصورتها. تُقرأ مقطّعة (Range): Safari لا يشغّل فيديو بدونها. */
const GUIDE = /^\/media\/v\/([a-z0-9-]{1,40}\.(mp4|jpg))$/;

const plain = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

async function guide(request, env, name, ext) {
  if (request.method !== "GET" && request.method !== "HEAD") return plain(405);
  const r = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  const from = r?.[1] ? +r[1] : null, to = r?.[2] ? +r[2] : null;
  const range = from !== null ? (to !== null && to >= from ? { offset: from, length: to - from + 1 } : to === null ? { offset: from } : null) : to ? { suffix: to } : null;
  let o;
  try {
    if (range) {
      const h = await env.MEDIA_BUCKET.head(`guide/${name}`);
      if (h && from !== null && from >= h.size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${h.size}`, "Cache-Control": "no-store" } });
    }
    o = await env.MEDIA_BUCKET.get(`guide/${name}`, range ? { range } : undefined);
  } catch { return plain(503); }
  if (!o) return plain(404);
  const start = !range ? 0 : range.suffix ? Math.max(0, o.size - range.suffix) : range.offset;
  const length = !range ? o.size : Math.min(range.suffix ?? range.length ?? Infinity, o.size - start);
  const headers = {
    "Content-Type": ext === "mp4" ? "video/mp4" : "image/jpeg", "Content-Length": String(length), "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${start + length - 1}/${o.size}`;
  return new Response(request.method === "HEAD" ? null : o.body, { status: range ? 206 : 200, headers });
}

/** جواب، أو null إن لم يكن الطلب لنا */
export async function media(request, env) {
  const { pathname } = new URL(request.url);
  const v = GUIDE.exec(pathname);
  if (v) return env.MEDIA_BUCKET ? guide(request, env, v[1], v[2]) : plain(404);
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
