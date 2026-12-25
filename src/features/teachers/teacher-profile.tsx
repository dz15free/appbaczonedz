"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { get, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faCalendarDay, faChalkboardUser, faChevronLeft, faCircleCheck, faDoorOpen, faFileLines, faFilePdf,
  faLink, faLocationDot, faLock, faPenToSquare, faShieldHalved, faStar, faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { UserAvatar } from "@/components/ui/user-avatar";
import { toast } from "@/components/ui/toast";
import { subjectName } from "@/lib/constants";
import type { Profile } from "@/features/auth/use-profile";
import { TeacherContactCard } from "@/features/paid/teacher-contact-card";
import { CourseCard, CourseCardSkeleton, CourseStatusBadge } from "@/features/courses/course-ui";
import { RateTeacherSheet, useTeacherRating } from "@/features/community/teacher-rating-ui";
import {
  adminDeleteRating, checkEligibility, MIN_RATINGS_TO_SHOW,
  type Eligibility, type RatingStats, type TeacherRating,
} from "@/features/community/teacher-rating";
import { TeacherEarnings } from "@/features/teachers/teacher-earnings";
import { useTeacherWorks, type TeacherFile, type TeacherRoom } from "@/features/teachers/teacher-works";
import { studentsLabel } from "@/features/rooms/attendance";
import type { ScheduledSession } from "@/features/rooms/rooms";

/* ملفّ الأستاذ كما يراه التلميذ والإدارة.

   ثلاثة أسئلة بالترتيب الذي يسألها التلميذ: من هو وكم يثق به غيره؟
   كيف أصل إليه؟ ماذا نشر؟ — رأس، ثمّ وسائل التواصل، ثمّ تبويبات بأعماله.
   الإدارة ترى الصفحة نفسها وفوقها ما يخصّها وحدها. */

type Tab = "courses" | "files" | "rooms" | "reviews" | "posts" | "earnings";

export interface TeacherViewer {
  uid: string;
  name: string;
  role?: string;
  track?: string | null;
}

