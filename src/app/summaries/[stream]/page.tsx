import { ldJson } from "@/lib/ld-json";
import Link from "next/link";
import { StreamProgress, UnitProgress } from "@/features/summaries/summary-progress";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faBookOpen, faCalculator, faFilePdf, faHouse, faListCheck } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicBackButton } from "@/components/ui/public-back-button";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/features/guide/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import { PartnerCards, PartnerCredit } from "@/features/summaries/partner-block";
import { partnersOfTrack } from "@/features/summaries/partner-summaries";
import { SUMMARY_STREAMS, lessonsWord, streamBySlug, streamStats, subjectsOfStream, summaryLang, summaryPath, unitName } from "@/features/summaries/summaries";

export const dynamicParams = false;
export function generateStaticParams() { return SUMMARY_STREAMS.map((s) => ({ stream: s.slug })); }

type Props = { params: Promise<{ stream: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const stream = streamBySlug((await params).stream);
  if (!stream) return { title: "شعبة غير موجودة" };
  const st = streamStats(stream);
  const subjects = subjectsOfStream(stream).map((g) => g.subject);
  const title = `ملخصات بكالوريا ${stream.name} 2027 — كل المواد PDF`;
  const description = `${st.units} ملخّصاً مجّانياً لشعبة ${stream.name} (بكالوريا 2027): ${[...new Set(subjects)].slice(0, 5).join("، ")}… وحدةً بوحدة، تغطّي ${st.lessons} درساً من البرنامج. بلا حساب.`;
  const url = `/summaries/${stream.slug}`;
  return {
    title, description,
    keywords: [`ملخصات ${stream.name}`, `ملخصات بكالوريا ${stream.name} 2027`, `ملخص دروس ${stream.name} pdf`, ...[...new Set(subjects)].slice(0, 4).map((s) => `ملخص ${s} ${stream.name}`)],
    alternates: { canonical: url },
    openGraph: { images: OG_DEFAULT, type: "website", locale: "ar_DZ", url: absUrl(url), title, description, siteName: "BacZone" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function StreamSummaries({ params }: Props) {
  const stream = streamBySlug((await params).stream);
  if (!stream) { notFound(); return null; }
  const groups = subjectsOfStream(stream);
  const st = streamStats(stream);
  const url = `/summaries/${stream.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", name: `ملخصات بكالوريا شعبة ${stream.name}`, url: absUrl(url), inLanguage: "ar", isAccessibleForFree: true, educationalLevel: "السنة الثالثة ثانوي — بكالوريا" },
      { "@type": "ItemList", itemListElement: groups.flatMap((g) => g.units).map((s, i) => ({ "@type": "ListItem", position: i + 1, name: `${s.subject}: ${unitName(s)}`, url: absUrl(summaryPath(s)) })) },
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "الملخّصات", item: absUrl("/summaries") }, { "@type": "ListItem", position: 2, name: `شعبة ${stream.name}`, item: absUrl(url) }] },
    ],
  };
  return <>
    <PublicHeader />
    <main className="bz-sum bz-v9-guide min-h-screen bg-[var(--bz-bg)]" style={{ "--sum-color": stream.color } as React.CSSProperties}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex flex-wrap items-center gap-2 text-[11px] text-white/65"><FontAwesomeIcon icon={faHouse} className="h-3 w-3" /><Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span><Link href="/summaries" className="hover:text-white hover:underline">الملخّصات</Link><span>←</span><span className="font-bold text-white">{stream.name}</span></nav>
          <PublicBackButton fallbackHref="/summaries" fallbackLabel="الملخّصات" tone="dark" className="mt-4" />
          <div className="bz-guides-editorial-grid mt-6">
            <div>
              <span className="bz-guides-kicker"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> بكالوريا 2027</span>
              <h1 className="mt-4 max-w-3xl font-display text-[28px] font-extrabold leading-[1.25] text-white sm:text-[44px]">ملخّصات شعبة {stream.name}</h1>
              <p className="mt-4 max-w-2xl text-[14px] leading-[2] text-white/75 sm:text-[16px]">كل موادّ شعبة {stream.name} مرتّبة حسب معاملها، وفي كلّ مادّة ملخّص لكلّ وحدة من البرنامج يذكر دروسه بالضبط. افتح الوحدة التي تراجعها الآن.</p>
            </div>
            <div className="bz-guides-hero-stats"><div><b>{st.units}</b><span>ملخّص</span></div><div><b>{st.subjects}</b><span>مادّة</span></div><div><b>{st.lessons}</b><span>درس</span></div></div>
          </div>
          <div className="bz-sum-switch" role="navigation" aria-label="شعب أخرى">{SUMMARY_STREAMS.map((s) => <Link key={s.slug} href={`/summaries/${s.slug}`} aria-current={s.slug === stream.slug ? "page" : undefined}>{s.name}</Link>)}</div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          <StreamProgress lessons={[...new Set(groups.flatMap((g) => g.units.flatMap((u) => u.lessons)))]} streamName={stream.name} />
          <nav className="bz-sum-jump" aria-label="موادّ الشعبة">{groups.map((g) => <a key={g.track} href={`#${g.track}`}>{g.subject}{g.coef ? <small>معامل {g.coef}</small> : null}</a>)}</nav>
          {groups.map((g) => <section key={g.track} id={g.track} className="bz-sum-subject" aria-labelledby={`h-${g.track}`}>
            <div className="bz-sum-subject-head">
              <h2 id={`h-${g.track}`}>ملخّصات {g.subject}</h2>
              <span>{g.coef ? <b>معامل {g.coef}</b> : null}{g.units.length} وحدات · {lessonsWord(g.lessons)}</span>
            </div>
            <div className="bz-sum-units">
              {g.units.map((s) => <Link key={s.id} href={summaryPath(s, stream)} className="bz-sum-unit">
                <span className="bz-sum-unit-no">الوحدة {s.unitNo}</span>
                <h3 lang={summaryLang(s)} dir="auto">{unitName(s)}</h3>
                <span className="bz-sum-unit-meta"><FontAwesomeIcon icon={faFilePdf} /> {s.pages} ص · {lessonsWord(s.lessons.length)}</span>
                <UnitProgress lessons={s.lessons} />
              </Link>)}
            </div>
            {partnersOfTrack(g.track).length ? <div className="bz-sum-partner">
              <header><h3>ملخّصات إضافية</h3><PartnerCredit /></header>
              <PartnerCards items={partnersOfTrack(g.track)} />
            </div> : null}
          </section>)}
          <aside className="bz-guide-actions"><div><span>بعد المراجعة</span><h2>قِس أين وصلت</h2></div><div className="bz-guide-action-links">
            <Link href="/tools/tracker"><FontAwesomeIcon icon={faListCheck} className="h-3 w-3" /> متتبّع دروس {stream.name} <FontAwesomeIcon icon={faArrowLeft} className="ms-auto h-3 w-3" /></Link>
            <Link href={`/calculate/${stream.slug}`}><FontAwesomeIcon icon={faCalculator} className="h-3 w-3" /> احسب معدّل بكالوريا {stream.name} <FontAwesomeIcon icon={faArrowLeft} className="ms-auto h-3 w-3" /></Link>
            <Link href="/annales"><FontAwesomeIcon icon={faListCheck} className="h-3 w-3" /> حوليات {stream.name} بحلولها <FontAwesomeIcon icon={faArrowLeft} className="ms-auto h-3 w-3" /></Link>
            <Link href="/tools/exam-simulator"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> تدرّب على مواضيع البكالوريا <FontAwesomeIcon icon={faArrowLeft} className="ms-auto h-3 w-3" /></Link>
          </div></aside>
        </div>
      </PublicSidebarLayout>
    </main>
  </>;
}
