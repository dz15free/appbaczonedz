"use client";

import { useEffect, useState } from "react";
import { listenBroadcasts, isBroadcastId, markBroadcastRead } from "@/features/notifications/broadcast";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell, faUserPlus, faUserCheck, faMessage, faCheckDouble, faBellSlash,
  faComment, faReply, faArrowUp, faAt, faUsers, faCalendarCheck, faBookOpen,
  faCartShopping, faStar, faBullseye, faGraduationCap, faBullhorn, faHeadset,
  faCreditCard,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { AppShell } from "@/components/app-shell";
import { isPushSupported, subscribePush, unsubscribePush } from "@/lib/push";
import { InstallAppButton } from "@/components/pwa/install-prompt";
import { installMode, isStandalone } from "@/features/pwa/install";
import {
  listenNotifications,
  markNotificationsRead,
  clearNotifications,
  type AppNotification,
} from "@/features/community/social";
import { loginHrefFor } from "@/features/auth/use-require-auth";
import { notifMeta, notifLink, NOTIF_GROUPS, type NotifIcon, type NotifTone } from "@/features/notifications/registry";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { useProfile } from "@/features/auth/use-profile";
import { ENDED_TYPE, dayKey, knownSubject, whenText } from "@/features/rooms/lesson-notice";
import "@/features/notifications/lesson.css";

/* 🐛 كانت الأيقونة ثلاثة `if` وما بقي جرس عامّ — فلا يعرف التلميذ صنف
   الاشعار قبل قراءته. الآن كل نوع أيقونته ونبرته من السجلّ الموحّد.
   والترجمة إلى FontAwesome تبقى **هنا** فقط، فلا يجرّ السجلّ مكتبة
   أيقونات معه ويبقى صالحاً للخادم. */
const ICONS: Record<NotifIcon, typeof faBell> = {
  userPlus: faUserPlus, userCheck: faUserCheck, message: faMessage,
  comment: faComment, reply: faReply, upvote: faArrowUp, at: faAt,
  room: faUsers, calendar: faCalendarCheck, course: faBookOpen,
  cart: faCartShopping, star: faStar, target: faBullseye,
  graduation: faGraduationCap, megaphone: faBullhorn, support: faHeadset,
  payment: faCreditCard, bell: faBell,
};

const TONES: Record<NotifTone, string> = {
  primary: "bg-primary/10 text-primary",
  green: "bg-emerald-500/10 text-emerald-600",
  amber: "bg-amber-500/10 text-amber-600",
  red: "bg-red-500/10 text-red-600",
  violet: "bg-violet-500/10 text-violet-600",
  muted: "bg-text-muted/10 text-text-muted",
};

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "الآن";
  if (s < 3600) return `${Math.floor(s / 60)} د`;
  if (s < 86400) return `${Math.floor(s / 3600)} س`;
  return `${Math.floor(s / 86400)} يوم`;
}

