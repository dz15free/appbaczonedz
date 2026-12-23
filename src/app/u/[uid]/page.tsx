"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { textDir } from "@/lib/text-dir";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faGraduationCap,
  faLocationDot,
  faStar,
  faUserPlus,
  faUserMinus,
  faUserXmark,
  faMessage,
  faArrowUp,
  faArrowDown,
  faComment,
  faGlobe,
  faUserGroup,
  faLock,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { TeacherProfile } from "@/features/teachers/teacher-profile";
import { SupportChatSheet } from "@/features/support/support-chat";
import { TRACKS } from "@/lib/constants";
import { AppShell } from "@/components/app-shell";
import { UserAvatar } from "@/components/ui/user-avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { PostAttachments } from "@/features/community/post-attachment";
import { ProfileBadges } from "@/features/gamification/profile-stats";
import {
  listenUserPosts,
  listenFriends,
  listenSentRequests,
  removeFriend,
  sendFriendRequest,
  cancelFriendRequest,
  votePost,
  type Post,
  type Person,
} from "@/features/community/social";
import { profileOrder } from "@/features/community/pinned";
import { PostPins, ProfilePinTag } from "@/features/community/pin-actions";
import { loginHrefFor } from "@/features/auth/use-require-auth";

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "الآن";
  if (s < 3600) return `${Math.floor(s / 60)} د`;
  if (s < 86400) return `${Math.floor(s / 3600)} س`;
  return `${Math.floor(s / 86400)} يوم`;
}

