"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { textDir } from "@/lib/text-dir";
import { listenUserPosts, type Post } from "@/features/community/social";
import { profileOrder } from "@/features/community/pinned";
import { PostPins, ProfilePinTag } from "@/features/community/pin-actions";

/** «منشوراتي» في صفحة حسابي: يرى صاحبها ما نشره ويثبّت منه ما يريد.
 *  التطبيق يفتح هذه الصفحة نفسها من «تعديل ملفّي». */
export function MyPosts({ uid, isAdmin }: { uid: string; isAdmin: boolean }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => listenUserPosts(uid, uid, setPosts), [uid]);

  if (!posts?.length) return null;
  const ordered = profileOrder(posts);
  const shown = all ? ordered : ordered.slice(0, 3);

  return (
    <section className="mt-6" aria-labelledby="my-posts-title">
      <h2 id="my-posts-title" className="text-sm font-bold">منشوراتي ({posts.length})</h2>
      <p className="mt-1 text-xs text-text-muted">المنشور المثبَّت يظهر أوّلاً لمن يزور ملفّك.</p>
      <div className="mt-3 space-y-3">
        {shown.map((p) => (
          <article key={p.id} className={`rounded-2xl border bg-surface p-4 ${p.pinnedAt ? "bz-pinned-post border-primary/40" : "border-border"}`}>
            {p.pinnedAt && <ProfilePinTag />}
            <Link href={`/community/${p.id}`} className="block hover:text-primary">
              <p dir={textDir(p.text)} className="line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed">
                {p.text || "منشور بلا نصّ"}
              </p>
            </Link>
            <PostPins post={p} myUid={uid} isAdmin={isAdmin} className="mt-3" />
          </article>
        ))}
      </div>
      {ordered.length > 3 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-3 min-h-[40px] w-full rounded-xl border border-border text-sm font-bold text-primary transition hover:bg-primary/5"
        >
          {all ? "عرض أقلّ" : `عرض كلّ منشوراتي (${ordered.length})`}
        </button>
      )}
    </section>
  );
}
