"use client";

import { ChargilyKeyCheck } from "@/features/paid/chargily-check";
import { PaySettings } from "@/features/paid/pay-settings";
import { moveEmails } from "@/features/auth/private-email";
import { authHeader } from "@/lib/firebase/auth-header";
import { useEffect, useState, useMemo, useRef } from "react";
import { SiteEditor } from "@/features/admin/site-editor";
import { listenExcluded, setLeaderboardExcluded, deleteUserData } from "@/features/admin/moderation";
import { AdminRecordings } from "@/features/admin/admin-recordings";
import { GuideEditor } from "@/features/admin/guide-editor";
import { SeoPanel } from "@/features/admin/seo-panel";
import { SubjectsEditor } from "@/features/admin/subjects-editor";
import { CurriculumEditor } from "@/features/admin/curriculum-editor";
import { useRouter } from "next/navigation";
import { ref, onValue, remove, query, orderByChild, limitToLast, get, update, set } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { listenUpcomingSessions, syncOwnerRole, type ScheduledSession } from "@/features/rooms/rooms";
import { plannedRooms } from "@/features/rooms/planned";
import { whenText } from "@/features/rooms/lesson-notice";
import { bzConfirm } from "@/components/ui/confirm";
import { toast } from "@/components/ui/toast";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShield, faFlag, faLayerGroup, faTrash, faChartBar,
  faCircleExclamation, faCheckCircle, faCalendarDays,
  faFloppyDisk, faLock, faLockOpen, faBullhorn, faPaperPlane,
  faMessage, faImage, faLink, faFont, faPalette, faWrench,
  faPlus, faXmark, faToggleOn, faToggleOff, faUsers,
  faDoorOpen, faEye, faBookOpen,
  faGlobe, faUpRightFromSquare, faGraduationCap, faFire, faMobileScreenButton,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { AppShell } from "@/components/app-shell";
import { useSiteSettings, saveSetting, saveSiteSettings, type FooterLink, type AdSlotConfig } from "@/features/settings/use-site-settings";
import { AD_PLACEMENTS } from "@/components/ui/ad-slot";
import { LEGAL_LINKS } from "@/features/settings/legal-links";
import { CardSales } from "@/features/paid/card-sales";
import { listenCommissionPct, setCommissionPct as setCommissionPctFn, listenAllCodes, deleteAccessCode, splitAmount, markSettled, ensureCodeLookups, type AccessCode } from "@/features/paid/paid-access";
import { migratePaidLibraryLinks } from "@/features/paid/library-private";
import { LandingEditor } from "@/features/admin/landing-editor";
import { WelcomeEditor } from "@/features/admin/welcome-editor";
import { createPost, deletePost, setPostLocked, type Post } from "@/features/community/social";
import { setSupportAccount, useSupportInfo, SUPPORT_DEFAULTS } from "@/features/support/admin-chat";
import { loginHrefFor } from "@/features/auth/use-require-auth";
import { AdminCourses } from "@/features/courses/admin-courses";
import { AdminStudyFeed } from "@/features/feed/admin-feed";
import { AdminMissions } from "@/features/daily/admin-missions";
import { BlogAdmin } from "@/features/blog/blog-admin";
import { SidebarEditor } from "@/features/admin/sidebar-editor";
import { AppConfigEditor } from "@/features/admin/app-config-editor";
import { PostPins } from "@/features/community/pin-actions";

interface Report {
  firebaseKey: string;
  kind: string;
  contentRef?: string;
  reporterId: string; reporterName: string;
  reason?: string; createdAt: number;
  contentPreview?: string;
}

interface AppUser {
  uid: string; name: string; email?: string;
  role?: string; points?: number; level?: number;
  banned?: boolean; createdAt?: number;
}

/* دور المستخدم — دالّة خالصة خارج المكوّن: لا تعتمد على حالة، ولا
   يجوز أن تقع بين الـhooks وبين استعمالها فيها. */
function roleOf(u: AppUser): "admin" | "teacher" | "student" {
  return u.role === "admin" ? "admin" : u.role === "teacher" ? "teacher" : "student";
}

interface ActiveRoom {
  id: string; name: string; ownerId: string; ownerName?: string;
  subject?: string; memberCount: number; isPaid?: boolean;
}

function timeAgo(ts: number) {
  const d = Math.floor((Date.now() - ts) / 86400000);
  return d === 0 ? "اليوم" : d === 1 ? "أمس" : `منذ ${d} يوم`;
}