export default function UserProfilePage() {
  const { uid } = useParams<{ uid: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();
  const myProfile = useProfile(user?.uid);
  const theirProfile = useProfile(uid);

  const [posts, setPosts] = useState<Post[]>([]);
  const [friends, setFriends] = useState<Person[]>([]);
  const [theirFriends, setTheirFriends] = useState<Person[]>([]);
  const [sentSet, setSentSet] = useState<Set<string>>(new Set());
  const [sentLocal, setSentLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nameParam, setNameParam] = useState("");

  const isMe = user?.uid === uid;
  const isTeacher = theirProfile?.role === "teacher";
  const isAdmin = theirProfile?.role === "admin";
  const [supportOpen, setSupportOpen] = useState(false);

  useEffect(() => {
    setNameParam(new URLSearchParams(window.location.search).get("name") || "");
  }, [uid]);

  useEffect(() => {
    if (!loading && !user) router.replace(loginHrefFor(window.location.pathname, window.location.search));
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const u1 = listenUserPosts(uid, user.uid, setPosts);
    const u2 = listenFriends(user.uid, setFriends);
    const u3 = listenSentRequests(user.uid, setSentSet);
    const u4 = listenFriends(uid, setTheirFriends);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user, uid]);

  if (loading || !user) return <div className="p-10 text-center text-text-muted">جارٍ التحميل...</div>;

  const isFriend = friends.some((f) => f.uid === uid);
  const isSent = sentSet.has(uid) || sentLocal;
  const trackName = TRACKS.find((t) => t.id === theirProfile?.track)?.name ?? "—";
  const name = theirProfile?.name || nameParam || "تلميذ";

  // الخصوصية: عام للجميع، أصدقاء للأصدقاء، خاص لصاحبه
  const visiblePosts = profileOrder(posts.filter(
    (p) => p.visibility === "public" || isMe || (p.visibility === "friends" && isFriend)
  ));

  async function addFriend() {
    if (!user) return;
    await sendFriendRequest({ uid: user.uid, name: myProfile?.name || user.displayName || "تلميذ" }, uid);
    setSentLocal(true);
  }
  async function cancelReq() {
    if (!user) return;
    await cancelFriendRequest(user.uid, uid);
    setSentLocal(false);
  }
  async function unfriend() {
    if (!user) return;
    /* تأكيد لازم: الحذف يمسّ الطرفين ولا تراجع عنه، والزرّ بجوار
       «مراسلة» فيُضغط خطأً. */
    if (!window.confirm(`حذف ${name} من أصدقائك؟`)) return;
    setBusy(true);
    try { await removeFriend(user.uid, uid); }
    finally { setBusy(false); }
  }

  const friendActions = isFriend ? (
      <>
        <Link
          href={`/messages/${uid}?name=${encodeURIComponent(name)}`}
          className="flex items-center gap-2 rounded-md bg-gradient-primary px-5 py-2 text-sm font-bold text-white"
        >
          <FontAwesomeIcon icon={faMessage} className="h-4 w-4" /> مراسلة
        </Link>
        {/* 🐛 لم يكن في المنصّة زرّ لحذف الصداقة إطلاقاً — وهو
            المكان الطبيعي للبحث عنه: ملفّ الشخص نفسه. */}
        <button
          onClick={unfriend}
          disabled={busy}
          className="flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-bold text-text-muted transition hover:border-danger/40 hover:bg-danger/10 hover:text-danger disabled:opacity-40"
        >
          <FontAwesomeIcon icon={faUserMinus} className="h-4 w-4" />
          {busy ? "…" : "حذف الصداقة"}
        </button>
      </>
    ) : isSent ? (
      <button onClick={cancelReq} className="flex items-center gap-2 rounded-md bg-surface px-5 py-2 text-sm text-text-muted hover:text-danger">
        <FontAwesomeIcon icon={faUserXmark} className="h-4 w-4" /> إلغاء الطلب
      </button>
    ) : (
      <button onClick={addFriend} className="flex items-center gap-2 rounded-md bg-primary/10 px-5 py-2 text-sm font-bold text-primary">
        <FontAwesomeIcon icon={faUserPlus} className="h-4 w-4" /> إضافة صديق
      </button>
    );

  const postList = (
    <div className="space-y-3">
      {visiblePosts.length === 0 && <p className="py-6 text-center text-sm text-text-muted">لا منشورات ظاهرة.</p>}
      {visiblePosts.map((p) => (
        <div key={p.id} className={`rounded-lg border bg-surface p-4 ${p.pinnedAt ? "bz-pinned-post border-primary/40" : "border-border"}`}>
          {p.pinnedAt && <ProfilePinTag />}
          <div className="flex items-center gap-1 text-xs text-text-muted">
            {timeAgo(p.createdAt)}
            <FontAwesomeIcon
              icon={p.visibility === "private" ? faLock : p.visibility === "friends" ? faUserGroup : faGlobe}
              className="h-2.5 w-2.5"
            />
          </div>
          {p.text && <p dir={textDir(p.text)} className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{p.text}</p>}
          <PostAttachments post={p} />
          <div className="mt-3 flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1 rounded-full bg-background px-1">
              <button onClick={() => votePost(p.id, user.uid, 1, p.myVote)} className={`grid h-8 w-8 place-items-center rounded-full ${p.myVote === 1 ? "text-secondary" : "text-text-muted"}`} aria-label="رفع">
                <FontAwesomeIcon icon={faArrowUp} className="h-4 w-4" />
              </button>
              <span className="min-w-4 text-center text-sm font-bold">{p.score}</span>
              <button onClick={() => votePost(p.id, user.uid, -1, p.myVote)} className={`grid h-8 w-8 place-items-center rounded-full ${p.myVote === -1 ? "text-danger" : "text-text-muted"}`} aria-label="خفض">
                <FontAwesomeIcon icon={faArrowDown} className="h-4 w-4" />
              </button>
            </div>
            <Link href={`/community/${p.id}`} className="flex items-center gap-1.5 text-text-muted hover:text-primary">
              <FontAwesomeIcon icon={faComment} className="h-4 w-4" />
              {p.commentCount > 0 ? `${p.commentCount} تعليق` : "تعليق"}
            </Link>
          </div>
          <PostPins post={p} myUid={user.uid} isAdmin={myProfile?.role === "admin"} className="mt-3 border-t border-border pt-3" />
        </div>
      ))}
    </div>
  );

  const back = (
    <button onClick={() => router.back()} className="mb-2 flex min-h-[40px] items-center gap-2 text-sm text-text-muted">
      <FontAwesomeIcon icon={faArrowRight} className="h-4 w-4" />
      رجوع
    </button>
  );

  // في ملفّ الأستاذ التقييم هو الزرّ الأساسي، فتبقى هذه هادئة بجانبه
  const quiet = "inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border px-3 text-sm min-[360px]:px-4 font-bold text-primary transition hover:bg-primary/5 disabled:opacity-40 sm:flex-none";
  const friendLabel = isFriend ? "حذف الصداقة" : isSent ? "إلغاء طلب الصداقة" : "إضافة صديق";
  const teacherActions = (
    <>
      <Link href={`/messages/${uid}?name=${encodeURIComponent(name)}`} className={quiet}>
        <FontAwesomeIcon icon={faMessage} className="h-3.5 w-3.5" /> مراسلة
      </Link>
      <button
        onClick={isFriend ? unfriend : isSent ? cancelReq : addFriend}
        disabled={busy}
        aria-label={friendLabel}
        title={friendLabel}
        className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full border border-border text-primary transition hover:bg-primary/5 disabled:opacity-40"
      >
        <FontAwesomeIcon icon={isFriend ? faUserMinus : isSent ? faUserXmark : faUserPlus} className="h-4 w-4" />
      </button>
    </>
  );

  if (isTeacher) {
    return (
      <AppShell>
        <section className="bz-v9-social mx-auto max-w-3xl px-4 py-4">
          {back}
          <TeacherProfile
            uid={uid}
            name={name}
            profile={theirProfile}
            viewer={{ uid: user.uid, name: myProfile?.name || user.displayName || "تلميذ", role: myProfile ? myProfile.role || "student" : undefined, track: myProfile?.track }}
            actions={teacherActions}
            posts={postList}
            postCount={visiblePosts.length}
          />
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <section className="bz-v9-social mx-auto max-w-2xl px-4 py-4">
        {back}

        {/* بطاقة البروفايل */}
        <div className="bz-v9-profile-card flex flex-col items-center rounded-xl border border-border bg-surface p-6 text-center">
          <UserAvatar name={name} avatarUrl={theirProfile?.avatarUrl} size="xl" />
          <h1 className="mt-3 font-display text-xl font-extrabold">{name}</h1>
          {isAdmin ? (
            <div className="mt-1.5"><RoleBadge uid={uid} role={theirProfile?.role} /></div>
          ) : (
            <div className="mt-2 flex items-center gap-2 rounded-full bg-warning/10 px-4 py-1.5 text-sm font-bold text-warning">
              <FontAwesomeIcon icon={faStar} className="h-4 w-4" />
              المستوى {theirProfile?.level ?? 1} · {theirProfile?.points ?? 0} نقطة
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-sm text-text-muted">
            <span className="flex items-center gap-1.5">
              <FontAwesomeIcon icon={faGraduationCap} className="h-4 w-4 text-primary" />
              {trackName}
            </span>
            <span className="flex items-center gap-1.5">
              <FontAwesomeIcon icon={faLocationDot} className="h-4 w-4 text-primary" /> {theirProfile?.wilaya ?? "—"}
            </span>
          </div>

          {!isMe && isAdmin && user && (
            <button
              onClick={() => setSupportOpen(true)}
              className="mt-4 flex items-center gap-2 rounded-md bg-gradient-primary px-5 py-2 text-sm font-bold text-white shadow-glow transition hover:opacity-90"
            >
              <FontAwesomeIcon icon={faMessage} className="h-4 w-4" /> تواصل مع الإدارة
            </button>
          )}

          {!isMe && !isAdmin && (
            <div className="mt-4 flex gap-2">
              {friendActions}
            </div>
          )}

          {/* درج التواصل مع الإدارة */}
          {isAdmin && !isMe && (
            <SupportChatSheet open={supportOpen} onClose={() => setSupportOpen(false)} />
          )}
        </div>

        {/* الإنجازات — للتلاميذ فقط */}
        {!isAdmin && (
          <div className="mt-4">
            <ProfileBadges
              stats={{ points: theirProfile?.points, postCount: theirProfile?.postCount, commentCount: theirProfile?.commentCount }}
              friendCount={theirFriends.length}
            />
          </div>
        )}

        {/* منشورات الشخص */}
        <h2 className="mb-2 mt-6 text-sm font-bold">المنشورات ({visiblePosts.length})</h2>
        {postList}
      </section>
    </AppShell>
  );
}