export function TeacherProfile({
  uid, name, profile, viewer, actions, posts, postCount,
}: {
  uid: string;
  name: string;
  profile: Profile | null;
  viewer: TeacherViewer;
  /** أزرار الصداقة والمراسلة */
  actions: ReactNode;
  posts: ReactNode;
  postCount: number;
}) {
  const isOwner = viewer.uid === uid;
  const isAdmin = viewer.role === "admin";
  const works = useTeacherWorks(uid, isAdmin);
  const { list: ratings, stats } = useTeacherRating(uid);
  const [picked, setPicked] = useState<Tab | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [elig, setElig] = useState<Eligibility | null>(null);
  const canRateHere = !isOwner && !isAdmin;

  // /u/<uid>?tab=earnings — من التطبيق ومن الإشعارات
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (wanted) setPicked(wanted);
  }, [uid]);

  useEffect(() => {
    if (!canRateHere) return;
    let alive = true;
    checkEligibility(uid, viewer.uid).then((e) => { if (alive) setElig(e); }).catch(() => {});
    return () => { alive = false; };
  }, [uid, viewer.uid, canRateHere]);

  const seesAll = isOwner || isAdmin;
  const showAverage = stats.visible || (seesAll && stats.count > 0);
  const mine = ratings.find((r) => r.studentUid === viewer.uid);

  const roomCount = works.rooms === null ? null : works.rooms.length + works.sessions.length;
  const tabs: { id: Tab; label: string; count: number | null; locked?: boolean }[] = [
    { id: "courses", label: "الدورات", count: works.courses?.length ?? null },
    { id: "files", label: "الملفّات", count: works.files?.length ?? null },
    { id: "rooms", label: "الغرف", count: roomCount },
    { id: "reviews", label: "التقييمات", count: stats.count },
    { id: "posts", label: "المنشورات", count: postCount },
    // الأرباح لصاحبها وللإدارة — القفل يطمئن الأستاذ أنّ غيره لا يراها
    ...(seesAll ? [{ id: "earnings" as const, label: "الأرباح", count: 0, locked: true }] : []),
  ];
  // أوّل ما فيه شيء — لا نفتح للتلميذ تبويباً فارغاً
  const tab = picked ?? tabs.find((t) => t.count === null || t.count > 0)?.id ?? "courses";
  const subject = subjectName(profile?.teachSubject);

  // التبويب المختار قد يكون خارج شاشة الهاتف: نُظهره دون تحريك الصفحة
  useEffect(() => {
    const el = document.getElementById(`tab-${tab}`);
    const bar = el?.parentElement;
    if (!el || !bar) return;
    const a = el.getBoundingClientRect(), b = bar.getBoundingClientRect();
    if (a.left < b.left) bar.scrollBy({ left: a.left - b.left - 16 });
    else if (a.right > b.right) bar.scrollBy({ left: a.right - b.right + 16 });
  }, [tab]);

  return (
    <>
      {/* ── الرأس ── */}
      <header className="bz-teacher-hero overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="bz-teacher-cover" aria-hidden />
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-11 flex items-end justify-between gap-3">
            <UserAvatar name={initialOf(name)} avatarUrl={profile?.avatarUrl} size="xl" className="!h-[92px] !w-[92px] ring-4 ring-[rgb(var(--bz-surface))]" />
            {isOwner && (
              <Link href="/profile" className="mb-1 inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border px-4 text-sm font-bold text-primary transition hover:bg-primary/5">
                <FontAwesomeIcon icon={faPenToSquare} className="h-3.5 w-3.5" /> تعديل ملفّي
              </Link>
            )}
          </div>

          <h1 className="mt-3 font-display text-2xl font-extrabold leading-snug text-text-primary" dir="auto">{name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
            <span className="inline-flex items-center gap-1.5 font-bold text-primary">
              <FontAwesomeIcon icon={faChalkboardUser} className="h-3.5 w-3.5" />
              {profile?.teachSubject ? `أستاذ ${subject}` : "أستاذ"}
            </span>
            {profile?.wilaya && (
              <span className="inline-flex items-center gap-1.5">
                <FontAwesomeIcon icon={faLocationDot} className="h-3.5 w-3.5" /> {profile.wilaya}
              </span>
            )}
          </p>

          <button
            type="button"
            onClick={() => setPicked("reviews")}
            className="mt-3 flex min-h-[40px] flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap text-start text-sm text-text-muted"
          >
            {showAverage ? (
              <>
                <strong className="text-xl font-extrabold tabular-nums text-text-primary">{stats.avg.toFixed(1)}</strong>
                <Stars value={stats.avg} />
                <span>{ratingsLabel(stats.count)}</span>
              </>
            ) : (
              <>
                <Stars value={0} />
                <span>{stats.count === 0 ? "لا تقييمات بعد" : `${ratingsLabel(stats.count)}، يظهر المعدّل من ${MIN_RATINGS_TO_SHOW}`}</span>
              </>
            )}
            {works.attended !== null && works.attended > 0 && (
              <span className="min-[360px]:border-s min-[360px]:border-border min-[360px]:ps-2">{attendedLabel(works.attended)}</span>
            )}
          </button>

          {!isOwner && (
            <div className="mt-4 flex flex-wrap gap-2">
              {canRateHere && (
                <button
                  type="button"
                  onClick={() => setRateOpen(true)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-primary px-3 min-[360px]:px-4 text-sm font-bold text-white transition active:scale-[.98] sm:flex-none"
                >
                  <FontAwesomeIcon icon={faStar} className="h-3.5 w-3.5" />
                  {mine ? `تقييمك ${mine.stars} من 5` : "قيّم الأستاذ"}
                </button>
              )}
              {actions}
            </div>
          )}
          {canRateHere && !mine && elig && !elig.canRate && (
            <p className="mt-2.5 text-xs leading-relaxed text-text-muted">
              يُفتح التقييم بعد حضورك عشر دقائق في إحدى غرف الأستاذ.
            </p>
          )}
        </div>
      </header>

      <TeacherContactCard uid={uid} isOwner={isOwner} viewerIsAdmin={isAdmin} viewerRole={viewer.role} />

      {isAdmin && !isOwner && <AdminNote uid={uid} works={works.courses?.filter((c) => c.status !== "published").length ?? 0} />}

      {/* ── أعماله ── */}
      <div role="tablist" aria-label="ما نشره الأستاذ" className="bz-teacher-tabs mt-5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="teacher-panel"
            onClick={() => setPicked(t.id)}
          >
            {t.locked && <FontAwesomeIcon icon={faLock} className="me-1 h-2.5 w-2.5" />}
            {t.label}
            {t.count !== null && t.count > 0 && <span className="tabular-nums">{t.count}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="teacher-panel" aria-labelledby={`tab-${tab}`} className="mt-4 min-h-[220px]">
        {tab === "courses" && (
          works.courses === null ? (
            <div className="grid gap-3 sm:grid-cols-2"><CourseCardSkeleton /><CourseCardSkeleton /></div>
          ) : works.courses.length === 0 ? (
            <Empty icon={faChalkboardUser} text="لم ينشر دورات بعد." own={isOwner} ownText="أنشئ دورتك الأولى" href="/courses/new" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {works.courses.map((c) => (
                <div key={c.id} className="flex flex-col gap-1.5">
                  <CourseCard course={c} track={viewer.track} subjectLabel={subjectName(c.subject)} />
                  {isAdmin && c.status !== "published" && <span className="px-2"><CourseStatusBadge status={c.status} /></span>}
                </div>
              ))}
            </div>
          )
        )}
        {tab === "files" && (
          works.files === null ? <RowsSkeleton />
            : works.files.length === 0 ? <Empty icon={faFileLines} text="لم يضف ملفّات إلى المكتبة بعد." own={isOwner} ownText="أضف ملفّاً إلى المكتبة" href="/library" />
              : <ul className="space-y-2">{works.files.map((f) => <FileRow key={f.id} file={f} />)}</ul>
        )}
        {tab === "rooms" && (
          works.rooms === null ? <RowsSkeleton />
            : roomCount === 0 ? <Empty icon={faDoorOpen} text="لا غرف ولا حصص مبرمجة الآن." own={isOwner} ownText="افتح غرفة" href="/rooms" />
              : (
                <ul className="space-y-2">
                  {works.sessions.map((s) => <SessionRow key={s.id} s={s} />)}
                  {works.rooms.map((r) => <RoomRow key={r.id} room={r} />)}
                </ul>
              )
        )}
        {tab === "reviews" && (
          <Reviews
            uid={uid} list={ratings} stats={stats} seesAll={seesAll} isAdmin={isAdmin}
            onRate={canRateHere ? () => setRateOpen(true) : undefined} rated={Boolean(mine)}
          />
        )}
        {tab === "posts" && posts}
        {tab === "earnings" && seesAll && <TeacherEarnings uid={uid} forAdmin={!isOwner} />}
      </div>

      {canRateHere && (
        <RateTeacherSheet
          teacherUid={uid} teacherName={name} studentUid={viewer.uid} studentName={viewer.name}
          open={rateOpen} onClose={() => setRateOpen(false)}
        />
      )}
    </>
  );
}

/* ── أجزاء ── */

/** «الأستاذ كريم» حرفه «ك»: اللقب مشترك بين الأساتذة كلّهم فلا يميّز أحداً */
function initialOf(name: string) {
  return name.replace(/^\s*(ال)?[أا]ستاذة?\s+|^\s*(prof(esseur)?|mr|mme|m)\.?\s+/i, "").trim() || name;
}

function ratingsLabel(n: number) {
  return n === 1 ? "تقييم واحد" : n === 2 ? "تقييمان" : n <= 10 ? `${n} تقييمات` : `${n} تقييماً`;
}
function attendedLabel(n: number) {
  return n === 1 ? "حضر معه تلميذ" : n === 2 ? "حضر معه تلميذان" : n <= 10 ? `حضر معه ${n} تلاميذ` : `حضر معه ${n} تلميذاً`;
}
function dayLabel(ts: number) {
  return new Date(ts).toLocaleDateString("ar-DZ", { day: "numeric", month: "long", year: "numeric" });
}

/** نجوم بملء جزئيّ: 4.3 تُرى 4.3 لا 4 */
function Stars({ value, className = "" }: { value: number; className?: string }) {
  const row = [1, 2, 3, 4, 5].map((n) => <FontAwesomeIcon key={n} icon={faStar} className="h-3.5 w-3.5 shrink-0" />);
  return (
    <span className={`relative inline-flex shrink-0 ${className}`} role="img" aria-label={value ? `${value} من 5` : "بلا تقييم"}>
      <span className="flex gap-0.5 text-border">{row}</span>
      <span className="absolute inset-y-0 start-0 flex gap-0.5 overflow-hidden text-amber-500" style={{ width: `${(value / 5) * 100}%` }}>{row}</span>
    </span>
  );
}

function Price({ price }: { price?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold tabular-nums text-text-primary">
      <FontAwesomeIcon icon={faLock} className="h-2.5 w-2.5 text-text-muted" /> {price ? <><span data-buy-hide>{price} دج</span><span data-buy-only>مدفوع</span></> : "مدفوع"}
    </span>
  );
}

function Row({ href, icon, tone, title, meta, end }: {
  href: string; icon: IconDefinition; tone: string; title: string; meta: ReactNode; end?: ReactNode;
}) {
  return (
    <li>
      <Link href={href} className="group flex min-h-[68px] items-center gap-3 rounded-2xl border border-border bg-surface p-3 transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tone}`}>
          <FontAwesomeIcon icon={icon} className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className="line-clamp-2 text-sm font-bold leading-snug text-text-primary">{title}</span>
          <span className="mt-0.5 block text-xs text-text-muted">{meta}</span>
        </span>
        {end}
        <FontAwesomeIcon icon={faChevronLeft} className="h-3 w-3 shrink-0 text-text-muted transition group-hover:-translate-x-0.5 group-hover:text-primary" />
      </Link>
    </li>
  );
}

function FileRow({ file }: { file: TeacherFile }) {
  const pdf = file.fileType === "pdf";
  return (
    <Row
      href={`/library?item=${file.id}`}
      icon={pdf ? faFilePdf : file.fileType === "doc" ? faFileLines : faLink}
      tone={pdf ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"}
      title={file.title}
      meta={[subjectName(file.subject), file.chapter, file.createdAt ? dayLabel(file.createdAt) : ""].filter(Boolean).join(" · ")}
      end={file.isPaid ? <Price price={file.price} /> : undefined}
    />
  );
}

function RoomRow({ room }: { room: TeacherRoom }) {
  return (
    <Row
      href={`/rooms/${room.id}`}
      icon={faDoorOpen}
      tone="bg-primary/10 text-primary"
      title={room.name}
      meta={
        <>
          {room.live > 0 && <span className="font-bold text-danger">● مباشر الآن{room.students > 0 ? `، ${studentsLabel(room.students)}` : ""}{room.subject ? " · " : ""}</span>}
          {room.subject ? subjectName(room.subject) : room.live > 0 ? null : "غرفة مراجعة"}
        </>
      }
      end={room.isPaid ? <Price price={room.price} /> : undefined}
    />
  );
}

function SessionRow({ s }: { s: ScheduledSession }) {
  return (
    <Row
      href={`/rooms/${s.roomId}`}
      icon={faCalendarDay}
      tone="bg-warning/10 text-warning"
      title={s.name}
      meta={`حصّة ${new Date(s.scheduledAt).toLocaleString("ar-DZ", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`}
      end={s.isPaid ? <Price price={s.price} /> : undefined}
    />
  );
}

function RowsSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      {[0, 1, 2].map((i) => <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-border/60" />)}
    </div>
  );
}

function Empty({ icon, text, own, ownText, href }: { icon: IconDefinition; text: string; own?: boolean; ownText?: string; href?: string }) {
  return (
    <div className="grid place-items-center gap-3 px-6 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary"><FontAwesomeIcon icon={icon} className="h-5 w-5" /></span>
      <p className="text-sm text-text-muted">{text}</p>
      {own && href && <Link href={href} className="text-sm font-bold text-primary hover:underline">{ownText}</Link>}
    </div>
  );
}

function Reviews({
  uid, list, stats, seesAll, isAdmin, onRate, rated,
}: {
  uid: string; list: TeacherRating[]; stats: RatingStats; seesAll: boolean; isAdmin: boolean; onRate?: () => void; rated: boolean;
}) {
  if (stats.count === 0) {
    return (
      <div>
        <Empty icon={faStar} text="لا تقييمات بعد. يقيّم الأستاذ من حضر معه عشر دقائق على الأقلّ." />
        {onRate && <p className="-mt-6 text-center"><button type="button" onClick={onRate} className="min-h-[44px] px-4 text-sm font-bold text-primary hover:underline">قيّم الأستاذ</button></p>}
      </div>
    );
  }
  const open = stats.visible || seesAll;
  const comments = open ? list.filter((r) => r.comment?.trim()) : [];

  async function removeRating(r: TeacherRating) {
    if (!window.confirm(`حذف تقييم ${r.studentName} نهائيّاً؟`)) return;
    try { await adminDeleteRating(uid, r.studentUid); toast.success("حُذف التقييم."); }
    catch { toast.error("تعذّر حذف التقييم."); }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-5 rounded-2xl border border-border bg-surface p-5">
        <div className="shrink-0 text-center">
          <p className="font-display text-4xl font-extrabold leading-none tabular-nums text-text-primary">{open ? stats.avg.toFixed(1) : "—"}</p>
          <Stars value={open ? stats.avg : 0} className="mt-2.5" />
          <p className="mt-1.5 text-xs text-text-muted">{ratingsLabel(stats.count)}</p>
        </div>
        {open ? (
          <div className="min-w-0 flex-1 space-y-1.5 border-s border-border ps-5">
            {[5, 4, 3, 2, 1].map((n) => (
              <div key={n} className="flex items-center gap-2 text-xs tabular-nums text-text-muted">
                <span className="w-2 text-center">{n}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border/70">
                  <span className="block h-full rounded-full bg-amber-500" style={{ width: `${((stats.breakdown[n] ?? 0) / stats.count) * 100}%` }} />
                </span>
                <span className="w-4 text-center">{stats.breakdown[n] ?? 0}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="min-w-0 flex-1 border-s border-border ps-5 text-sm leading-relaxed text-text-muted">
            يظهر المعدّل والآراء عند {MIN_RATINGS_TO_SHOW} تقييمات، حتى لا يُحكم على الأستاذ من رأي أو رأيين.
          </p>
        )}
      </div>
      {seesAll && !stats.visible && (
        <p className="flex items-center gap-2 px-1 text-xs text-text-muted">
          <FontAwesomeIcon icon={faShieldHalved} className="h-3 w-3" /> لا يرى التلاميذ المعدّل قبل {MIN_RATINGS_TO_SHOW} تقييمات.
        </p>
      )}
      {onRate && !rated && (
        <button type="button" onClick={onRate} className="min-h-[46px] w-full rounded-full border border-border bg-surface text-sm font-bold text-primary transition hover:bg-primary/5">
          أضف تقييمك
        </button>
      )}
      {comments.map((r) => (
        <article key={r.studentUid} className="rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center gap-2.5">
            <UserAvatar name={r.studentName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-text-primary">{r.studentName}</p>
              <p className="text-xs text-text-muted">{dayLabel(r.updatedAt ?? r.at)}</p>
            </div>
            <Stars value={r.stars} />
            {isAdmin && (
              <button type="button" onClick={() => removeRating(r)} aria-label={`حذف تقييم ${r.studentName}`} className="-me-1 grid h-10 w-10 place-items-center rounded-full text-text-muted transition hover:bg-danger/10 hover:text-danger">
                <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p dir="auto" className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-text-primary">{r.comment}</p>
        </article>
      ))}
    </div>
  );
}

function AdminNote({ uid, works }: { uid: string; works: number }) {
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState("");
  useEffect(() => {
    get(ref(rtdb, `userPrivate/${uid}/email`)).then((v) => setEmail(v.val() ?? "")).catch(() => {});
  }, [uid]);
  return (
    <section className="mt-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 px-5 py-4 text-sm">
      <h2 className="flex items-center gap-2 font-display font-extrabold text-primary">
        <FontAwesomeIcon icon={faShieldHalved} className="h-3.5 w-3.5" /> للإدارة وحدها
      </h2>
      <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-text-muted sm:grid-cols-2">
        {email && <div className="flex min-w-0 gap-2"><dt>البريد</dt><dd dir="ltr" className="min-w-0 select-all truncate font-bold text-text-primary">{email}</dd></div>}
        <div className="flex gap-2"><dt>دورات غير منشورة</dt><dd className="font-bold tabular-nums text-text-primary">{works}</dd></div>
      </dl>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(uid).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {})}
        className="mt-1 inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-primary hover:underline"
      >
        {copied && <FontAwesomeIcon icon={faCircleCheck} className="h-3 w-3" />}
        {copied ? "نُسخ المعرّف" : "نسخ معرّف الحساب للبحث عنه في اللوحة"}
      </button>
    </section>
  );
}
