import { ldJson } from "@/lib/ld-json";
import Link from "next/link";
import { LessonToggle } from "@/features/summaries/summary-progress";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faArrowRight, faBookOpen, faDownload, faFilePdf, faHouse, faListCheck, faCircleInfo } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicBackButton } from "@/components/ui/public-back-button";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/features/guide/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import { sanitizeArticle } from "@/features/blog/sanitize";
import { renderArticleMath } from "@/features/blog/math";
import SUMMARY_TEXT from "@/features/summaries/summaries-content.json";
import "katex/dist/katex.min.css";
import { PartnerCards, PartnerCredit } from "@/features/summaries/partner-block";
import { partnersOfUnit } from "@/features/summaries/partner-summaries";
import {
  SUMMARIES, lessonsOf, lessonsWord, pagesWord, streamByName, streamBySlug, subjectsOfStream, summaryBySlug,
  summaryDescription, summaryFile, summaryLang, summaryPath, summarySeoTitle, unitName,
} from "@/features/summaries/summaries";

/* صفحة ملخّص وحدة. تُبنى تحت كلّ شعبة يخدمها الملخّص (المسار يحفظ سياق
   التلميذ: الرجوع والوحدة التالية من شعبته)، والـcanonical واحد. */
export const dynamicParams = false;
export function generateStaticParams() {
  return SUMMARIES.flatMap((s) => s.streams.map((name) => ({ stream: streamByName(name)!.slug, slug: s.slug })));
}

type Props = { params: Promise<{ stream: string; slug: string }> };

