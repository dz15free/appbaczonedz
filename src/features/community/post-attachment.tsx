"use client";

import { getPostAttachment, type Post } from "@/features/community/social";
import { FileCard } from "@/features/files/file-card";
import { PostMediaGrid } from "@/features/community/post-media";

/** كلّ ما أُرفق بالمنشور: الصور والفيديو ثمّ الملفّ. المنشور قد يحمل
    الاثنين معاً (كان الملفّ يختفي إن وُجدت صور)، والقديم يحمل صورة
    واحدة في `attachmentId`. */
export function PostAttachments({ post }: { post: Post }) {
  const id = post.attachmentId;
  const old = id && post.attachmentKind === "image"
    ? [{ kind: "image" as const, thumbId: id, fullId: id, name: post.fileName }]
    : [];
  const media = [...(post.media ?? []), ...old];
  return (
    <>
      {media.length > 0 && <PostMediaGrid media={media} />}
      {id && post.attachmentKind === "file" && (
        <FileCard className="mt-3" name={post.fileName || "ملفّ مرفق"} load={() => getPostAttachment(id)} />
      )}
    </>
  );
}
