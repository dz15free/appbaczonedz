"use client";

import { toast } from "@/components/ui/toast";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { textDir } from "@/lib/text-dir";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faArrowUp, faArrowDown, faPaperPlane, faUserPlus, faTrash, faFlag, faReply, faXmark, faSpinner, faLock, faLockOpen, faPenToSquare } from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { RoleBadge } from "@/components/ui/role-badge";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { AppShell } from "@/components/app-shell";
import { PostAttachments } from "@/features/community/post-attachment";
import {
  listenPost,
  listenComments,
  addComment,
  votePost,
  listenFriends,
  listenSentRequests,
  sendFriendRequest,
  cancelFriendRequest,
  deletePost,
  editPost,
  deleteComment,
  reportContent,
  setPostLocked,
  type Post,
  type Comment,
  type Person,
} from "@/features/community/social";
import { PostPins } from "@/features/community/pin-actions";
import { RichText } from "@/components/ui/linkify";
import { MentionInput } from "@/components/ui/mention-input";
import type { MentionMap } from "@/features/community/mentions";
import { loginHrefFor } from "@/features/auth/use-require-auth";

export default function PostPage() {
  const { postId } = useParams<{ postId: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();
  const profile = useProfile(user?.uid);
  const [post, setPost] = useState<Post | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [friends, setFriends] = useState<Person[]>([]);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [sentSet, setSentSet] = useState<Set<string>>(new Set());
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);
  /* خريطة الإشارات في التعليق الجاري كتابته — يجمعها المنتقي */
  const [mentions, setMentions] = useState<MentionMap>({});

  /* ══ القدوم من إشعار تعليق ══
     الاشعار الجديد يحمل `#c-<id>`. والتمرير التلقائي للمرساة لا يقع
     هنا: التعليقات تُحمَّل بعد الرسم الأوّل، فالمتصفّح يبحث عن المرساة
     قبل أن توجد ويستسلم. فنُمرّر بأنفسنا **بعد** وصول التعليقات.

     والإبراز مؤقّت: تعليقٌ يبقى مُعلَّماً إلى الأبد يوهم أنّه مميّز. */
  useEffect(() => {
    if (!comments.length) return;
    const id = window.location.hash.replace(/^#c-/, "");
    if (!id || !comments.some((c) => c.id === id)) return;
    const el = document.getElementById(`c-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight(id);
    const t = window.setTimeout(() => setHighlight(null), 2600);
    return () => window.clearTimeout(t);
  }, [comments]);

  useEffect(() => {
    if (!loading && !user) router.replace(loginHrefFor(window.location.pathname, window.location.search));
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const unsub = listenFriends(user.uid, setFriends);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsub = listenSentRequests(user.uid, setSentSet);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user]);

  const friendIds = new Set(friends.map((f) => f.uid));
  const myName = profile?.name || user?.displayName || "تلميذ";

  async function addFriend(uid: string) {
    if (!user) return;
    await sendFriendRequest({ uid: user.uid, name: myName }, uid);
    setSent((s) => ({ ...s, [uid]: true }));
  }
  async function cancelReq(uid: string) {
    if (!user) return;
    await cancelFriendRequest(user.uid, uid);
    setSent((s) => ({ ...s, [uid]: false }));
  }

  useEffect(() => {
    if (!user) return;
    const u1 = listenPost(postId, user.uid, (p) => {
      setPost(p);
      setLoaded(true);
    });
    const u2 = listenComments(postId, setComments);
    return () => {
      u1();
      u2();
    };
  }, [postId, user]);

  async function send() {
    if (!text.trim() || !user) return;
    const t = text;
    const m = mentions;
    setText("");
    setMentions({});
    const parent = replyTo?.id;
    setReplyTo(null);
    await addComment(postId, user.uid, myName, t, parent, profile?.role, m);
  }

  if (loading || !user) return <div className="p-10 text-center text-text-muted">جارٍ التحميل...</div>;

  const topComments = comments.filter((c) => !c.parentId);
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);

  function CommentCard({ c, isReply, parentId }: { c: Comment; isReply?: boolean; parentId?: string }) {
    if (!user) return null;
    /* الإدارة لا تُضاف صديقاً — والدور محفوظ على التعليق (`authorRole`) */
    /* الخبّاشة (authorRole «bot») ليست حساباً: لا صداقة ولا ملفّ شخصي،
       واسمها يفتح محادثتها. */
    const isBot = c.authorRole === "bot";
    const showAdd = c.authorId !== user.uid && !friendIds.has(c.authorId)
      && c.authorRole !== "admin" && !isBot;
    const isSent = sent[c.authorId] || sentSet.has(c.authorId);
    return (
      /* `id` مرساةٌ يقصدها رابط الاشعار (`#c-<id>`)، و`scroll-mt` تُبعد
         التعليق عن تحت الترويسة الثابتة — بلاها يقف الهدف مخفيّاً وراءها
         فيظنّ التلميذ أنّ الرابط لم يعمل. */
      <div
        id={`c-${c.id}`}
        className={`scroll-mt-24 rounded-lg border ${isBot ? "border-primary/30 bg-primary/5" : "border-border bg-surface"} p-3 transition-colors ${isReply ? "ms-6 mt-2 border-r-2 border-r-primary/40" : ""} ${highlight === c.id ? "!border-primary bg-primary/5" : ""}`}
      >
        <div className="flex items-start justify-between gap-2">
          {isBot ? (
            <Link href="/aibot" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-bold text-primary hover:underline">
              <span className="truncate">🤖 {c.authorName}</span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">مساعدة آلية</span>
            </Link>
          ) : (
            <Link href={`/u/${c.authorId}?name=${encodeURIComponent(c.authorName)}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-bold text-primary hover:underline">
              <span className="truncate">{c.authorName}</span>
              <RoleBadge uid={c.authorId} role={c.authorRole} />
            </Link>
          )}
          <div className="flex shrink-0 items-center gap-1.5">
            {c.authorId !== user.uid && showAdd && (
              isSent ? (
                <button onClick={() => cancelReq(c.authorId)} className="text-[10px] text-text-muted hover:text-danger">
                  إلغاء الطلب
                </button>
              ) : (
                <button
                  onClick={() => addFriend(c.authorId)}
                  className="flex items-center gap-1 rounded bg-primary/10 px-2 py-1 text-[11px] text-primary"
                >
                  <FontAwesomeIcon icon={faUserPlus} className="h-3 w-3" />
                  صداقة
                </button>
              )
            )}
            <button
              onClick={() => setReplyTo({ id: parentId ?? c.id, name: c.authorName })}
              aria-label="رد"
              className="text-text-muted hover:text-primary"
            >
              <FontAwesomeIcon icon={faReply} className="h-3 w-3" />
            </button>
            {c.authorId !== user.uid && (
              <button
                onClick={() => {
                  reportContent("comment", c.id, { uid: user.uid, name: myName });
                  toast.success("تم الإبلاغ. شكراً.");
                }}
                aria-label="إبلاغ"
                className="text-text-muted hover:text-warning"
              >
                <FontAwesomeIcon icon={faFlag} className="h-3 w-3" />
              </button>
            )}
            {(c.authorId === user.uid || post?.authorId === user.uid) && (
              <button
                onClick={() => {
                  if (confirm("حذف هذا التعليق؟")) deleteComment(postId, c.id);
                }}
                aria-label="حذف"
                className="text-text-muted hover:text-danger"
              >
                <FontAwesomeIcon icon={faTrash} className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
        <div dir={textDir(c.text)} className="mt-1 whitespace-pre-wrap text-sm"><RichText text={c.text} compact mentions={c.mentions} /></div>
      </div>
    );
  }

  return (
    <AppShell>
      <section className="bz-v9-social mx-auto max-w-2xl px-4 py-4">
        <button onClick={() => router.push("/community")} className="mb-3 flex items-center gap-2 text-sm text-text-muted">
          <FontAwesomeIcon icon={faArrowRight} className="h-4 w-4" />
          رجوع للمجتمع
        </button>

        {!loaded ? (
          <div className="grid place-items-center py-16 text-text-muted">
            <FontAwesomeIcon icon={faSpinner} className="h-6 w-6 animate-spin" />
          </div>
        ) : !post ? (
          <p className="text-text-muted">المنشور غير موجود.</p>
        ) : (
          <>
            <div className="rounded-lg border border-border bg-surface p-4">
              <PostPins post={post} myUid={user.uid} isAdmin={profile?.role === "admin"} className="mb-3" />
              <div className="flex items-start justify-between gap-2">
                <Link href={`/u/${post.authorId}?name=${encodeURIComponent(post.authorName)}`} className="flex min-w-0 flex-1 items-center gap-2 hover:opacity-80">
                  <LiveAvatar uid={post.authorId} name={post.authorName} size="sm" className="shrink-0" />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5"><span className="truncate font-bold">{post.authorName}</span><RoleBadge uid={post.authorId} role={post.authorRole} /></span>
                </Link>
                <div className="flex shrink-0 items-center gap-1">
                  {post.locked && (
                    <span className="flex items-center gap-1 rounded-full bg-warning/10 px-2 py-1 text-[10px] font-bold text-warning">
                      <FontAwesomeIcon icon={faLock} className="h-2.5 w-2.5" />
                      مُغلق
                    </span>
                  )}
                  {/* أدوات الإدارة */}
                  {profile?.role === "admin" && (
                    <button
                      onClick={() => setPostLocked(post.id, !post.locked)}
                      aria-label={post.locked ? "فتح التعليقات" : "إغلاق التعليقات"}
                      title={post.locked ? "فتح التعليقات" : "إغلاق التعليقات"}
                      className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-warning/10 hover:text-warning"
                    >
                      <FontAwesomeIcon icon={post.locked ? faLockOpen : faLock} className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {post.authorId === user.uid && (
                    <button
                      onClick={() => { setEditText(post.text); setEditing(true); }}
                      aria-label="تعديل"
                      title="تعديل المنشور"
                      className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-primary/10 hover:text-primary"
                    >
                      <FontAwesomeIcon icon={faPenToSquare} className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {(post.authorId === user.uid || profile?.role === "admin") ? (
                    <button
                      onClick={() => {
                        if (confirm("حذف هذا المنشور؟")) {
                          deletePost(post);
                          router.push("/community");
                        }
                      }}
                      aria-label="حذف"
                      className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:text-danger"
                    >
                      <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        reportContent("post", post.id, { uid: user.uid, name: profile?.name || user.displayName || "تلميذ" });
                        toast.success("تم الإبلاغ. شكراً.");
                      }}
                      aria-label="إبلاغ"
                      className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:text-warning"
                    >
                      <FontAwesomeIcon icon={faFlag} className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {editing ? (
                <div className="mt-3">
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={4}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={async () => {
                        if (!editText.trim()) return;
                        await editPost(post.id, editText);
                        setEditing(false);
                      }}
                      className="rounded-lg bg-gradient-primary px-4 py-1.5 text-sm font-bold text-white"
                    >
                      حفظ التعديل
                    </button>
                    <button onClick={() => setEditing(false)} className="rounded-lg border border-border px-4 py-1.5 text-sm font-semibold text-text-muted">
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                post.text && (
                  <p dir={textDir(post.text)} className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                    <RichText text={post.text} noPreview={!!post.media?.length || !!post.attachmentId} mentions={post.mentions} />
                    {post.editedAt && <span className="ms-2 text-xs text-text-muted">(مُعدّل)</span>}
                  </p>
                )
              )}
              <PostAttachments post={post} />
              <div className="mt-3 flex items-center gap-1 rounded-full bg-background px-1" style={{ width: "fit-content" }}>
                <button
                  onClick={() => votePost(post.id, user.uid, 1, post.myVote)}
                  className={`grid h-8 w-8 place-items-center rounded-full ${post.myVote === 1 ? "text-secondary" : "text-text-muted"}`}
                  aria-label="رفع"
                >
                  <FontAwesomeIcon icon={faArrowUp} className="h-4 w-4" />
                </button>
                <span className="min-w-5 text-center text-sm font-bold">{post.score}</span>
                <button
                  onClick={() => votePost(post.id, user.uid, -1, post.myVote)}
                  className={`grid h-8 w-8 place-items-center rounded-full ${post.myVote === -1 ? "text-danger" : "text-text-muted"}`}
                  aria-label="خفض"
                >
                  <FontAwesomeIcon icon={faArrowDown} className="h-4 w-4" />
                </button>
              </div>
            </div>

            <h2 className="mb-2 mt-5 text-sm font-bold">المناقشة ({comments.length})</h2>
            <div className="space-y-2">
              {topComments.map((c) => (
                <div key={c.id}>
                  <CommentCard c={c} />
                  {repliesOf(c.id).map((r) => (
                    <CommentCard key={r.id} c={r} isReply parentId={c.id} />
                  ))}
                </div>
              ))}
              {comments.length === 0 && <p className="text-sm text-text-muted">لا تعليقات بعد — ابدأ النقاش!</p>}
            </div>

            <div className="mt-3">
              {post.locked ? (
                <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text-muted">
                  <FontAwesomeIcon icon={faLock} className="h-3.5 w-3.5" />
                  التعليقات مُغلقة على هذا المنشور من قِبل الإدارة.
                </div>
              ) : (
                <>
                  {replyTo && (
                    <div className="mb-1 flex items-center justify-between rounded-md bg-primary/5 px-3 py-1.5 text-xs text-text-muted">
                      <span>ترد على {replyTo.name}</span>
                      <button onClick={() => setReplyTo(null)} aria-label="إلغاء الرد" className="hover:text-danger">
                        <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    {/* حقل يدعم الإشارة (@). المرشَّحون أصدقاؤك —
                        وهم من تستطيع قراءة أسماءهم فعلاً. */}
                    <div className="min-w-0 flex-1">
                      <MentionInput
                        value={text}
                        onChange={setText}
                        onMentionsChange={setMentions}
                        candidates={friends}
                        onSubmit={send}
                        rows={1}
                        ariaLabel="اكتب تعليقك"
                        placeholder={replyTo ? `ردّك على ${replyTo.name}...` : "اكتب تعليقك… واستعمل @ للإشارة"}
                        className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                      />
                    </div>
                    <button onClick={send} disabled={!text.trim()} aria-label="إرسال" className="grid h-11 w-11 place-items-center rounded-md bg-gradient-primary text-white disabled:opacity-50">
                      <FontAwesomeIcon icon={faPaperPlane} className="h-4 w-4 -scale-x-100" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </AppShell>
  );
}