function resolve(p: { stream: string; slug: string }) {
  const s = summaryBySlug(p.slug);
  const stream = streamBySlug(p.stream);
  if (!s || !stream || !s.streams.includes(stream.name)) return null;
  return { s, stream };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = resolve(await params);
  if (!r) return { title: "ملخّص غير موجود" };
  const { s } = r;
  const title = summarySeoTitle(s);
  const description = summaryDescription(s);
  const url = summaryPath(s);
  return {
    title, description,
    keywords: [`ملخص ${unitName(s)}`, `ملخص ${s.subject} بكالوريا`, ...s.streams.map((x) => `ملخص ${s.subject} ${x}`), ...lessonsOf(s).slice(0, 5).map((l) => `ملخص درس ${l.title}`)],
    alternates: { canonical: url },
    openGraph: { images: OG_DEFAULT, type: "article", locale: "ar_DZ", url: absUrl(url), title, description, siteName: "BacZone", modifiedTime: s.updatedAt },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function SummaryPage({ params }: Props) {
  const r = resolve(await params);
  if (!r) { notFound(); return null; }
  const { s, stream } = r;
  const lessons = lessonsOf(s);
  const file = summaryFile(s);
  const lang = summaryLang(s);
  const group = subjectsOfStream(stream).find((g) => g.track === s.track)!;
  const at = group.units.findIndex((u) => u.id === s.id);
  const prev = group.units[at - 1];
  const next = group.units[at + 1];
  const partners = partnersOfUnit(s.slug);
  const description = summaryDescription(s);
  /* نصّ الملخّص نفسه في الصفحة، لا داخل PDF وحده: هو ما يقرؤه الزائر على الهاتف
     وما يراه Google ومراجع AdSense. يُولَّد من مصدر الـPDF نفسه (المكتبة). */
  const raw = (SUMMARY_TEXT as Record<string, string>)[s.slug];
  const bodyHtml = raw ? renderArticleMath(sanitizeArticle(raw)) : "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LearningResource",
        name: `ملخص ${unitName(s)} — ${s.subject}`,
        description,
        url: absUrl(summaryPath(s)),
        inLanguage: lang,
        learningResourceType: "ملخّص درس",
        educationalLevel: "السنة الثالثة ثانوي — بكالوريا 2027",
        isAccessibleForFree: true,
        about: { "@type": "Thing", name: s.subject },
        teaches: lessons.map((l) => l.title),
        audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: s.streams.map((x) => `شعبة ${x}`).join("، ") },
        encoding: { "@type": "MediaObject", contentUrl: absUrl(file), encodingFormat: "application/pdf" },
        numberOfPages: s.pages,
        version: s.version,
        datePublished: s.addedAt,
        dateModified: s.updatedAt,
        author: { "@type": "Organization", name: "BacZone" },
        publisher: { "@type": "Organization", name: "BacZone", url: absUrl("/") },
      },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "الملخّصات", item: absUrl("/summaries") },
        { "@type": "ListItem", position: 2, name: `شعبة ${stream.name}`, item: absUrl(`/summaries/${stream.slug}`) },
        { "@type": "ListItem", position: 3, name: `${s.subject}: ${unitName(s)}`, item: absUrl(summaryPath(s)) },
      ] },
    ],
  };
  return <>
    <PublicHeader />
    <main className="bz-sum bz-v9-guide min-h-screen bg-[var(--bz-bg)]" style={{ "--sum-color": stream.color } as React.CSSProperties}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex flex-wrap items-center gap-2 text-[11px] text-white/65"><FontAwesomeIcon icon={faHouse} className="h-3 w-3" /><Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span><Link href="/summaries" className="hover:text-white hover:underline">الملخّصات</Link><span>←</span><Link href={`/summaries/${stream.slug}`} className="hover:text-white hover:underline">{stream.name}</Link><span>←</span><Link href={`/summaries/${stream.slug}#${s.track}`} className="font-bold text-white hover:underline">{s.subject}</Link></nav>
          <PublicBackButton fallbackHref={`/summaries/${stream.slug}#${s.track}`} fallbackLabel={s.subject} tone="dark" className="mt-4" />
          <span className="bz-guides-kicker mt-6"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> {s.subject} · الوحدة {s.unitNo}</span>
          <h1 lang={lang} dir="auto" className="mt-4 max-w-4xl font-display text-[26px] font-extrabold leading-[1.3] text-white sm:text-[40px]">{unitName(s)}</h1>
          <p className="mt-3 text-[14px] font-bold text-white/80">ملخّص الوحدة — بكالوريا 2027</p>
          <div className="bz-sum-meta">
            <span><FontAwesomeIcon icon={faFilePdf} /> {pagesWord(s.pages)} PDF</span>
            <span>{lessonsWord(lessons.length)}</span>
            {s.coef[stream.name] ? <span>معامل {s.coef[stream.name]} في {stream.name}</span> : null}
            <span>محدَّث {s.updatedAt}</span>
          </div>
          <div className="bz-sum-actions">
            <a href={file} target="_blank" rel="noopener" className="bz-sum-primary"><FontAwesomeIcon icon={faFilePdf} /> اقرأ الملخّص</a>
            <a href={file} download={`BacZone-${s.slug}.pdf`} className="bz-sum-secondary"><FontAwesomeIcon icon={faDownload} /> تحميل PDF</a>
          </div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          <div className="bz-sum-detail">
            <article>
              <section className="bz-sum-card" aria-labelledby="bz-sum-about">
                <h2 id="bz-sum-about">ماذا يغطّي هذا الملخّص؟</h2>
                {/* الوصف الكامل يخلط عناوين أجنبية بنصّ عربي فيضطرب ترتيبه: للّغات الأجنبية مقدّمة قصيرة والعناوين في القائمة */}
                <p>{lang === "ar" ? description : `ملخّص ${s.subject} لبكالوريا 2027 — الوحدة ${s.unitNo}، في ${pagesWord(s.pages)} PDF مجّانية. دروسه:`}</p>
                <ol className="bz-sum-lessons">{lessons.map((l, i) => <li key={l.id}><span>{String(i + 1).padStart(2, "0")}</span><div><b lang={lang} dir="auto">{l.title}</b>{l.unit && l.unit !== s.unit ? <small lang={lang} dir="auto">{l.unit}</small> : null}</div><LessonToggle id={l.id} title={l.title} /></li>)}</ol>
              </section>
              {bodyHtml ? <section className="bz-sum-card bz-sum-text" aria-labelledby="bz-sum-text-h" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
                <h2 id="bz-sum-text-h">{lang === "ar" ? "نصّ الملخّص" : ({ fr: "Le résumé", en: "The summary", es: "El resumen", de: "Die Zusammenfassung", it: "Il riassunto" } as Record<string, string>)[lang]}</h2>
                <div className="bz-article" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
              </section> : null}
              <section className="bz-sum-viewer" aria-label="معاينة الملخّص">
                <object data={file} type="application/pdf" aria-label={`ملخص ${unitName(s)}`}>
                  <p>لا يعرض متصفّحك الملفّ هنا. <a href={file} target="_blank" rel="noopener">افتح الملخّص PDF</a>.</p>
                </object>
              </section>
              {partners.length ? <section className="bz-sum-partner" aria-label="ملخّصات إضافية لهذه الوحدة">
                <header><h3>ملخّصات إضافية لهذه الوحدة</h3><PartnerCredit /></header>
                <PartnerCards items={partners} />
              </section> : null}
              <nav className="bz-sum-pager" aria-label="وحدات المادّة">
                {prev ? <Link href={summaryPath(prev, stream)}><FontAwesomeIcon icon={faArrowRight} /><span><small>الوحدة السابقة</small><b lang={lang} dir="auto">{unitName(prev)}</b></span></Link> : <span />}
                {next ? <Link href={summaryPath(next, stream)} className="is-next"><span><small>الوحدة التالية</small><b lang={lang} dir="auto">{unitName(next)}</b></span><FontAwesomeIcon icon={faArrowLeft} /></Link> : <span />}
              </nav>
            </article>
            <aside className="bz-sum-side">
              <div className="bz-sum-card">
                <h2>وحدات {s.subject}</h2>
                <ul className="bz-sum-toc">{group.units.map((u) => <li key={u.id}><Link href={summaryPath(u, stream)} aria-current={u.id === s.id ? "page" : undefined}><span>{u.unitNo}</span><b lang={lang} dir="auto">{unitName(u)}</b></Link></li>)}</ul>
              </div>
              {s.streams.length > 1 && <div className="bz-sum-card">
                <h2>شعب هذا الملخّص</h2>
                <div className="bz-sum-chips">{s.streams.map((x) => { const st = streamByName(x)!; return <Link key={x} href={`/summaries/${st.slug}`}>{x}</Link>; })}</div>
              </div>}
              <div className="bz-sum-card">
                <h2><FontAwesomeIcon icon={faListCheck} /> بعد القراءة</h2>
                <p>علّم دروس هذه الوحدة التي أتقنتها في <Link href="/tools/tracker">متتبّع الدروس</Link>، ثمّ تدرّب على <Link href="/tools/exam-simulator">مواضيع البكالوريا</Link>.</p>
              </div>
              <p className="bz-sum-note"><FontAwesomeIcon icon={faCircleInfo} /> محتوى أصلي من إعداد BacZone (النسخة {s.version}). قد يفوتنا خطأ: إن وجدته <Link href="/contact">أخبرنا</Link> ونصحّحه في الرابط نفسه.</p>
            </aside>
          </div>
        </div>
      </PublicSidebarLayout>
    </main>
  </>;
}
