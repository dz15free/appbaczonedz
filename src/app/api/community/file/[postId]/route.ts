import { dbGet, isServerDbReady } from "@/lib/firebase/server-db";
import { postAttachment } from "@/lib/storage/media";

/* ملفّ منشور المجتمع بصيغته الأصلية (PDF…) — لصفحة /f/<id>.
   المرفق محفوظ data URL في community/postAttachments، وقراءته تشترط
   حساباً، وعارض Google (الذي يعرض الـPDF داخل متصفّح التطبيق) لا حساب له.
   فيمرّ عبر الخادم، وللمنشورات العامّة وحدها: منشور الأصدقاء أو الخاصّ لا
   يُخدَم هنا مهما كان الرابط. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StoredPost = {
  attachmentId?: string;
  attachmentKind?: string;
  fileName?: string;
  visibility?: string;
};

const notFound = () => new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_req: Request, ctx: { params: Promise<{ postId: string }> }) {
  const { postId } = await ctx.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(postId) || !isServerDbReady()) return notFound();

  const post = await dbGet<StoredPost>(`community/posts/${postId}`).catch(() => null);
  if (!post || post.attachmentKind !== "file" || !post.attachmentId) return notFound();
  if ((post.visibility ?? "public") !== "public") return notFound();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(post.attachmentId)) return notFound();

  const dataUrl = await postAttachment(post.attachmentId).catch(() => null);
  const m = typeof dataUrl === "string" ? /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl) : null;
  if (!m) return notFound();

  /* PDF وحده يُعرض. غيره (وقد يكون HTML يرفعه أيّ أحد) يُنزَّل بنوع عامّ
     ولا يُفسَّر في نطاقنا أبداً. */
  const isPdf = m[1].toLowerCase() === "application/pdf";
  const type = isPdf ? "application/pdf" : "application/octet-stream";
  const bytes = m[2] ? Buffer.from(m[3], "base64") : Buffer.from(decodeURIComponent(m[3]), "utf8");
  const name = (post.fileName || "file").replace(/[\r\n"]/g, " ").slice(0, 150);

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(bytes.length),
      // inline: يُعرض في العارض بدل التنزيل. الاسم العربيّ بترميز RFC 5987.
      "Content-Disposition": `${isPdf ? "inline" : "attachment"}; filename="${isPdf ? "file.pdf" : "file"}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      // sandbox يمنع عارض PDF في Chrome، فلغير الـPDF وحده.
      ...(isPdf ? {} : { "Content-Security-Policy": "sandbox; default-src 'none'" }),
      "Cache-Control": "public, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
