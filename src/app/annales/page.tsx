import Link from "next/link";
import type { Metadata } from "next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faHouse, faFileLines, faStopwatch, faBookOpen, faArrowLeft } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicBackButton } from "@/components/ui/public-back-button";
import { absUrl } from "@/features/guide/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import { AnnalesBrowser } from "@/features/annales/annales-browser";
import { AnnalesGuide } from "@/features/annales/annales-guide";

/* ════════════════════════════════════════════════════════════
   /annales — حوليات البكالوريا بحلولها (2008–2026)
   الجدول نفسه الذي في التطبيق، مع «أنجزته» والتقدّم لكلّ مادّة.
════════════════════════════════════════════════════════════ */

const TITLE = "حوليات البكالوريا 2008–2026 بالحلول — كل الشعب والمواد";
const DESC = "مواضيع البكالوريا الجزائرية الرسمية من 2008 إلى 2026 بحلولها، لكل الشعب الستّ وكل المواد، مع الدورات الاستثنائية. علّم ما أنجزته وتابع تقدّمك، وتدرّب على أيّ موضوع بالتوقيت الرسمي.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  keywords: ["حوليات البكالوريا", "مواضيع البكالوريا مع الحل", "حوليات باك الجزائر", "مواضيع باك 2026", "BacZone"],
  alternates: { canonical: "/annales" },
  openGraph: { images: OG_DEFAULT, type: "website", locale: "ar_DZ", url: absUrl("/annales"), title: TITLE, description: DESC, siteName: "BacZone" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC },
};

export default function AnnalesPage() {
  return <>
    <PublicHeader />
    <main className="bz-v9-guide min-h-screen bg-[var(--bz-bg)]">
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex flex-wrap items-center gap-2 text-[11px] text-white/65">
            <FontAwesomeIcon icon={faHouse} className="h-3 w-3" />
            <Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span>
            <span className="font-bold text-white">الحوليات</span>
          </nav>
          <PublicBackButton fallbackHref="/" fallbackLabel="الرئيسية" tone="dark" className="mt-4" />
          <div className="bz-guides-editorial-grid mt-6">
            <div>
              <span className="bz-guides-kicker"><FontAwesomeIcon icon={faFileLines} className="h-3 w-3" /> مواضيع رسمية بحلولها</span>
              <h1 className="mt-4 max-w-3xl font-display text-[28px] font-extrabold leading-[1.25] text-white sm:text-[44px]">حوليات البكالوريا 2008–2026</h1>
              <p className="mt-4 max-w-2xl text-[14px] leading-[2] text-white/75 sm:text-[16px]">
                كلّ مواضيع البكالوريا الرسمية لشعبتك، مادّةً مادّة ودورةً دورة، مع الحلّ. علّم ما أنجزته فترى أين وصلت، وتدرّب على أيّ موضوع بالتوقيت الرسمي.
              </p>
            </div>
            <div className="bz-guides-hero-stats"><div><b>1273</b><span>موضوع</span></div><div><b>6</b><span>شعب</span></div><div><b>21</b><span>دورة</span></div></div>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-4xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
        <AnnalesBrowser />
        <AnnalesGuide />
        <aside className="bz-guide-actions mt-10"><div><span>بعد الحلّ</span><h2>من الموضوع إلى العلامة</h2></div><div className="bz-guide-action-links">
          <Link href="/tools/exam-simulator"><FontAwesomeIcon icon={faStopwatch} className="h-3 w-3" /> محاكاة البكالوريا بالتوقيت الرسمي <FontAwesomeIcon icon={faArrowLeft} className="ms-auto h-3 w-3" /></Link>
          <Link href="/summaries"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> ملخّصات كلّ الدروس <FontAwesomeIcon icon={faArrowLeft} className="ms-auto h-3 w-3" /></Link>
        </div></aside>
      </div>
    </main>
  </>;
}