/* حساب الدعم — يفتح الدردشة المباشرة مع الإدارة */
function SupportAccountCard() {
  const { user } = useAuth();
  const info = useSupportInfo();
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const isMe = info.adminUid === user?.uid;

  async function claim() {
    if (!user || busy) return;
    setBusy(true);
    try {
      await setSupportAccount(
        user.uid,
        SUPPORT_DEFAULTS.adminName,
        email.trim() || info.adminEmail || SUPPORT_DEFAULTS.adminEmail
      );
    } finally { setBusy(false); }
  }

  return (
    <div className="mb-3 rounded-xl border border-primary/25 bg-primary/5 p-3">
      <p className="text-xs font-bold text-text-primary">💬 حساب الدردشة المباشرة</p>
      <p className="mt-1 text-[11px] leading-relaxed text-text-muted">
        الحساب الذي تصله رسائل «تواصل مع الإدارة» ورسائل الدفع.
        دون ضبطه سيرى المستخدمون البريد الإلكتروني فقط.
      </p>
      <p className="mt-2 text-[11px] text-text-muted">
        الحالي: <span className="font-bold text-text-primary">{info.adminUid ? (isMe ? "أنت" : info.adminUid) : "غير مضبوط"}</span>
      </p>
      <input
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={info.adminEmail}
        dir="ltr"
        className="mt-2 h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs outline-none focus:border-primary"
      />
      <button
        onClick={claim}
        disabled={busy || isMe}
        className="mt-2 w-full rounded-lg bg-gradient-primary py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        {isMe ? "أنت جهة الدعم ✓" : busy ? "..." : "اجعل هذا الحساب جهة الدعم"}
      </button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   حارس ميزانية البثّ — صوت الغرف ومشاركة الشاشة
   SFU وTURN يتقاسمان 1000 GB مجّانية شهرياً. عند 85٪ يرفض الخادم
   مشاركات الشاشة الجديدة (الصوت لا يتأثّر) — انظر api/realtime.
   ════════════════════════════════════════════════════════════ */
type RealtimeUsage = {
  configured: boolean; month: string; sfuGB: number | null; turnGB: number | null;
  usedGB: number; freeGB: number; stopAtGB: number; blocked: boolean; disabled: boolean; error?: string;
};
function RealtimeBudgetCard() {
  const [u, setU] = useState<RealtimeUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async (refresh = false) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/realtime/usage${refresh ? "?refresh=1" : ""}`, { cache: "no-store", headers: await authHeader() });
      if (r.ok) setU(await r.json());
    } finally { setBusy(false); }
  };
  useEffect(() => { void load(); }, []);
  const pct = u && u.freeGB ? Math.min(100, (u.usedGB / u.freeGB) * 100) : 0;
  const gb = (n: number | null) => (n === null ? "—" : `${n.toFixed(n < 10 ? 2 : 1)} GB`);
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">📺 مشاركة الشاشة والصوت — استهلاك الشهر</p>
        <button onClick={() => void load(true)} disabled={busy} className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-bold disabled:opacity-50">
          {busy ? "..." : "تحديث"}
        </button>
      </div>
      {!u ? (
        <p className="mt-2 text-xs text-text-muted">جارٍ القراءة…</p>
      ) : !u.configured ? (
        <p className="mt-2 text-[11px] leading-relaxed text-text-muted">
          العدّاد غير مفعّل بعد. ليعمل الحارس أضف في Cloudflare ← Workers ← baczonedz ← Settings ← Variables and Secrets
          سرّاً (Secret) باسم <b dir="ltr" className="mx-1">CLOUDFLARE_ANALYTICS_TOKEN</b>
          (رمز API بصلاحية Account Analytics: Read فقط — مجّاني). معرّف الحساب معروف مسبقاً. حتى ذلك الحين تبقى المشاركة بسقفها المنخفض
          (≈ 0.2 GB لكل مشاهد في الساعة)، ويمكن إيقافها كلّياً بـ<b dir="ltr" className="mx-1">SCREEN_SHARE_DISABLED=1</b>.
        </p>
      ) : (
        <>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-border">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: u.blocked ? "#E5484D" : pct > 60 ? "#F5A524" : "#2A27D8" }} />
          </div>
          <p className="mt-2 text-xs">
            <b>{gb(u.usedGB)}</b> من {u.freeGB} GB مجّانية ({u.month}) · يتوقّف الحارس عند {u.stopAtGB} GB
          </p>
          <p className="mt-1 text-[11px] text-text-muted">الخادم (SFU): {gb(u.sfuGB)} · العبور (TURN): {gb(u.turnGB)}</p>
          {u.error && <p className="mt-1 text-[11px] text-text-muted" dir="ltr">{u.error}</p>}
        </>
      )}
      {u && (u.disabled || u.blocked) && (
        <p className="mt-2 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">
          {u.disabled ? "مشاركة الشاشة موقوفة يدوياً (SCREEN_SHARE_DISABLED)." : "مشاركات الشاشة الجديدة متوقّفة حتى بداية الشهر — لا مصاريف إضافية."}
        </p>
      )}
    </div>
  );
}

/* تقييمات التلاميذ لا تُعرض في لوحة الإدارة. تبقى البيانات ومكوّن الأستاذ
   محفوظين لعرض الملخّص داخل مساحة الأستاذ فقط. */

const TABS = [
  { id: "overview",  label: "إحصائيات",  icon: faChartBar },
  { id: "identity",  label: "الهوية",     icon: faImage },
  { id: "landing",   label: "الرئيسية (قبل الدخول)", icon: faFont },
  { id: "welcome",   label: "مرحباً بعودتك", icon: faFont },
  { id: "blog",      label: "المقالات",   icon: faFont },
  { id: "footer",    label: "الفوتر",     icon: faLink },
  { id: "control",   label: "التحكّم",    icon: faWrench },
  { id: "ads",       label: "الإعلانات",  icon: faBullhorn },
  { id: "app",       label: "تطبيق الهاتف", icon: faMobileScreenButton },
  { id: "sidebar",   label: "Sidebar",     icon: faWrench },
  { id: "users",     label: "المستخدمون", icon: faUsers },
  { id: "rooms",     label: "الغرف",      icon: faDoorOpen },
  { id: "library",   label: "المكتبة",    icon: faBookOpen },
  { id: "courses",   label: "إدارة الدورات", icon: faGraduationCap },
  { id: "studyfeed", label: "مساحة الدراسة", icon: faGraduationCap },
  { id: "missions",  label: "مهامّ اليوم",   icon: faFire },
  { id: "curriculum", label: "المنهج",   icon: faBookOpen },
  { id: "subjects",  label: "المواد",    icon: faBookOpen },
  { id: "guide",     label: "دليل التخصّصات", icon: faBookOpen },
  { id: "site",      label: "القائمة والصفحات", icon: faBookOpen },
  { id: "seo",       label: "الأرشفة والسيو", icon: faLink },
  { id: "posts",     label: "المنشورات",  icon: faMessage },
  { id: "reports",   label: "البلاغات",   icon: faFlag },
] as const;

type Tab = (typeof TABS)[number]["id"];

function Card({ icon, title, hint, children }: { icon: any; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
          <FontAwesomeIcon icon={icon} className="h-4 w-4" />
        </span>
        <div>
          <p className="font-bold text-sm">{title}</p>
          {hint && <p className="text-xs text-text-muted">{hint}</p>}
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function SaveBtn({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
    <button onClick={onClick} disabled={loading}
      className="flex items-center gap-2 rounded-md bg-gradient-primary px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
      <FontAwesomeIcon icon={faFloppyDisk} className="h-3.5 w-3.5" />
      {loading ? "جارٍ الحفظ..." : "حفظ التغييرات"}
    </button>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const profile = useProfile(user?.uid);
  const { settings, loaded: settingsLoaded } = useSiteSettings();
  /* الحقول تُملأ من الإعدادات مرّة واحدة عند وصولها. كانت تُعاد مع كلّ
     تغيير، فحفظ بطاقة واحدة يمحو ما كُتب ولم يُحفظ في البطاقات الأخرى. */
  const fieldsSynced = useRef(false);

  const [reports, setReports] = useState<Report[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [payMode, setPayMode] = useState<"test" | "live">("test");

  // وضع بوابة الدفع — يُقرأ حيّاً فتتبدّل الأزرار فور التغيير
  useEffect(() => {
    const unsub = onValue(ref(rtdb, "settings/chargilyMode"), (snap) => {
      setPayMode(snap.val() === "live" ? "live" : "test");
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  // المستبعدون من الترتيب — يُقرأ في تبويب المستخدمين
  useEffect(() => {
    const unsub = listenExcluded(setExcluded);
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  const [posts, setPosts] = useState<Post[]>([]);
  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [activeRooms, setActiveRooms] = useState<ActiveRoom[]>([]);
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [wiping, setWiping] = useState(false);
  const [libraryEntries, setLibraryEntries] = useState<any[]>([]);
  const [stats, setStats] = useState({ users: 0, groups: 0, posts: 0, rooms: 0, library: 0 });
  const [tab, setTab] = useState<Tab>("overview");

  /* رابط الإشعار يفتح التبويب المقصود مباشرة (?tab=courses).
     بلا هذا يصل الأدمن إلى «إحصائيات» ويبحث عن الدورة بنفسه. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const want = new URLSearchParams(window.location.search).get("tab");
    if (want && TABS.some((t) => t.id === want)) setTab(want as Tab);
  }, []);
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "admin" | "teacher" | "student" | "banned">("all");
  /* عرض تدريجي: `slice(0, 50)` وحده كان يقطع ٩٧ مستخدماً من ١٤٧ بلا
     أيّ إشارة — فيظنّ الأدمن أنّ القائمة كاملة ويبحث عمّن لا يجده. */
  const [userLimit, setUserLimit] = useState(50);

  // Identity
  const [logoUrl, setLogoUrl] = useState("");
  const [faviconUrl, setFaviconUrl] = useState("");
  const [siteName, setSiteName] = useState("");
  const [accentColor, setAccentColor] = useState("#4f46e5");
  const [bannerText, setBannerText] = useState("");
  const [bannerActive, setBannerActive] = useState(false);
  // Footer
  const [footerText, setFooterText] = useState("");
  const [footerLinks, setFooterLinks] = useState<FooterLink[]>([]);
  // Control
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMsg, setMaintenanceMsg] = useState("");
  const [bacDate, setBacDate] = useState("");
  const [resultsDate, setResultsDate] = useState("");
  const [examNote, setExamNote] = useState("");
  const [resultsNote, setResultsNote] = useState("");
  const [telegramUrl, setTelegramUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [averageCalcUrl, setAverageCalcUrl] = useState("");
  const [pastExamsUrl, setPastExamsUrl] = useState("");
  const [paymentUrl, setPaymentUrl] = useState("");
  const [weightedCalcUrl, setWeightedCalcUrl] = useState("");
  const [adsDraft, setAdsDraft] = useState<Record<string, AdSlotConfig>>({});
  const [adsEmail, setAdsEmail] = useState("");
  const [adsWhatsapp, setAdsWhatsapp] = useState("");
  const [advertiseEnabled, setAdvertiseEnabled] = useState(true);
  const [sidebarArticlesEnabled, setSidebarArticlesEnabled] = useState(true);
  const [sidebarArticlesMode, setSidebarArticlesMode] = useState<"latest" | "label">("latest");
  const [sidebarArticlesLabel, setSidebarArticlesLabel] = useState("");
  const [sidebarArticlesLimit, setSidebarArticlesLimit] = useState("4");
  const [commissionPct, setCommissionPct] = useState("10");
  const [allowReg, setAllowReg] = useState(true);
  // Posts
  const [announceText, setAnnounceText] = useState("");

  useEffect(() => {
    if (!loading && !user) { router.replace(loginHrefFor(window.location.pathname, window.location.search)); return; }
    if (!loading && profile && profile.role !== "admin") router.replace("/home");
  }, [loading, user, profile, router]);

  // عمولة الموقع + سجلّ الأكواد المالي
  const [codes, setCodes] = useState<AccessCode[]>([]);
  useEffect(() => {
    const unsub = listenCommissionPct((p) => setCommissionPct(String(p)));
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);
  useEffect(() => {
    /* 🔒 مرّة في الجلسة: فهرس الأكواد القديمة ونقل روابط الملخّصات
       المدفوعة إلى العقدة المحميّة. تعيد المحاولة بأمان ولا تكرّر شيئاً. */
    let migrated = false;
    const unsub = listenAllCodes((all) => {
      setCodes(all);
      if (!migrated) { migrated = true; void ensureCodeLookups(all); void migratePaidLibraryLinks(); }
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  useEffect(() => {
    if (!settingsLoaded || fieldsSynced.current) return;
    fieldsSynced.current = true;
    setLogoUrl(settings.logoUrl ?? "");
    setFaviconUrl(settings.faviconUrl ?? "");
    setSiteName(settings.siteName ?? "BacZoneDZ");
    setAccentColor(settings.accentColor ?? "#4f46e5");
    setFooterText(settings.footerText ?? "");
    setFooterLinks(settings.footerLinks ?? []);
    setMaintenanceMode(!!settings.maintenanceMode);
    setMaintenanceMsg(settings.maintenanceMsg ?? "");
    setBannerText(settings.siteBanner?.text ?? "");
    setBannerActive(!!settings.siteBanner?.active);
    setBacDate(settings.bacExamDate ?? "");
    setResultsDate(settings.bacResultsDate ?? "");
    setExamNote(settings.bacExamNote ?? "");
    setResultsNote(settings.bacResultsNote ?? "");
    setTelegramUrl(settings.telegramUrl ?? "");
    setInstagramUrl(settings.instagramUrl ?? "");
    setFacebookUrl(settings.facebookUrl ?? "");
    setAverageCalcUrl(settings.averageCalcUrl ?? "");
    setPastExamsUrl(settings.pastExamsUrl ?? "");
    setPaymentUrl(settings.paymentUrl ?? "");
    setWeightedCalcUrl(settings.weightedCalcUrl ?? "");
    setAdsDraft(settings.ads ?? {});
    setAdsEmail(settings.adsEmail ?? "");
    setAdsWhatsapp(settings.adsWhatsapp ?? "");
    setAdvertiseEnabled(settings.advertiseEnabled !== false);
    setSidebarArticlesEnabled(settings.sidebarArticles?.enabled !== false);
    setSidebarArticlesMode(settings.sidebarArticles?.mode === "label" ? "label" : "latest");
    setSidebarArticlesLabel(settings.sidebarArticles?.label ?? "");
    setSidebarArticlesLimit(String(settings.sidebarArticles?.limit ?? 4));
    setAllowReg(settings.allowRegistration !== false);
  }, [settings, settingsLoaded]);

  // Reports
  useEffect(() => {
    if (!user || profile?.role !== "admin") return;
    const unsub = onValue(query(ref(rtdb, "reports"), limitToLast(100)), async (snap) => {
      const val = snap.val() ?? {};
      const list = Object.entries(val).map(([key, r]: [string, any]) => ({ firebaseKey: key, ...r })) as Report[];
      list.sort((a, b) => b.createdAt - a.createdAt);
      const withContent = await Promise.all(list.map(async (r) => {
        try {
          const cid = r.contentRef;
          if (!cid) return r;
          /* 🐛 كان الإثراء يفترض أنّ كل بلاغ محتوى مجتمع، فيقرأ مسار
             تعليق غير موجود لبلاغ رابط **ويدهس المعاينة التي أرسلها
             المُبلِّغ بسلسلة فارغة** — فيصل الأدمن بلاغاً بلا هويّة.
             بلاغ الرابط يحمل معاينته معه، فنتركها كما هي. */
          /* ردّ الخبّاشة في محادثة التلميذ الخاصّة: البلاغ يحمل نسخة الردّ (ولا يُقرأ حساب التلميذ) */
          if (r.kind === "broken-link" || r.kind === "ai" || r.kind === "user") return r;
          const path = r.kind === "post" ? `community/posts/${cid}/text` : `community/comments/${cid}/text`;
          const s2 = await get(ref(rtdb, path));
          return { ...r, contentPreview: (s2.val() as string) ?? r.contentPreview ?? "" };
        } catch { return r; }
      }));
      setReports(withContent);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, profile]);

  // Stats
  useEffect(() => {
    if (!user || profile?.role !== "admin") return;
    get(ref(rtdb, "users")).then((s) => setStats((st) => ({ ...st, users: Object.keys(s.val() ?? {}).length })));
    get(ref(rtdb, "groups")).then((s) => setStats((st) => ({ ...st, groups: Object.keys(s.val() ?? {}).length })));
    get(query(ref(rtdb, "community/posts"), limitToLast(999))).then((s) => setStats((st) => ({ ...st, posts: Object.keys(s.val() ?? {}).length })));
    get(ref(rtdb, "roomsPublic")).then((s) => setStats((st) => ({ ...st, rooms: Object.keys(s.val() ?? {}).length })));
    get(ref(rtdb, "library")).then((s) => setStats((st) => ({ ...st, library: Object.keys(s.val() ?? {}).length })));
  }, [user, profile]);

  // Users tab
  useEffect(() => {
    if (!user || profile?.role !== "admin" || tab !== "users") return;
    /* البريد في عقدة خاصّة بالإدارة (private-email.ts). ومن بقي بريده في
       `users` — تسجيل من إصدار تطبيق قديم — يُنقل هنا مرّة واحدة. */
    let users: Record<string, any> = {};
    let emails: Record<string, { email?: string }> = {};
    let moving = false;
    const show = () => {
      const list = Object.entries(users).map(([uid, u]) => ({ uid, ...u, email: emails[uid]?.email ?? u?.email })) as AppUser[];
      list.sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
      setAppUsers(list);
    };
    const unsub = onValue(ref(rtdb, "users"), (snap) => {
      users = snap.val() ?? {};
      show();
      if (moving) return;
      moving = true;
      moveEmails(users).catch(() => {}).finally(() => { moving = false; });
    });
    const unsubEmails = onValue(ref(rtdb, "userPrivate"), (snap) => { emails = snap.val() ?? {}; show(); }, () => {});
    return () => {
      if (typeof unsub === "function") unsub();
      if (typeof unsubEmails === "function") unsubEmails();
    };
  }, [user, profile, tab]);

  // Active rooms tab
  useEffect(() => {
    if (!user || profile?.role !== "admin" || tab !== "rooms") return;
    // Rooms list from /rooms
    const unsub = onValue(ref(rtdb, "roomsPublic"), (snap) => {
      const val = snap.val() ?? {};
      const list = Object.entries(val).map(([id, r]: [string, any]) => ({
        id, name: r.name ?? id, ownerId: r.ownerId ?? "", ownerName: r.ownerName,
        subject: r.subject, memberCount: 0, isPaid: r.isPaid === true,
      })) as ActiveRoom[];
      setActiveRooms(list);
    });
    const offSessions = listenUpcomingSessions(setSessions);
    return () => { for (const off of [unsub, offSessions]) if (typeof off === "function") off(); };
  }, [user, profile, tab]);

  // Library tab
  useEffect(() => {
    if (!user || profile?.role !== "admin" || tab !== "library") return;
    const unsub = onValue(query(ref(rtdb, "library"), orderByChild("createdAt"), limitToLast(100)), (snap) => {
      const val = snap.val() ?? {};
      const list = Object.entries(val).map(([id, e]: [string, any]) => ({ id, ...e }));
      list.sort((a: any, b: any) => b.createdAt - a.createdAt);
      setLibraryEntries(list);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, profile, tab]);

  // Posts tab
  useEffect(() => {
    if (!user || profile?.role !== "admin" || tab !== "posts") return;
    const unsub = onValue(query(ref(rtdb, "community/posts"), orderByChild("createdAt"), limitToLast(40)), (snap) => {
      const val = snap.val() ?? {};
      const list = Object.entries(val).map(([id, p]: [string, any]) => ({ id, ...p, myVote: 0, score: p.score ?? 0 })) as Post[];
      list.sort((a, b) => b.createdAt - a.createdAt);
      setPosts(list);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, profile, tab]);

  /* ⚠️ هذه الـhooks **قبل** الخروج المبكّر أدناه لا بعده.
     قاعدة React: تُستدعى كلّها بالترتيب نفسه في كل رسمة. ووضعها بعد
     `return` مشروط يجعلها تُستدعى في رسمة وتُهمَل في أخرى، فتنهار
     مطابقة الترتيب — وهو ما أوقف البناء بـ`rules-of-hooks`. */
  useEffect(() => { setUserLimit(50); }, [userSearch, userFilter]);

  const userCounts = useMemo(() => {
    const c = { all: appUsers.length, admin: 0, teacher: 0, student: 0, banned: 0 };
    for (const u of appUsers) {
      c[roleOf(u)]++;
      if (u.banned) c.banned++;
    }
    return c;
  }, [appUsers]);

  if (loading || !user || !profile) return <div className="p-10 text-center text-text-muted">جارٍ التحميل...</div>;
  if (profile.role !== "admin") return null;

  async function save(key: string, fn: () => Promise<void>) {
    setSaving((s) => ({ ...s, [key]: true }));
    try { await fn(); } finally { setSaving((s) => ({ ...s, [key]: false })); }
  }

  // رفع صورة من الجهاز وتحويلها إلى base64 (للشعار/الأيقونة)
  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>, setUrl: (v: string) => void) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 500 * 1024) {
      alert("حجم الصورة كبير. الرجاء اختيار صورة أصغر من 500 كيلوبايت.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setUrl(reader.result as string);
    reader.readAsDataURL(file);
  }

  async function removePost(p: Post) {
    if (!confirm("حذف هذا المنشور نهائياً؟")) return;
    await deletePost(p);
    setPosts((l) => l.filter((x) => x.id !== p.id));
  }

  async function handleDeleteReportedContent(r: Report) {
    if (!r.contentRef) return;
    if (!confirm("حذف المحتوى المُبلَّغ عنه نهائياً؟ سيُحذف البلاغ تلقائياً.")) return;
    try {
      if (r.kind === "broken-link") {
        // بلاغ رابط: لا محتوى مجتمع لحذفه — نُغلق البلاغ وحده
        await remove(ref(rtdb, `reports/${r.firebaseKey}`));
        return;
      }
      if (r.kind === "post") {
        await deletePost({ id: r.contentRef });
      }
      await remove(ref(rtdb, `reports/${r.firebaseKey}`));
    } catch {
      alert("تعذّر الحذف.");
    }
  }
  async function toggleLock(p: Post) {
    await setPostLocked(p.id, !p.locked);
    setPosts((l) => l.map((x) => (x.id === p.id ? { ...x, locked: !p.locked } : x)));
  }
  async function setUserRole(uid: string, role: string | null) {
    await update(ref(rtdb, `users/${uid}`), { role: role ?? null });
    void syncOwnerRole(uid, role === "teacher" || role === "admin").catch(() => { /* تُصحَّح حين يفتح غرفته */ });
  }
  async function banUser(uid: string, ban: boolean) {
    /* `platformBan` هو ما يقرؤه الموقع والتطبيق لإخراج المحظور. كان الزرّ
       يكتب `banned` وحده، فيظهر «محظور» هنا ويبقى يستعمل المنصّة. */
    await update(ref(rtdb, `users/${uid}`), { banned: ban, platformBan: ban });
  }
  /* استبعاد من الترتيب: عقوبة خفيفة قابلة للتراجع — نقاط مضخّمة أو
     حساب تجريبي — لا تُلغي الحساب. */
  async function toggleLeaderboard(uid: string, excluded: boolean) {
    await setLeaderboardExcluded(uid, !excluded);
  }

  /* حذف نهائي: تأكيد مزدوج لأنّه لا رجعة فيه — كتابة الاسم شرط،
     فلا تُحذف حسابات بضغطة خاطئة. */
  async function purgeUser(uid: string, name: string) {
    const typed = prompt(
      `حذف «${name}» نهائياً؟\n\nسيُمسح: حسابه · بطاقاته · تقدّمه · مهامّه · إشعاراته · أصدقاؤه.\n` +
      `لا يمكن التراجع.\n\nاكتب اسمه للتأكيد:`,
    );
    if (typed === null) return;
    if (typed.trim() !== name.trim()) { alert("الاسم غير مطابق — أُلغي الحذف."); return; }
    const r = await deleteUserData(uid);
    alert(
      `حُذفت بيانات المستخدم (${r.removed.length} مسار).` +
      (r.failed.length ? `\nتعذّر حذف: ${r.failed.join(", ")}` : "") +
      `\n\n⚠️ حساب الدخول نفسه يُحذف من Firebase Console ← Authentication، ` +
      `فلا يمكن حذفه من المتصفّح لأسباب أمنية.`,
    );
  }

  async function adminRoomAction(roomId: string, action: "close" | "delete" | "delete-all") {
    if (!user) throw new Error("انتهت جلسة الدخول.");
    const idToken = await user.getIdToken();
    const response = await fetch("/api/admin/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, roomId, action }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "تعذّر تنفيذ الإجراء.");
    return data as { deleted?: number; kept?: number };
  }

  const planned = plannedRooms(sessions, Date.now());
  const deletable = activeRooms.filter((r) => !planned.has(r.id));
  async function deleteAllRooms() {
    const paid = deletable.filter((r) => r.isPaid).length;
    const kept = activeRooms.length - deletable.length;
    if (!(await bzConfirm({
      title: `حذف كلّ الغرف (${deletable.length})؟`, confirmLabel: "حذف الكلّ", danger: true,
      body: `${kept ? `تبقى الغرف المبرمجة (${kept}).` : "لا توجد غرف مبرمجة الآن."}${paid ? ` من المحذوفة ${paid} بمقابل: من اشتراها يفقد محتواها.` : ""} لا يمكن التراجع.`,
    }))) return;
    setWiping(true);
    try {
      const r = await adminRoomAction("", "delete-all");
      toast.success(`عدد الغرف المحذوفة: ${r.deleted ?? 0}`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "لم يكتمل الحذف. أعد المحاولة."); }
    setWiping(false);
  }

  async function closeRoom(roomId: string) {
    if (!confirm("هل تريد إغلاق هذه الغرفة؟")) return;
    try { await adminRoomAction(roomId, "close"); }
    catch (error) { alert(error instanceof Error ? error.message : "تعذّر إغلاق الغرفة."); }
  }
  async function deleteRoom(roomId: string) {
    if (!confirm("حذف الغرفة نهائياً من القائمة؟")) return;
    try {
      await adminRoomAction(roomId, "delete");
      setActiveRooms((items) => items.filter((item) => item.id !== roomId));
    } catch (error) { alert(error instanceof Error ? error.message : "تعذّر حذف الغرفة."); }
  }
  async function deleteLibraryEntry(id: string) {
    if (!confirm("حذف هذا المصدر؟")) return;
    await remove(ref(rtdb, `library/${id}`));
    await remove(ref(rtdb, `libraryPrivate/${id}`)).catch(() => {});
  }

  /* ════════════════════════════════════════════════════════════
     قائمة المستخدمين — تصنيف وفرز

     البحث وحده لا يكفي على ١٤٧ مستخدماً: الأدمن يبحث عادةً عن **فئة**
     لا عن شخص («من هم الأساتذة؟»، «من المحظور؟»)، والبحث بالاسم
     يفترض أنّه يعرف الاسم سلفاً.

     والفرز الافتراضي بالدور لا بالتسجيل: الأدمن أوّلاً ثمّ الأساتذة
     ثمّ التلاميذ — لأنّ الفئتين الأوليين قليلتان وعليهما أغلب العمل
     الإداري، فإبقاؤهما في الأعلى يوفّر تمريراً طويلاً. */
  const filteredUsers = appUsers.filter((u) =>
    (userFilter === "all"
      || (userFilter === "banned" ? !!u.banned : roleOf(u) === userFilter))
  ).filter((u) =>
    !userSearch || u.name?.includes(userSearch) || u.email?.includes(userSearch) || u.uid.includes(userSearch)
  ).sort((a, b) => {
    const rank = { admin: 0, teacher: 1, student: 2 } as const;
    return rank[roleOf(a)] - rank[roleOf(b)]
      || (b.points ?? 0) - (a.points ?? 0)
      || (a.name ?? "").localeCompare(b.name ?? "", "ar");
  });

  const statCards = [
    { label: "مستخدم", val: stats.users, icon: faUsers, c: "text-primary bg-primary/10" },
    { label: "غرفة محفوظة", val: stats.rooms, icon: faDoorOpen, c: "text-violet-500 bg-violet-500/10" },
    { label: "مجموعة", val: stats.groups, icon: faLayerGroup, c: "text-secondary bg-secondary/10" },
    { label: "منشور", val: stats.posts, icon: faMessage, c: "text-warning bg-warning/10" },
    { label: "مصدر في المكتبة", val: stats.library, icon: faBookOpen, c: "text-sky-500 bg-sky-500/10" },
    { label: "بلاغ نشط", val: reports.length, icon: faFlag, c: "text-danger bg-danger/10" },
  ];

  return (
    <AppShell>
      <section className="bz-v9-admin mx-auto max-w-3xl px-4 py-4">
        <div className="bz-v9-admin-head mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-primary text-white">
            <FontAwesomeIcon icon={faShield} className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-xl font-extrabold">لوحة إدارة BacZoneDZ</h1>
            <p className="text-xs text-text-muted">صلاحيات كاملة — للمؤسّس فقط</p>
          </div>
        </div>

        <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                tab === t.id ? "bg-gradient-primary text-white" : "border border-border text-text-muted hover:text-primary"
              }`}>
              <FontAwesomeIcon icon={t.icon} className="h-3 w-3" />
              {t.label}
              {t.id === "reports" && reports.length > 0 && (
                <span className={`rounded-full px-1.5 ${tab === t.id ? "bg-white/20" : "bg-danger/10 text-danger"}`}>{reports.length}</span>
              )}
            </button>
          ))}
        </div>

        {/* ════ إحصائيات ════ */}
        {tab === "studyfeed" && user && <AdminStudyFeed adminUid={user.uid} />}

        {tab === "missions" && user && <AdminMissions adminUid={user.uid} />}

        {/* مراجعة الدورات — التبويب الجديد داخل اللوحة نفسها */}
        {tab === "courses" && user && (
          <AdminCourses admin={{ uid: user.uid, name: profile?.name || user.displayName || "الإدارة" }} />
        )}

        {tab === "curriculum" && <CurriculumEditor />}

        {tab === "subjects" && <SubjectsEditor />}

        {tab === "guide" && <GuideEditor />}

        {tab === "site" && <SiteEditor />}

        {tab === "seo" && <SeoPanel />}

        {tab === "control" && <PaySettings />}
        {tab === "control" && (
          <div className="mb-4 rounded-2xl border border-border bg-surface p-4">
            <h3 className="mb-1 font-display text-base font-extrabold">بوابة الدفع Chargily</h3>
            <p className="mb-3 text-[11.5px] leading-relaxed text-text-muted">
              <b>تجريبي:</b> لا أموال حقيقية، لتجربة المسار كاملاً ببطاقات الاختبار.
              <br />
              <b>مباشر:</b> عمليات حقيقية تُخصم من بطاقات التلاميذ.
              <br />
              التبديل هنا يسري <b>فوراً</b> بلا إعادة نشر — لكن تأكّد أنّ المفتاح
              السرّي في Cloudflare يطابق الوضع (<span className="font-mono">test_sk_</span> أو
              <span className="font-mono"> live_sk_</span>)، وإلّا رفضت البوابة كل عملية.
            </p>
            <div className="flex flex-wrap gap-2">
              {(["test", "live"] as const).map((m) => (
                <button
                  key={m}
                  onClick={async () => {
                    if (m === "live" && !confirm(
                      "تحويل الدفع إلى الوضع المباشر؟\n\nستُخصم أموال حقيقية من التلاميذ.\n" +
                      "تأكّد أوّلاً أنّ CHARGILY_SECRET_KEY في Cloudflare يبدأ بـ live_sk_",
                    )) return;
                    await set(ref(rtdb, "settings/chargilyMode"), m);
                    alert(m === "live" ? "الدفع الآن مباشر." : "الدفع الآن تجريبي.");
                  }}
                  className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${
                    payMode === m
                      ? m === "live"
                        ? "border-danger bg-danger/10 text-danger"
                        : "border-primary bg-primary/10 text-primary"
                      : "border-border text-text-muted hover:text-primary"
                  }`}
                >
                  {m === "live" ? "مباشر (أموال حقيقية)" : "تجريبي"}
                  {payMode === m && " ✓"}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] font-bold text-text-muted">
              الوضع الحالي: {payMode === "live" ? "مباشر" : "تجريبي"}
            </p>
            <ChargilyKeyCheck />
          </div>
        )}

        {tab === "overview" && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {statCards.map((s) => (
                <div key={s.label} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${s.c}`}>
                    <FontAwesomeIcon icon={s.icon} className="h-4 w-4" />
                  </span>
                  <div><p className="text-2xl font-extrabold">{s.val}</p><p className="text-xs text-text-muted">{s.label}</p></div>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-text-muted">
              <FontAwesomeIcon icon={faCircleExclamation} className="ml-1 h-4 w-4 text-warning" />
              لإنشاء أدمن آخر أو حذف حساب نهائياً → Firebase Console → Realtime Database.
            </div>
          </div>
        )}

        {/* ════ الهوية ════ */}
        {tab === "identity" && (
          <div className="space-y-4">
            <Card icon={faImage} title="شعار الموقع" hint="ارفع صورة أو الصق رابطاً (png/svg/webp)">
              <div>
                <label className="mb-1 block text-sm font-bold">رابط الشعار</label>
                <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..."
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border py-2.5 text-sm font-bold text-text-muted transition hover:border-primary hover:text-primary">
                <FontAwesomeIcon icon={faImage} className="h-4 w-4" />
                رفع صورة من الجهاز
                <input type="file" accept="image/*" hidden onChange={(e) => handleImageUpload(e, setLogoUrl)} />
              </label>
              {logoUrl && (
                <div className="flex items-center gap-3 rounded-lg border border-border p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logoUrl} alt="معاينة" className="h-10 w-10 rounded object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
                  <span className="text-xs text-text-muted">معاينة الشعار</span>
                </div>
              )}
              <SaveBtn onClick={() => save("logo", () => saveSetting("logoUrl", logoUrl || undefined))} loading={!!saving.logo} />
            </Card>

            <Card icon={faImage} title="أيقونة المتصفّح (Favicon)" hint="الأيقونة الصغيرة في تبويب المتصفّح">
              <div>
                <label className="mb-1 block text-sm font-bold">رابط الأيقونة</label>
                <input value={faviconUrl} onChange={(e) => setFaviconUrl(e.target.value)} placeholder="https://..."
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border py-2.5 text-sm font-bold text-text-muted transition hover:border-primary hover:text-primary">
                <FontAwesomeIcon icon={faImage} className="h-4 w-4" />
                رفع صورة من الجهاز
                <input type="file" accept="image/*" hidden onChange={(e) => handleImageUpload(e, setFaviconUrl)} />
              </label>
              {faviconUrl && (
                <div className="flex items-center gap-3 rounded-lg border border-border p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={faviconUrl} alt="معاينة" className="h-8 w-8 rounded object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
                  <span className="text-xs text-text-muted">معاينة الأيقونة</span>
                </div>
              )}
              <SaveBtn onClick={() => save("favicon", () => saveSetting("faviconUrl", faviconUrl || undefined))} loading={!!saving.favicon} />
            </Card>

            <Card icon={faFont} title="اسم الموقع">
              <input value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="BacZoneDZ"
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <SaveBtn onClick={() => save("name", () => saveSetting("siteName", siteName))} loading={!!saving.name} />
            </Card>

            <Card icon={faPalette} title="لون التمييز الأساسي" hint="يُغيّر لون الأزرار والروابط فوراً">
              <div className="flex items-center gap-3">
                <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-16 cursor-pointer rounded-md border border-border" />
                <input value={accentColor} onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 flex-1 rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              </div>
              <SaveBtn onClick={() => save("color", () => saveSetting("accentColor", accentColor))} loading={!!saving.color} />
            </Card>
          </div>
        )}

        {/* ════ الرئيسية ════ */}
        {tab === "landing" && (
          <div className="space-y-4">
            <Card icon={faBullhorn} title="بانر إعلاني عالمي">
              <input value={bannerText} onChange={(e) => setBannerText(e.target.value)} placeholder="نص البانر..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input type="checkbox" checked={bannerActive} onChange={(e) => setBannerActive(e.target.checked)} className="h-4 w-4 accent-primary" />
                إظهار البانر للجميع
              </label>
              <SaveBtn onClick={() => save("banner", () => saveSetting("siteBanner", { text: bannerText, active: bannerActive }))} loading={!!saving.banner} />
            </Card>
            <LandingEditor />
          </div>
        )}

        {tab === "welcome" && <WelcomeEditor />}

        {/* ════ الفوتر ════ */}
        {tab === "blog" && user && (
          /* ⚠️ لا علاقة لهذا بمحرّر الغرف (`room-notes.tsx`) — محرّر
             مستقلّ في `features/blog`، فتعديل المدوّنة لا يمسّ حصّة. */
          <BlogAdmin uid={user.uid} />
        )}

        {tab === "footer" && (
          <div className="space-y-4">
            <Card icon={faFont} title="نص الفوتر">
              <input value={footerText} onChange={(e) => setFooterText(e.target.value)}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <SaveBtn onClick={() => save("footerText", () => saveSetting("footerText", footerText))} loading={!!saving.footerText} />
            </Card>
            <Card icon={faLink} title="روابط الفوتر">
              <div className="space-y-2">
                {footerLinks.map((lnk, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input value={lnk.label} onChange={(e) => { const c = [...footerLinks]; c[i] = { ...c[i], label: e.target.value }; setFooterLinks(c); }}
                      placeholder="الاسم" className="h-9 flex-1 rounded-md border border-border bg-background px-3 text-xs outline-none" />
                    <input value={lnk.href} onChange={(e) => { const c = [...footerLinks]; c[i] = { ...c[i], href: e.target.value }; setFooterLinks(c); }}
                      placeholder="https://..." className="h-9 flex-1 rounded-md border border-border bg-background px-3 text-xs outline-none" />
                    <button onClick={() => setFooterLinks(footerLinks.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center text-text-muted hover:text-danger">
                      <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button onClick={() => setFooterLinks([...footerLinks, { label: "", href: "" }])} className="flex items-center gap-2 text-sm text-primary hover:underline">
                  <FontAwesomeIcon icon={faPlus} className="h-3.5 w-3.5" /> إضافة رابط
                </button>
              </div>
              <SaveBtn onClick={() => save("footerLinks", async () => {
                /* التفريغ المتعمَّد يُسجَّل براية: Firebase يحذف المصفوفة
                   الفارغة، فبلا الراية لا نعرف أنّه حذف قصداً. */
                const clean = footerLinks.filter((l) => l.label.trim() && l.href.trim());
                await saveSetting("footerLinks", clean);
                await saveSetting("footerLinksCleared", clean.length === 0);
              })} loading={!!saving.footerLinks} />
            </Card>

            {/* بطاقة تفسير — بلاها يظنّ الأدمن أنّ الروابط القانونية
                اختفت أو أنّها مكتوبة في مكان لا يجده. */}
            <Card icon={faLink} title="الروابط القانونية (ثابتة)">
              <p className="text-[12.5px] leading-[1.9] text-text-muted">
                هذه الروابط تظهر في الفوتر <b>تلقائياً في كل صفحات الموقع</b>،
                ولا تُضاف من الأعلى ولا تُحذف من هنا. وذلك مقصود: سياسة الخصوصية
                والشروط يجب أن تبقى ظاهرة دائماً، فلا يصحّ أن تختفي لأنّ صفّاً
                حُذف سهواً.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {LEGAL_LINKS.map((l) => (
                  <a
                    key={l.href}
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md border border-border bg-background px-2.5 py-1.5 text-[12px] font-bold text-primary hover:underline"
                  >
                    {l.label} <span className="text-text-muted" dir="ltr">{l.href}</span>
                  </a>
                ))}
              </div>
              <p className="mt-2.5 text-[12px] text-text-muted">
                لتعديل نصوص هذه الصفحات، يُطلب التغيير من المطوّر — نصٌّ قانونيّ
                يُراجع قبل نشره لا يُحرَّر في حقل إدخال.
              </p>
            </Card>
          </div>
        )}

        {/* ════ التحكّم ════ */}
        {tab === "control" && (
          <div className="space-y-4">
            <Card icon={faCalendarDays} title="تاريخ امتحان البكالوريا" hint="يُحدَّث العدّ التنازلي للجميع فوراً">
              <input type="date" value={bacDate} onChange={(e) => setBacDate(e.target.value)}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              {settings.bacExamDate && <p className="text-xs text-text-muted">الحالي: <span className="font-bold text-secondary">{settings.bacExamDate}</span></p>}
              <label className="text-xs font-semibold text-text-muted">ملاحظة تحت العدّاد (اتركها فارغة حين يُعلَن الموعد رسمياً)</label>
              <input value={examNote} onChange={(e) => setExamNote(e.target.value)} maxLength={140} placeholder="مثلاً: لم يُعلن عنه رسمياً بشكل نهائي بعد"
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <SaveBtn onClick={() => save("bacDate", async () => { await saveSetting("bacExamDate", bacDate); await saveSetting("bacExamNote", examNote.trim() || undefined); })} loading={!!saving.bacDate} />
            </Card>
            <Card icon={faCalendarDays} title="تاريخ نتائج البكالوريا" hint="عدّاد النتائج في الشريحة الترحيبية">
              <input type="date" value={resultsDate} onChange={(e) => setResultsDate(e.target.value)}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              {settings.bacResultsDate && <p className="text-xs text-text-muted">الحالي: <span className="font-bold text-secondary">{settings.bacResultsDate}</span></p>}
              <label className="text-xs font-semibold text-text-muted">ملاحظة تحت العدّاد (اتركها فارغة حين يُعلَن الموعد رسمياً)</label>
              <input value={resultsNote} onChange={(e) => setResultsNote(e.target.value)} maxLength={140} placeholder="مثلاً: لم يُعلن عنه رسمياً بشكل نهائي بعد"
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <SaveBtn onClick={() => save("resultsDate", async () => { await saveSetting("bacResultsDate", resultsDate); await saveSetting("bacResultsNote", resultsNote.trim() || undefined); })} loading={!!saving.resultsDate} />
            </Card>
            <Card icon={faGlobe} title="روابط التواصل الاجتماعي" hint="تظهر في الصفحة الرئيسية">
              <label className="text-xs font-semibold text-text-muted">تيليغرام</label>
              <input value={telegramUrl} onChange={(e) => setTelegramUrl(e.target.value)} placeholder="https://t.me/..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <label className="text-xs font-semibold text-text-muted">إنستغرام</label>
              <input value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <label className="text-xs font-semibold text-text-muted">فيسبوك</label>
              <input value={facebookUrl} onChange={(e) => setFacebookUrl(e.target.value)} placeholder="https://facebook.com/..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <SaveBtn onClick={() => save("social", () => saveSiteSettings({ telegramUrl, instagramUrl, facebookUrl }))} loading={!!saving.social} />
            </Card>
            <Card icon={faUpRightFromSquare} title="روابط الأقسام الخارجية" hint="حاسبة المعدّل والمواضيع السابقة">
              <label className="text-xs font-semibold text-text-muted">حاسبة المعدّل</label>
              <input value={averageCalcUrl} onChange={(e) => setAverageCalcUrl(e.target.value)} placeholder="https://..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <label className="text-xs font-semibold text-text-muted">مواضيع وحلول سابقة (فارغ أو رابط المدوّنة القديم = صفحة الحوليات /annales)</label>
              <input value={pastExamsUrl} onChange={(e) => setPastExamsUrl(e.target.value)} placeholder="/annales"
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <label className="text-xs font-semibold text-text-muted">حاسبة المعدّل الموزون</label>
              <input value={weightedCalcUrl} onChange={(e) => setWeightedCalcUrl(e.target.value)} placeholder="https://..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <SaveBtn onClick={() => save("exturls", () => saveSiteSettings({ averageCalcUrl, pastExamsUrl, weightedCalcUrl }))} loading={!!saving.exturls} />
            </Card>
            <Card icon={faLink} title="الدعم والدفع" hint="الدردشة المباشرة هي الأساس — الرابط الخارجي احتياطي فقط">
              <SupportAccountCard />
              <input value={paymentUrl} onChange={(e) => setPaymentUrl(e.target.value)} placeholder="https://m.me/... (احتياطي)"
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <SaveBtn onClick={() => save("payment", () => saveSetting("paymentUrl", paymentUrl))} loading={!!saving.payment} />
            </Card>
            <Card icon={faBullhorn} title="جهات التواصل للإعلانات" hint="بطاقة «أعلن معنا» في الرئيسية">
              <label className="text-xs font-semibold text-text-muted">الإيميل</label>
              <input value={adsEmail} onChange={(e) => setAdsEmail(e.target.value)} placeholder="email@example.com"
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <label className="text-xs font-semibold text-text-muted">واتساب (مع رمز الدولة)</label>
              <input value={adsWhatsapp} onChange={(e) => setAdsWhatsapp(e.target.value)} placeholder="+213..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" dir="ltr" />
              <SaveBtn onClick={() => save("ads", () => saveSiteSettings({ adsEmail, adsWhatsapp }))} loading={!!saving.ads} />
            </Card>
            <Card icon={faBullhorn} title="ظهور «أعلن معنا»" hint="عند التعطيل تختفي البطاقة وزر الهاتف معها بلا مساحة فارغة">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
                <span><b className="block text-sm">إظهار البطاقة للزوار</b><span className="mt-1 block text-xs text-text-muted">يمكنك إيقافها مؤقتاً دون حذف بيانات التواصل.</span></span>
                <input type="checkbox" checked={advertiseEnabled} onChange={(e) => setAdvertiseEnabled(e.target.checked)} className="h-5 w-5 accent-primary" />
              </label>
              <SaveBtn onClick={() => save("adsVisibility", () => saveSetting("advertiseEnabled", advertiseEnabled))} loading={!!saving.adsVisibility} />
            </Card>
            <Card icon={faBookOpen} title="مقالات الشريط الجانبي" hint="مقالات منشورة فقط تظهر بعد المصادر الإضافية في الأدلة والأدوات والمدونة">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
                <span><b className="block text-sm">إظهار المقالات</b><span className="mt-1 block text-xs text-text-muted">المسودات لا تظهر للزوار مهما كان الاختيار.</span></span>
                <input type="checkbox" checked={sidebarArticlesEnabled} onChange={(e) => setSidebarArticlesEnabled(e.target.checked)} className="h-5 w-5 accent-primary" />
              </label>
              <label className="text-xs font-semibold text-text-muted">طريقة الاختيار</label>
              <select value={sidebarArticlesMode} onChange={(e) => setSidebarArticlesMode(e.target.value as "latest" | "label")} className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary">
                <option value="latest">أحدث المقالات المنشورة</option>
                <option value="label">مقالات حسب الوسم</option>
              </select>
              {sidebarArticlesMode === "label" && <><label className="text-xs font-semibold text-text-muted">الوسم كما يظهر في المقال</label><input value={sidebarArticlesLabel} onChange={(e) => setSidebarArticlesLabel(e.target.value)} placeholder="مثال: مراجعة" className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" /></>}
              <label className="text-xs font-semibold text-text-muted">عدد المقالات</label>
              <input type="number" min="2" max="8" value={sidebarArticlesLimit} onChange={(e) => setSidebarArticlesLimit(e.target.value)} className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <SaveBtn onClick={() => save("sidebarArticles", () => saveSiteSettings({ sidebarArticles: { enabled: sidebarArticlesEnabled, mode: sidebarArticlesMode, label: sidebarArticlesLabel, limit: Math.min(8, Math.max(2, Number(sidebarArticlesLimit) || 4)) } }))} loading={!!saving.sidebarArticles} />
            </Card>
            <Card icon={faChartBar} title="عمولة الموقع" hint="نسبة الموقع من مبيعات الملخّصات والغرف المدفوعة">
              <div className="flex items-center gap-2">
                <input type="number" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} min="0" max="100"
                  className="h-10 w-24 rounded-md border border-border bg-background px-3 text-center text-sm outline-none focus:border-primary" />
                <span className="text-sm font-bold text-text-muted">%</span>
              </div>
              <p className="text-xs text-text-muted">مثال: سعر 2000 دج، عمولة {commissionPct || 0}% → الموقع {Math.round((2000 * (parseInt(commissionPct) || 0)) / 100)} دج، الأستاذ {2000 - Math.round((2000 * (parseInt(commissionPct) || 0)) / 100)} دج.</p>
              <SaveBtn onClick={() => save("commission", () => setCommissionPctFn(parseInt(commissionPct) || 0))} loading={!!saving.commission} />
            </Card>
            <Card icon={faChartBar} title="السجلّ المالي" hint="مبيعات CCP وبريدي موب والأكواد، وتوزيع الأرباح">
              {(() => {
                const sold = codes.filter((c) => c.redeemedBy);
                const totalRevenue = sold.reduce((s, c) => s + c.price, 0);
                const totalCommission = sold.reduce((s, c) => s + splitAmount(c.price, c.commissionPct).commission, 0);
                return (
                  <div>
                    <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-primary/10 p-2">
                        <p className="text-sm font-extrabold text-primary">{sold.length}</p>
                        <p className="text-[10px] text-text-muted">مبيعات</p>
                      </div>
                      <div className="rounded-lg bg-secondary/10 p-2">
                        <p className="text-sm font-extrabold text-secondary">{totalRevenue}</p>
                        <p className="text-[10px] text-text-muted">إجمالي (دج)</p>
                      </div>
                      <div className="rounded-lg bg-amber-400/15 p-2">
                        <p className="text-sm font-extrabold text-amber-600">{totalCommission}</p>
                        <p className="text-[10px] text-text-muted">عمولتك (دج)</p>
                      </div>
                    </div>
                    {sold.length === 0 ? (
                      <p className="py-4 text-center text-xs text-text-muted">لا مبيعات بعد.</p>
                    ) : (
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {sold.map((c) => {
                          const sp = splitAmount(c.price, c.commissionPct);
                          return (
                            <div key={c.id} className="rounded-lg border border-border bg-background p-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-bold">{c.itemTitle}</span>
                                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{c.itemType === "library" ? "ملخّص" : c.itemType === "course" ? "دورة" : "غرفة"}</span>
                              </div>
                              <p className="mt-1 text-text-muted">اشترى: <span className="font-semibold text-text-primary">{c.redeemedName || "تلميذ"}</span> · الأستاذ: {c.ownerName}</p>
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                                <span>السعر: <span className="font-bold">{c.price} دج</span></span>
                                <span className="text-amber-600">عمولتك: <span className="font-bold">{sp.commission} دج</span></span>
                                <span className="text-secondary">للأستاذ: <span className="font-bold">{sp.owner} دج</span></span>
                              </div>
                              <div className="mt-2 flex gap-2">
                                <button onClick={() => markSettled(c.id, !c.settled)}
                                  className={`flex-1 rounded-md py-1.5 text-[11px] font-bold transition ${
                                    c.settled ? "bg-secondary/15 text-secondary hover:bg-secondary/25" : "bg-amber-400/15 text-amber-600 hover:bg-amber-400/25"
                                  }`}>
                                  {c.settled ? "✓ سُوّيت — تراجع" : "وسم كـ«سُوّيت»"}
                                </button>
                                <button onClick={() => { if (confirm("حذف هذه المعاملة نهائياً؟ لا يمكن التراجع.")) deleteAccessCode(c.id, c.code); }}
                                  title="حذف المعاملة"
                                  className="grid w-9 shrink-0 place-items-center rounded-md bg-danger/10 text-danger transition hover:bg-danger/20">
                                  <FontAwesomeIcon icon={faTrash} className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </Card>
            <Card icon={faChartBar} title="مبيعات البطاقة" hint="حوّل للأستاذ حصّته من 15 إلى 30 يوماً، ثمّ وسمها هنا فتظهر في لوحته «حُوّل»">
              <CardSales />
            </Card>
            <Card icon={faWrench} title="وضع الصيانة">
              <label className="flex cursor-pointer items-center gap-3">
                <button onClick={() => setMaintenanceMode(!maintenanceMode)}>
                  <FontAwesomeIcon icon={maintenanceMode ? faToggleOn : faToggleOff} className={`h-7 w-7 ${maintenanceMode ? "text-danger" : "text-text-muted"}`} />
                </button>
                <span className={`text-sm font-bold ${maintenanceMode ? "text-danger" : "text-text-muted"}`}>{maintenanceMode ? "⚠️ وضع الصيانة مفعّل" : "الموقع يعمل بشكل طبيعي"}</span>
              </label>
              <input value={maintenanceMsg} onChange={(e) => setMaintenanceMsg(e.target.value)} placeholder="رسالة الصيانة..."
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              <SaveBtn onClick={() => save("maint", () => saveSiteSettings({ maintenanceMode, maintenanceMsg }))} loading={!!saving.maint} />
            </Card>
            <Card icon={faEye} title="التسجيل الجديد">
              <label className="flex cursor-pointer items-center gap-3">
                <button onClick={() => setAllowReg(!allowReg)}>
                  <FontAwesomeIcon icon={allowReg ? faToggleOn : faToggleOff} className={`h-7 w-7 ${allowReg ? "text-secondary" : "text-danger"}`} />
                </button>
                <span className="text-sm font-bold">{allowReg ? "التسجيل مفتوح" : "❌ التسجيل مغلق"}</span>
              </label>
              <SaveBtn onClick={() => save("reg", () => saveSetting("allowRegistration", allowReg))} loading={!!saving.reg} />
            </Card>
          </div>
        )}

        {/* ════ الإعلانات ════ */}
        {tab === "ads" && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-sm font-bold">📢 إدارة الإعلانات</p>
              <p className="mt-1 text-xs text-text-muted">أضف إعلاناً مباشراً (صورة برابط أو كود HTML) في المواضع المختلفة. فعّل/عطّل كل موضع حسب الحاجة.</p>
            </div>
            {AD_PLACEMENTS.map((p) => {
              const cur = adsDraft[p.id] ?? { enabled: false, type: "html" as const, html: "", imageUrl: "", linkUrl: "" };
              const upd = (patch: Partial<typeof cur>) => setAdsDraft({ ...adsDraft, [p.id]: { ...cur, ...patch } });
              return (
                <Card key={p.id} icon={faBullhorn} title={p.label} hint={p.desc}>
                  <label className="flex cursor-pointer items-center justify-between">
                    <span className="text-sm font-bold">تفعيل الإعلان هنا</span>
                    <button type="button" onClick={() => upd({ enabled: !cur.enabled })}>
                      <FontAwesomeIcon icon={cur.enabled ? faToggleOn : faToggleOff} className={`h-7 w-7 ${cur.enabled ? "text-secondary" : "text-text-muted"}`} />
                    </button>
                  </label>
                  {cur.enabled && (
                    <>
                      <div className="flex gap-2">
                        <button onClick={() => upd({ type: "html" })}
                          className={`flex-1 rounded-lg border py-2 text-xs font-bold ${cur.type === "html" ? "border-primary bg-primary/5 text-primary" : "border-border text-text-muted"}`}>
                          كود HTML
                        </button>
                        <button onClick={() => upd({ type: "image" })}
                          className={`flex-1 rounded-lg border py-2 text-xs font-bold ${cur.type === "image" ? "border-primary bg-primary/5 text-primary" : "border-border text-text-muted"}`}>
                          صورة برابط
                        </button>
                      </div>
                      {cur.type === "html" ? (
                        <textarea value={cur.html ?? ""} onChange={(e) => upd({ html: e.target.value })}
                          placeholder="<script>...</script> أو أي كود إعلان"
                          rows={4} dir="ltr"
                          className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs outline-none focus:border-primary" />
                      ) : (
                        <>
                          <label className="text-xs font-semibold text-text-muted">رابط الصورة</label>
                          <input value={cur.imageUrl ?? ""} onChange={(e) => upd({ imageUrl: e.target.value })} placeholder="https://...jpg" dir="ltr"
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
                          <label className="text-xs font-semibold text-text-muted">رابط عند الضغط (اختياري)</label>
                          <input value={cur.linkUrl ?? ""} onChange={(e) => upd({ linkUrl: e.target.value })} placeholder="https://..." dir="ltr"
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
                        </>
                      )}
                    </>
                  )}
                  <SaveBtn onClick={() => save(`ad_${p.id}`, () => saveSiteSettings({ ads: { ...(settings.ads ?? {}), [p.id]: cur } }))} loading={!!saving[`ad_${p.id}`]} />
                </Card>
              );
            })}
          </div>
        )}

        {tab === "sidebar" && <SidebarEditor />}

        {tab === "app" && <AppConfigEditor />}

        {/* ════ المستخدمون ════ */}
        {tab === "users" && (
          <div className="space-y-3">
            <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="بحث بالاسم أو البريد أو المعرّف..."
              className="h-10 w-full rounded-xl border border-border bg-surface px-4 text-sm outline-none focus:border-primary" />

            {/* تبويبات الفئات — الأدمن يبحث عن فئة أكثر ممّا يبحث عن شخص */}
            <div className="flex flex-wrap gap-1.5">
              {([
                { id: "all",     label: "الكلّ",    n: userCounts.all,     cls: "border-border text-text-muted" },
                { id: "admin",   label: "المشرفون", n: userCounts.admin,   cls: "border-primary/30 text-primary" },
                { id: "teacher", label: "الأساتذة", n: userCounts.teacher, cls: "border-secondary/30 text-secondary" },
                { id: "student", label: "التلاميذ",   n: userCounts.student, cls: "border-border text-text-muted" },
                { id: "banned",  label: "المحظورون", n: userCounts.banned,  cls: "border-danger/30 text-danger" },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setUserFilter(t.id)}
                  className={`rounded-xl border px-3 py-1.5 text-[12px] font-extrabold transition ${
                    userFilter === t.id ? "border-primary bg-primary/10 text-primary" : `${t.cls} hover:bg-border/40`
                  }`}
                >
                  {t.label} <span className="opacity-70">({t.n})</span>
                </button>
              ))}
            </div>

            <p className="text-xs text-text-muted">
              {filteredUsers.length === userCounts.all
                ? `${filteredUsers.length} مستخدم`
                : `${filteredUsers.length} من ${userCounts.all} مستخدم`}
              {filteredUsers.length > userLimit && ` · معروض ${userLimit}`}
            </p>
            {filteredUsers.slice(0, userLimit).map((u) => (
              /* شريط جانبي ملوّن بالدور: يُميّز الفئة بنظرة واحدة أثناء
                 التمرير، بلا الاعتماد على قراءة الشارة في كل بطاقة. */
              <div key={u.uid} className={`rounded-xl border border-s-[3px] p-3 ${
                u.banned ? "border-danger/30 border-s-danger bg-danger/5"
                : u.role === "admin" ? "border-border border-s-primary bg-surface"
                : u.role === "teacher" ? "border-border border-s-secondary bg-surface"
                : "border-border border-s-border bg-surface"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a href={`/u/${u.uid}`} target="_blank" rel="noopener" title="افتح ملفّه" className="font-bold text-sm hover:text-primary hover:underline">{u.name ?? "بدون اسم"}</a>
                      {u.role === "admin" && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">أدمن</span>}
                      {u.role === "teacher" && <span className="rounded-full bg-secondary/10 px-2 py-0.5 text-[10px] font-bold text-secondary">👨‍🏫 أستاذ</span>}
                      {u.role !== "admin" && u.role !== "teacher" && <span className="rounded-full bg-border/60 px-2 py-0.5 text-[10px] font-bold text-text-muted">تلميذ</span>}
                      {u.banned && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[10px] font-bold text-danger">محظور</span>}
                    </div>
                    {u.email && <p className="text-xs text-text-muted">{u.email}</p>}
                    <p className="text-xs text-text-muted">{u.points ?? 0} نقطة · المستوى {u.level ?? 1}</p>
                    <p className="mt-1 text-[10px] text-text-muted opacity-60 select-all">{u.uid}</p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    {/* تعيين/إلغاء أستاذ */}
                    {u.role !== "admin" && (
                      u.role === "teacher" ? (
                        <button onClick={() => setUserRole(u.uid, null)}
                          className="rounded-md border border-border px-2 py-1 text-[11px] font-bold text-text-muted hover:bg-border">
                          إلغاء الأستاذية
                        </button>
                      ) : (
                        <button onClick={() => setUserRole(u.uid, "teacher")}
                          className="rounded-md border border-secondary/30 px-2 py-1 text-[11px] font-bold text-secondary hover:bg-secondary/10">
                          👨‍🏫 تعيين أستاذ
                        </button>
                      )
                    )}
                    {/* ترقية/إلغاء أدمن */}
                    {u.role !== "admin" ? (
                      <button onClick={() => setUserRole(u.uid, "admin")}
                        className="rounded-md border border-primary/30 px-2 py-1 text-[11px] font-bold text-primary hover:bg-primary/10">
                        ترقية أدمن
                      </button>
                    ) : (
                      <button onClick={() => setUserRole(u.uid, null)}
                        className="rounded-md border border-border px-2 py-1 text-[11px] font-bold text-text-muted hover:bg-border">
                        إلغاء الأدمن
                      </button>
                    )}
                    <button onClick={() => toggleLeaderboard(u.uid, excluded.has(u.uid))}
                      title="إخفاء/إظهار في لوحة الترتيب"
                      className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                        excluded.has(u.uid)
                          ? "border border-primary/30 text-primary hover:bg-primary/10"
                          : "border border-border text-text-muted hover:text-primary"}`}>
                      {excluded.has(u.uid) ? "أعده للترتيب" : "استبعد من الترتيب"}
                    </button>
                    <button onClick={() => purgeUser(u.uid, u.name)}
                      title="حذف نهائي لبيانات المستخدم"
                      className="rounded-md border border-danger/30 px-2 py-1 text-[11px] font-bold text-danger hover:bg-danger/10">
                      حذف نهائي
                    </button>
                    <button onClick={() => banUser(u.uid, !u.banned)}
                      className={`rounded-md px-2 py-1 text-[11px] font-bold ${u.banned ? "border border-secondary/30 text-secondary hover:bg-secondary/10" : "border border-danger/30 text-danger hover:bg-danger/10"}`}>
                      {u.banned ? "رفع الحظر" : "حظر"}
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {filteredUsers.length === 0 && (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-muted">
                لا مستخدم في هذه الفئة.
              </p>
            )}

            {filteredUsers.length > userLimit && (
              <button
                onClick={() => setUserLimit((n) => n + 50)}
                className="w-full rounded-xl border border-border bg-surface py-2.5 text-sm font-extrabold text-primary hover:bg-primary/5"
              >
                عرض ٥٠ إضافية ({filteredUsers.length - userLimit} متبقّياً)
              </button>
            )}
          </div>
        )}

        {/* ════ الغرف ════ */}
        {tab === "rooms" && (
          <div className="space-y-3">
            <RealtimeBudgetCard />
            <AdminRecordings />
            <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-2.5">
              <span className="text-sm font-bold">الغرف: {activeRooms.length}{activeRooms.length > deletable.length && <span className="font-normal text-text-muted"> · المبرمجة: {activeRooms.length - deletable.length}</span>}</span>
              {deletable.length > 0 && (
                <button onClick={() => void deleteAllRooms()} disabled={wiping}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-md border border-danger/30 px-3 py-1.5 text-xs font-bold text-danger hover:bg-danger/10 disabled:opacity-50">
                  <FontAwesomeIcon icon={faTrash} className="h-3 w-3" />
                  {wiping ? "جارٍ الحذف…" : "حذف كل الغرف"}
                </button>
              )}
            </div>
            {activeRooms.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm truncate">{r.name}</p>
                  {r.subject && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{r.subject}</span>}
                  {planned.has(r.id) && <span className="ms-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-600">مبرمجة: {whenText(sessions.find((s) => s.roomId === r.id)!.scheduledAt, Date.now())}</span>}
                  <p className="text-xs text-text-muted">المالك: {r.ownerName ?? r.ownerId.slice(0, 8)}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button onClick={() => closeRoom(r.id)} title="إنهاء الجلسة المباشرة"
                    className="rounded-md border border-warning/30 px-2 py-1 text-[11px] font-bold text-warning hover:bg-warning/10">
                    إنهاء
                  </button>
                  <button onClick={() => deleteRoom(r.id)} title="حذف الغرفة نهائياً"
                    className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger">
                    <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {activeRooms.length === 0 && <p className="py-8 text-center text-sm text-text-muted">لا غرف محفوظة.</p>}
          </div>
        )}

        {/* ════ المكتبة ════ */}
        {tab === "library" && (
          <div className="space-y-3">
            <p className="text-xs text-text-muted">{libraryEntries.length} مصدر</p>
            {libraryEntries.map((e: any) => (
              <div key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm truncate">{e.title}</p>
                  <div className="flex gap-1.5 mt-0.5">
                    {e.subject && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">{e.subject}</span>}
                    {e.chapter && <span className="rounded-full bg-border px-2 py-0.5 text-[10px] text-text-muted">{e.chapter}</span>}
                  </div>
                  <p className="text-xs text-text-muted">{e.uploaderName} · {timeAgo(e.createdAt)}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <a href={e.fileUrl || `/library?item=${e.id}`} target="_blank" rel="noopener noreferrer"
                    className="rounded-md bg-primary/10 px-2 py-1.5 text-[11px] font-bold text-primary hover:bg-primary/20">فتح</a>
                  <button onClick={() => deleteLibraryEntry(e.id)}
                    className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger">
                    <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {libraryEntries.length === 0 && <p className="py-8 text-center text-sm text-text-muted">لا مصادر.</p>}
          </div>
        )}

        {/* ════ المنشورات ════ */}
        {tab === "posts" && (
          <div className="space-y-4">
            <Card icon={faBullhorn} title="نشر إعلان رسمي">
              <textarea value={announceText} onChange={(e) => setAnnounceText(e.target.value)} rows={3}
                placeholder="اكتب إعلاناً باسم «📢 إدارة BacZoneDZ»..."
                className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              <button onClick={async () => {
                if (!announceText.trim()) return;
                setSaving((s) => ({ ...s, announce: true }));
                try { await createPost(user.uid, "📢 إدارة BacZoneDZ", announceText, undefined, "public"); setAnnounceText(""); }
                finally { setSaving((s) => ({ ...s, announce: false })); }
              }} disabled={!!saving.announce || !announceText.trim()}
                className="flex items-center gap-2 rounded-md bg-gradient-primary px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
                <FontAwesomeIcon icon={faPaperPlane} className="h-3.5 w-3.5 -scale-x-100" />
                {saving.announce ? "جارٍ النشر..." : "نشر"}
              </button>
            </Card>
            <div className="space-y-2">
              <p className="text-xs text-text-muted">«تثبيت للجميع» يضع المنشور أوّل المجتمع وأوّل الرئيسية، في الموقع والتطبيق معاً. منشور واحد في كلّ مرّة، لتلميذ أو أستاذ أو للإدارة.</p>
              {posts.map((p) => (
                <div key={p.id} className="rounded-xl border border-border bg-surface p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                        {p.authorName}
                        {p.locked && <FontAwesomeIcon icon={faLock} className="h-3 w-3 text-warning" />}
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-text-muted">{p.text || "(بدون نص)"}</p>
                      <p className="mt-1 text-[10px] text-text-muted">{timeAgo(p.createdAt)}</p>
                      <PostPins post={p} myUid={user.uid} isAdmin className="mt-2" />
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => toggleLock(p)} className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-warning/10 hover:text-warning">
                        <FontAwesomeIcon icon={p.locked ? faLockOpen : faLock} className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => removePost(p)} className="grid h-8 w-8 place-items-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger">
                        <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "reports" && (
          <div className="space-y-3">
            {reports.length > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-2.5">
                <span className="text-sm font-bold">{reports.length} بلاغ</span>
                <button onClick={async () => {
                  if (!confirm("حذف كل البلاغات؟")) return;
                  try {
                    await Promise.all(reports.map((r) => remove(ref(rtdb, `reports/${r.firebaseKey}`))));
                  } catch { alert("تعذّر حذف بعض البلاغات — راجع صلاحيات reports."); }
                }}
                  className="flex items-center gap-1.5 rounded-md border border-danger/30 px-3 py-1.5 text-xs font-bold text-danger hover:bg-danger/10">
                  <FontAwesomeIcon icon={faTrash} className="h-3 w-3" />
                  حذف كل البلاغات
                </button>
              </div>
            )}
            {reports.length === 0 ? (
              <div className="grid place-items-center py-16 text-text-muted">
                <FontAwesomeIcon icon={faCheckCircle} className="h-10 w-10 text-secondary" />
                <p className="mt-3 text-sm">لا بلاغات — المجتمع نظيف! 🎉</p>
              </div>
            ) : reports.map((r) => (
              <div key={r.firebaseKey} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FontAwesomeIcon icon={faFlag} className="h-4 w-4 text-danger" />
                    <span className="font-semibold text-sm">
                      {r.kind === "broken-link"
                        ? "🔗 رابط لا يعمل"
                        : r.kind === "ai"
                        ? "🤖 ردّ للخبّاشة مُبلَّغ عنه"
                        : r.kind === "user"
                        ? "👤 حساب مُبلَّغ عنه"
                        : `${r.kind === "post" ? "منشور" : "تعليق"} مُبلَّغ عنه`}
                    </span>
                  </div>
                </div>
                {r.kind === "user" && r.contentRef ? (
                  <a href={`/u/${r.contentRef}`} target="_blank" rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm font-bold text-primary hover:bg-primary/5">
                    افتح ملفّ الحساب المُبلَّغ عنه ←
                  </a>
                ) : r.contentPreview ? (
                  <p className="mt-2 line-clamp-3 rounded-lg border border-border bg-background p-2.5 text-sm italic">«{r.contentPreview}»</p>
                ) : (
                  <p className="mt-2 rounded-lg border border-border bg-background p-2.5 text-sm italic text-text-muted">(المحتوى محذوف أو غير متاح)</p>
                )}
                <p className="mt-2 text-sm text-text-muted">
                  أبلغ عنه: <span className="font-semibold text-text-primary">{r.reporterName}</span>
                  {r.reason && <> · «{r.reason}»</>}
                </p>
                <p className="mt-1 text-xs text-text-muted">{timeAgo(r.createdAt)}</p>

                <div className="mt-3 flex gap-2 border-t border-border pt-3">
                  {r.contentRef && r.kind === "post" && (
                    <button onClick={() => handleDeleteReportedContent(r)}
                      className="flex items-center gap-1.5 rounded-md bg-danger px-3 py-1.5 text-xs font-bold text-white hover:opacity-90">
                      <FontAwesomeIcon icon={faTrash} className="h-3 w-3" />
                      حذف المنشور
                    </button>
                  )}
                  <button onClick={async () => {
                      /* 🐛 كان `remove` بلا معالجة خطأ: حين ترفضه
                         القواعد يفشل **صامتاً** فيبدو الزرّ معطّلاً.
                         الآن نُظهر السبب. */
                      try { await remove(ref(rtdb, `reports/${r.firebaseKey}`)); }
                      catch { alert("تعذّر حذف البلاغ — راجع صلاحيات reports في قواعد قاعدة البيانات."); }
                    }}
                    className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-bold text-text-muted hover:bg-border">
                    <FontAwesomeIcon icon={faCheckCircle} className="h-3 w-3" />
                    تجاهل البلاغ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
