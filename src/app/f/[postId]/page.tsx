import Link from "next/link";
import type { Metadata } from "next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFilePdf, faFile, faArrowRight, faDownload } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { dbGet, isServerDbReady } from "@/lib/firebase/server-db";
import { PdfPages } from "@/features/files/pdf-pages";

/* ملفّ منشور في المجتمع — الرابط الذي يُضاف إلى نصّ المنشور
   (post-file-link.ts) فيفتحه تطبيق الهاتف داخل متصفّحه.
   متصفّح أندرويد المضمَّن لا يعرض PDF بنفسه، وعارض Google يرفض الملفّ
   (يقرأ الملفّات الثابتة فقط)، فنرسم الصفحات بـ pdf.js (PdfPages). */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ملفّ منشور · BacZone",
  robots: { index: false, follow: false },
};

type StoredPost = {
  authorName?: string;
  attachmentId?: string;
  attachmentKind?: string;
  fileName?: string;
  visibility?: string;
};

export default async function PostFilePage({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  const valid = /^[A-Za-z0-9_-]{1,64}$/.test(postId);
  const post = valid && isServerDbReady()
    ? await dbGet<StoredPost>(`community/posts/${postId}`).catch(() => null)
    : null;
  const ok = !!post && post.attachmentKind === "file" && !!post.attachmentId && (post.visibility ?? "public") === "public";
  const name = post?.fileName?.trim() || "ملفّ";
  const isPdf = /\.pdf$/i.test(name);
  const fileUrl = `/api/community/file/${postId}`;
  const postHref = valid ? `/community/${postId}` : "/community";

  return <>
    <PublicHeader />
    <main className="min-h-screen bg-[var(--bz-bg)]">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-3 pb-6 pt-3 sm:px-6 sm:pt-6">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <FontAwesomeIcon icon={isPdf ? faFilePdf : faFile} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-extrabold" dir="auto">{ok ? name : "الملفّ غير متاح"}</h1>
            {ok && post?.authorName && <p className="truncate text-xs text-text-muted">من منشور {post.authorName}</p>}
          </div>
          {ok && (
            <a href={fileUrl} download={name} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-bold hover:border-primary">
              <FontAwesomeIcon icon={faDownload} className="h-3 w-3" /> تحميل
            </a>
          )}
        </div>

        {ok && isPdf ? (
          <PdfPages src={fileUrl} fallbackHref={fileUrl} />
        ) : (
          <div className="rounded-2xl border border-border bg-surface px-4 py-10 text-center text-sm text-text-muted">
            {ok
              ? "هذا الملفّ لا يُعرض هنا — حمّله بالزرّ أعلاه."
              : "ربّما حُذف المنشور أو صار لأصدقاء صاحبه فقط."}
          </div>
        )}

        <Link href={postHref} className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-bold hover:border-primary">
          <FontAwesomeIcon icon={faArrowRight} className="h-3 w-3" /> العودة إلى المنشور
        </Link>
      </div>
    </main>
  </>;
}