function dayLabel(ts: number) {
  const now = Date.now();
  if (dayKey(ts) === dayKey(now)) return "اليوم";
  if (dayKey(ts) === dayKey(now - 86400_000)) return "أمس";
  return now - ts < 7 * 86400_000 ? "هذا الأسبوع" : "أقدم";
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const role = useProfile(user?.uid)?.role;
  const [items, setItems] = useState<AppNotification[]>([]);
  /* البثّ الجماعي (@all) يُقرأ من مصدر مستقلّ ويُدمج مع الإشعارات
     الشخصية — سجلّ واحد للجميع بدل إشعار لكل مستخدم. */
  const [casts, setCasts] = useState<AppNotification[]>([]);
  const [pushPerm, setPushPerm] = useState<"granted" | "denied" | "default" | "na">("na");
  const [pushBusy, setPushBusy] = useState(false);
  /* آيفون في Safari: الإشعارات تعمل في التطبيق المثبّت وحده (iOS 16.4+) */
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(loginHrefFor(window.location.pathname, window.location.search));
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const unsub = listenNotifications(user.uid, setItems);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    // نطاقات المستخدم تُضاف لاحقاً؛ بثّ الموقع يصل للجميع الآن
    const unsub = listenBroadcasts(user.uid, [], setCasts, role);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, role]);

  /* الدمج والترتيب في مكان واحد: الأحدث أوّلاً بغضّ النظر عن مصدره،
     فلا يشعر المستخدم بوجود قائمتين. */
  const merged = [...items, ...casts].sort((a, b) => b.createdAt - a.createdAt);
  const clearableCount = items.filter((n) => !n.persistent).length;

  /* الصفحة تعلّم كلّ شيء مقروءاً حالما تُفتح، فكان الجديد يختلط بالقديم
     في لحظة. نحفظ ما كان جديداً عند الفتح ليبقى مميَّزاً أمام القارئ. */
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState("all");
  useEffect(() => {
    const now = merged.filter((n) => !n.read).map((n) => n.id);
    if (now.length) setFresh((old) => (now.every((id) => old.has(id)) ? old : new Set([...old, ...now])));
  }, [items, casts]);

  const tabs = [
    { id: "all", label: "الكلّ", n: 0 },
    { id: "new", label: "جديدة", n: merged.filter((n) => fresh.has(n.id)).length },
    ...NOTIF_GROUPS.filter((g) => merged.some((n) => g.types.includes(n.type))).map((g) => ({ id: g.id, label: g.label, n: 0 })),
  ];
  const picked = merged.filter((n) => tab === "all" || (tab === "new" ? fresh.has(n.id) : NOTIF_GROUPS.find((g) => g.id === tab)?.types.includes(n.type)));
  const liveNow = picked.filter((n) => n.type === "room_live" && n.lesson);
  const shown = picked.filter((n) => !liveNow.includes(n));
  const days: [string, AppNotification[]][] = [];
  for (const n of shown) {
    const day = dayLabel(n.createdAt);
    const last = days[days.length - 1];
    if (last?.[0] === day) last[1].push(n); else days.push([day, [n]]);
  }

  useEffect(() => {
    if (!user || merged.length === 0) return;
    const unread = merged.filter((n) => !n.read && !n.persistent).map((n) => n.id);
    // البثّ يُعلَّم عند القارئ لا في السجلّ العامّ (لا صلاحية كتابة فيه)
    const own = unread.filter((id) => !isBroadcastId(id));
    if (own.length) markNotificationsRead(user.uid, own);
    for (const id of unread.filter(isBroadcastId)) void markBroadcastRead(user.uid, id);
  }, [user, merged.length]);

  useEffect(() => {
    if (!isPushSupported()) {
      setPushPerm("na");
      const m = installMode();
      setIosNeedsInstall(!isStandalone() && (m === "ios-safari" || m === "ios-other"));
      return;
    }
    setPushPerm(Notification.permission as any);
  }, []);

  async function enablePush() {
    if (!user) return;
    setPushBusy(true);
    const ok = await subscribePush(user.uid);
    setPushPerm(ok ? "granted" : Notification.permission as any);
    setPushBusy(false);
  }
  async function disablePush() {
    if (!user) return;
    setPushBusy(true);
    await unsubscribePush(user.uid);
    setPushPerm("default");
    setPushBusy(false);
  }

  if (loading || !user) return <div className="p-10 text-center text-text-muted">جارٍ التحميل...</div>;

  return (
    <AppShell>
      <section className="mx-auto max-w-2xl px-4 py-4">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="font-display text-2xl font-extrabold">الإشعارات</h1>
          {clearableCount > 0 && (
            <button onClick={() => clearNotifications(user.uid)} className="flex items-center gap-1.5 text-sm text-text-muted hover:text-danger">
              <FontAwesomeIcon icon={faCheckDouble} className="h-4 w-4" /> مسح الكلّ
            </button>
          )}
        </div>

        {/* بطاقة إشعارات المتصفّح */}
        {iosNeedsInstall && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={faBellSlash} className="h-5 w-5 shrink-0 text-primary" />
              <span className="text-sm font-semibold">على آيفون تعمل الإشعارات بعد تثبيت التطبيق على الشاشة الرئيسية</span>
            </div>
            <InstallAppButton className="shrink-0 rounded-md bg-gradient-primary px-3 py-1.5 text-xs font-bold text-white">
              كيف؟
            </InstallAppButton>
          </div>
        )}

        {pushPerm !== "na" && (
          <div className={`mb-4 flex items-center justify-between rounded-xl border p-3 ${pushPerm === "granted" ? "border-secondary/30 bg-secondary/5" : "border-primary/30 bg-primary/5"}`}>
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={pushPerm === "granted" ? faBell : faBellSlash} className={`h-5 w-5 ${pushPerm === "granted" ? "text-secondary" : "text-primary"}`} />
              <span className="text-sm font-semibold">
                {pushPerm === "granted" ? "إشعارات المتصفّح مفعّلة" : "فعّل الإشعارات لتصلك تنبيهات حتى حين تكون خارج التطبيق"}
              </span>
            </div>
            {pushPerm === "granted" ? (
              <button onClick={disablePush} disabled={pushBusy} className="rounded-md px-3 py-1.5 text-xs text-danger hover:bg-danger/10 disabled:opacity-50">
                إيقاف
              </button>
            ) : pushPerm !== "denied" ? (
              <button onClick={enablePush} disabled={pushBusy} className="rounded-md bg-gradient-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                {pushBusy ? "..." : "تفعيل"}
              </button>
            ) : (
              <span className="text-xs text-text-muted">محظور في المتصفّح</span>
            )}
          </div>
        )}

        {merged.length > 0 && (
          <div className="bz-nt-tabs" role="group" aria-label="تصفية الإشعارات">
            {tabs.map((t) => (
              <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
                {t.label}{t.n > 0 && <b>{t.n}</b>}
              </button>
            ))}
          </div>
        )}

        {liveNow.map((n) => <LiveRow key={n.id} n={n} />)}

        {shown.length === 0 && liveNow.length === 0 ? (
          <div className="grid place-items-center py-20 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-primary/10 text-primary"><FontAwesomeIcon icon={faBell} className="h-8 w-8" /></span>
            <p className="mt-4 font-bold">{merged.length ? "لا شيء هنا" : "لا إشعارات بعد"}</p>
            <p className="mt-1 text-sm text-text-muted">{merged.length ? "اختر «الكلّ» لترى بقيّة إشعاراتك." : "حين يفتح أستاذ حصّة أو يردّ عليك زميل، تجده هنا."}</p>
          </div>
        ) : days.map(([day, list]) => (
          <div key={day}>
            <h2 className="bz-nt-day">{day}</h2>
            <div className="bz-nt-list">{list.map((n) => <Row key={n.id} n={n} fresh={fresh.has(n.id)} />)}</div>
          </div>
        ))}
      </section>
    </AppShell>
  );
}

