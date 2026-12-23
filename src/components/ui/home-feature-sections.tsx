"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalculator, faFileLines, faArrowLeft, faChartLine, faScaleBalanced, faCalendarDays, faBullhorn, faBookOpen, faBell, faBellSlash, faGraduationCap, faCheck, faClipboardCheck, faPlay, faEnvelope, faCommentDots } from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSiteSettings, pastExamsHref } from "@/features/settings/use-site-settings";
import { AdSlot, useHasAd } from "@/components/ui/ad-slot";
import "./promo-cards.css";
import { isPushSupported, subscribePush, unsubscribePush } from "@/lib/push";
import { useAuth } from "@/features/auth/auth-provider";

/* أيقونات التواصل (SVG مضمّن — بلا حزم إضافية) */
function TelegramIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}
function InstagramIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
    </svg>
  );
}
function FacebookIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}

/* قسم حساب المعدّل + المواضيع السابقة — احترافي ومتحرّك */
export function FeatureCards() {
  const { settings } = useSiteSettings();
  const avgUrl = settings.averageCalcUrl || "https://www.baczonedz.com/p/blog-page_14.html";
  const pastUrl = pastExamsHref(settings.pastExamsUrl);
  const pastExternal = !pastUrl.startsWith("/");
  const weightedUrl = settings.weightedCalcUrl || "https://www.baczonedz.com/p/2026.html";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {/* مواضيع وحلول سابقة (أولاً) */}
      <a href={pastUrl} {...(pastExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="group relative overflow-hidden rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-secondary/40 hover:shadow-glass">
        <div className="pointer-events-none absolute -left-6 -top-6 h-24 w-24 rounded-full bg-secondary/10 blur-2xl transition group-hover:scale-150" />
        <div className="relative flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-400 text-white shadow-lg transition group-hover:scale-110 group-hover:-rotate-3">
            <FontAwesomeIcon icon={faFileLines} className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 font-display text-base font-extrabold">
              بكالوريات سابقة
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-text-muted">مواضيع وحلول السنوات الماضية لكل الشُّعب</p>
          </div>
          <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4 shrink-0 text-text-muted transition group-hover:-translate-x-1 group-hover:text-secondary" />
        </div>
      </a>

      {/* حاسبة المعدّل */}
      <a href={avgUrl} target="_blank" rel="noopener noreferrer"
        className="group relative overflow-hidden rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-glass">
        <div className="pointer-events-none absolute -left-6 -top-6 h-24 w-24 rounded-full bg-primary/10 blur-2xl transition group-hover:scale-150" />
        <div className="relative flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-400 text-white shadow-lg transition group-hover:scale-110 group-hover:rotate-3">
            <FontAwesomeIcon icon={faCalculator} className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 font-display text-base font-extrabold">
              حساب معدّل البكالوريا
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-text-muted">احسب معدّلك المتوقّع حسب الشعبة والمعاملات</p>
          </div>
          <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4 shrink-0 text-text-muted transition group-hover:-translate-x-1 group-hover:text-primary" />
        </div>
      </a>

      {/* حاسبة المعدّل الموزون */}
      <a href={weightedUrl} target="_blank" rel="noopener noreferrer"
        className="group relative overflow-hidden rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-violet-400/40 hover:shadow-glass">
        <div className="pointer-events-none absolute -left-6 -top-6 h-24 w-24 rounded-full bg-violet-500/10 blur-2xl transition group-hover:scale-150" />
        <div className="relative flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-purple-400 text-white shadow-lg transition group-hover:scale-110 group-hover:rotate-3">
            <FontAwesomeIcon icon={faScaleBalanced} className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 font-display text-base font-extrabold">
              حساب المعدّل الموزون
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-text-muted">احسب معدّلك الموزون للجامعات والتخصّصات</p>
          </div>
          <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4 shrink-0 text-text-muted transition group-hover:-translate-x-1 group-hover:text-violet-500" />
        </div>
      </a>

      {/* محاكاة البكالوريا */}
      <a href={settings.bacSimUrl || "/tools/exam-simulator"}
        {...(/^https?:\/\//i.test(settings.bacSimUrl || "") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="group relative overflow-hidden rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-1 hover:border-rose-400/40 hover:shadow-glass">
        <div className="pointer-events-none absolute -left-6 -top-6 h-24 w-24 rounded-full bg-rose-500/10 blur-2xl transition group-hover:scale-150" />
        <div className="relative flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-pink-400 text-white shadow-lg transition group-hover:scale-110 group-hover:-rotate-3">
            <FontAwesomeIcon icon={faClipboardCheck} className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 font-display text-base font-extrabold">
              محاكاة البكالوريا
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-text-muted">مواضيع 2008–2026 بوقتها الرسمي، والتصحيح بعدها</p>
          </div>
          <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4 shrink-0 text-text-muted transition group-hover:-translate-x-1 group-hover:text-rose-500" />
        </div>
      </a>
    </div>
  );
}

/* قسم متابعتنا على وسائل التواصل */
export function SocialLinks() {
  const { settings } = useSiteSettings();
  const links = [
    { url: settings.telegramUrl, label: "تيليغرام", Icon: TelegramIcon, color: "from-sky-500 to-blue-500", hover: "hover:border-sky-400" },
    { url: settings.instagramUrl, label: "إنستغرام", Icon: InstagramIcon, color: "from-pink-500 via-rose-500 to-amber-400", hover: "hover:border-pink-400" },
    { url: settings.facebookUrl, label: "فيسبوك", Icon: FacebookIcon, color: "from-blue-600 to-indigo-500", hover: "hover:border-blue-400" },
  ].filter((l) => l.url);

  if (links.length === 0) return null;

  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="mb-3 flex items-center gap-2">
        <FontAwesomeIcon icon={faChartLine} className="h-4 w-4 text-primary" />
        <h3 className="font-display text-base font-extrabold">تابعنا وكن أوّل من يعرف</h3>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {links.map((l) => (
          <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer"
            className={`group flex flex-col items-center gap-2 rounded-xl border border-border bg-background p-3 transition hover:-translate-y-0.5 ${l.hover}`}>
            <span className={`grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br ${l.color} text-white shadow-md transition group-hover:scale-110`}>
              <l.Icon className="h-5 w-5" />
            </span>
            <span className="text-xs font-bold">{l.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function useAdContacts() {
  const { settings } = useSiteSettings();
  const email = settings.adsEmail || "saidaouina22@gmail.com";
  const wa = (settings.adsWhatsapp || "+213657498876").replace(/[^\d]/g, "");
  return {
    mail: `mailto:${email}?subject=${encodeURIComponent("طلب إعلان على BacZone")}`,
    whatsapp: `https://wa.me/${wa}?text=${encodeURIComponent("مرحباً، أريد الإعلان على BacZone")}`,
  };
}

/* بطاقة "أعلن معنا" — داخل المنصّة وحدها (بعد تسجيل الدخول) */
export function AdvertiseCard() {
  const { settings } = useSiteSettings();
  const { mail, whatsapp } = useAdContacts();
  if (settings.advertiseEnabled === false) return null;

  return (
    <section className="bz-adv" aria-labelledby="bz-adv-title">
      <div className="bz-adv-head">
        <span className="bz-adv-icon"><FontAwesomeIcon icon={faBullhorn} className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h3 id="bz-adv-title">أعلن معنا</h3>
          <p>رسالتك أمام تلاميذ البكالوريا وأساتذتهم، في المكان الذي يدرسون فيه.</p>
        </div>
      </div>
      <ul>
        <li><FontAwesomeIcon icon={faCheck} className="h-3 w-3" />جمهور واحد مهتمّ: تلاميذ الباك وأساتذتهم في الجزائر.</li>
        <li><FontAwesomeIcon icon={faCheck} className="h-3 w-3" />إعلانك صورة برابط مباشر، يظهر داخل المنصّة بوسم «إعلان».</li>
        <li><FontAwesomeIcon icon={faCheck} className="h-3 w-3" />مناسب للمدارس الخاصّة، الدروس، الكتب والتطبيقات التعليمية.</li>
      </ul>
      <div className="bz-adv-btns">
        <a href={mail} className="is-mail"><FontAwesomeIcon icon={faEnvelope} className="h-3.5 w-3.5" />راسلنا</a>
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="is-wa"><FontAwesomeIcon icon={faCommentDots} className="h-3.5 w-3.5" />واتساب</a>
      </div>
    </section>
  );
}

/* موضع الإعلان في رئيسية المنصّة: إعلان الأدمن إن وُجد، وإلّا لوحة
   «أعلن هنا» تقود إلى التواصل. */
export function SponsorSpot({ className = "" }: { className?: string }) {
  const hasAd = useHasAd("home");
  const { settings } = useSiteSettings();
  const { whatsapp } = useAdContacts();
  if (hasAd) return <AdSlot placement="home" className={className} />;
  if (settings.advertiseEnabled === false) return null;
  return (
    <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`bz-spot ${className}`} aria-label="أعلن هنا — تواصل معنا عبر واتساب">
      <div className="bz-spot-in">
        <span className="bz-spot-tag">مساحة إعلانية</span>
        <span className="bz-spot-icon"><FontAwesomeIcon icon={faBullhorn} className="h-6 w-6" /></span>
        <h3>إعلانك <span>هنا</span></h3>
        <p>هذه المساحة متاحة لعلامتك أو مدرستك أو دروسك.</p>
        <span className="bz-spot-go">احجزها الآن <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></span>
      </div>
    </a>
  );
}

/* بطاقة مصدر يوتيوب — جزء من «مصادر إضافية» وليست إعلاناً */
export function YoutubeSourceCard() {
  return (
    <Link href="/tools/youtube-channels" className="bz-res-card bz-youtube-source-card">
      <span className="bz-res-bg" aria-hidden />
      <span className="bz-res-in">
        <span className="bz-res-icon"><FontAwesomeIcon icon={faPlay} className="h-5 w-5" /></span>
        <span className="bz-res-txt">
          <span className="bz-res-t">أفضل قنوات يوتيوب للدراسة للبكالوريا</span>
          <span className="bz-res-d">قنوات وأساتذة مصنّفون حسب المادة، مع طريقة مشاهدة توفر وقتك.</span>
        </span>
        <span className="bz-res-cta">تصفّح<FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></span>
      </span>
    </Link>
  );
}


/* ════════════════════════════════════════════════════════════
   وجهتان خارجيّتان بارزتان — دروس ومواضيع + قناة تيليغرام

   منفصلتان عن صفّ الوصول السريع (الذي فيه المكتبة والغرف…)
   لأنهما وجهتان خارجيّتان مهمّتان للتلميذ، ونريد إبرازهما.
   الروابط قابلة للتهيئة من الإعدادات مع قيم احتياطية.
════════════════════════════════════════════════════════════ */
export function HomeExternalHighlights() {
  const { settings } = useSiteSettings();
  const lessonsUrl = settings.lessonsUrl || "https://www.baczonedz.com/p/blog-page_33.html";
  const telegramUrl = settings.telegramUrl || "https://t.me/baczonedz";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {/* دروس ومواضيع */}
      <a
        href={lessonsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-border bg-surface p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-glass"
      >
        <div className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full bg-indigo-500/10 blur-2xl transition group-hover:scale-150" />
        <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-500 text-white shadow-lg transition group-hover:scale-110">
          <FontAwesomeIcon icon={faGraduationCap} className="h-7 w-7" />
        </span>
        <div className="relative min-w-0">
          <h3 className="font-display text-sm font-extrabold">دروس ومواضيع</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-text-muted">ملخّصات ومواضيع مُصحَّحة لكل الشُّعب</p>
        </div>
        <FontAwesomeIcon icon={faArrowLeft} className="relative mr-auto h-4 w-4 shrink-0 text-text-muted transition group-hover:-translate-x-1 group-hover:text-primary" />
      </a>

      {/* قناة تيليغرام */}
      <a
        href={telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-border bg-surface p-4 transition hover:-translate-y-0.5 hover:border-sky-400/40 hover:shadow-glass"
      >
        <div className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full bg-sky-500/10 blur-2xl transition group-hover:scale-150" />
        <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-500 text-white shadow-lg transition group-hover:scale-110">
          <TelegramIcon className="h-7 w-7" />
        </span>
        <div className="relative min-w-0">
          <h3 className="font-display text-sm font-extrabold">انضمّ لقناتنا</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-text-muted">كل جديد أوّلاً بأوّل على تيليغرام</p>
        </div>
        <FontAwesomeIcon icon={faArrowLeft} className="relative mr-auto h-4 w-4 shrink-0 text-text-muted transition group-hover:-translate-x-1 group-hover:text-sky-500" />
      </a>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   زرّ تبديل الإشعارات — تشغيل/إيقاف (لا بطاقة كبيرة)
════════════════════════════════════════════════════════════ */
export function NotificationToggle() {
  const { user } = useAuth();
  const [state, setState] = useState<"unknown" | "on" | "off" | "unsupported">("unknown");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isPushSupported()) { setState("unsupported"); return; }
    try {
      setState(typeof Notification !== "undefined" && Notification.permission === "granted" ? "on" : "off");
    } catch { setState("off"); }
  }, []);

  async function toggle() {
    if (!user || busy || state === "unsupported" || state === "unknown") return;
    setBusy(true);
    try {
      if (state === "on") { await unsubscribePush(user.uid); setState("off"); }
      else { const ok = await subscribePush(user.uid); setState(ok ? "on" : "off"); }
    } finally { setBusy(false); }
  }

  if (state === "unsupported" || state === "unknown") return null;
  const on = state === "on";

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-right shadow-sm transition hover:shadow-glass disabled:opacity-60 ${
        on
          ? "border-secondary/30 bg-secondary/5"
          : "border-primary/30 bg-gradient-to-l from-primary/10 to-secondary/10"
      }`}
    >
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white shadow-lg transition ${on ? "bg-gradient-to-br from-emerald-500 to-teal-400" : "bg-gradient-to-br from-amber-500 to-orange-500"} ${busy ? "" : on ? "" : "animate-pulse"}`}>
        <FontAwesomeIcon icon={on ? faBell : faBellSlash} className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-extrabold">{on ? "الإشعارات مفعّلة ✓" : "فعّل إشعارات الموقع"}</h3>
        <p className="mt-0.5 text-[11px] leading-snug text-text-muted">
          {on ? "ستصلك الغرف الجديدة، الملخّصات، وردود الإدارة فوراً" : "لا تفوّت غرفة جديدة أو ملخّصاً أو ردّ الإدارة — فعّلها الآن"}
        </p>
      </div>
      {/* مفتاح التبديل */}
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-secondary" : "bg-border"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-0.5" : "left-[22px]"}`} />
      </span>
    </button>
  );
}