/* كلّ إشعار قابل للنقر: `notifLink` تضمن وجهة دائماً */
function Row({ n, fresh }: { n: AppNotification; fresh: boolean }) {
  const meta = notifMeta(n.type);
  const l = n.lesson;
  return (
    <Link href={notifLink(n)} className="bz-nt" data-new={fresh || n.persistent || undefined}>
      {l ? (
        <span className="bz-lesson-face"><LiveAvatar uid={l.teacherUid} name={l.teacher} size="md" className="h-[46px] w-[46px]" /><em><FontAwesomeIcon icon={ICONS[meta.icon]} /></em></span>
      ) : (
        <span className={`bz-nt-ic ${TONES[meta.tone]}`}><FontAwesomeIcon icon={ICONS[meta.icon]} /></span>
      )}
      <div className="bz-nt-say">
        <p>{l && n.type === ENDED_TYPE ? <>انتهت حصّة <b>{l.teacher}</b>{knownSubject(l.subject) ? ` في ${knownSubject(l.subject)!.name}` : ""}</> : l ? <><b>{l.teacher}</b> {n.type === "room_live" ? "مباشر الآن" : "برمج حصّة"}{knownSubject(l.subject) ? ` في ${knownSubject(l.subject)!.name}` : ""}{l.startsAt ? ` · ${whenText(l.startsAt, Date.now())}` : ""}</> : n.text}</p>
        <small>{meta.label} · {timeAgo(n.createdAt)}{n.persistent ? " · يبقى حتى التأكيد" : ""}</small>
      </div>
    </Link>
  );
}

function LiveRow({ n }: { n: AppNotification }) {
  const l = n.lesson!;
  const subject = knownSubject(l.subject)?.name;
  return (
    <Link href={notifLink(n)} className="bz-nt-live">
      <span className="bz-lesson-face"><LiveAvatar uid={l.teacherUid} name={l.teacher} size="md" className="h-12 w-12" /><i>مباشر</i></span>
      <div className="bz-lesson-say">
        <strong>{subject ? `أستاذ ${subject} مباشر الآن` : "أستاذ مباشر الآن"}</strong>
        <span>{l.teacher} · {timeAgo(n.createdAt)}</span>
      </div>
      <span className="bz-lesson-go grid place-items-center" style={{ background: "#FFC247", color: "#12163A" }}>دخول</span>
    </Link>
  );
}
