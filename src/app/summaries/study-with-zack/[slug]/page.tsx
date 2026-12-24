import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBookOpen, faCircleInfo, faDownload, faFilePdf, faHouse } from "@fortawesome/free-solid-svg-icons";
import { OG_DEFAULT } from "@/lib/seo";
import { PublicHeader } from "@/components/public-shell";
import { PublicBackButton } from "@/components/ui/public-back-button";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/features/guide/site-url";
import { PartnerCredit } from "@/features/summaries/partner-block";
import {
  PARTNER, PARTNER_SUMMARIES, partnerBySlug, partnerDownload, partnerPath, partnerPreview, partnerView,
} from "@/features/summaries/partner-summaries";
import { pagesWord, streamsLabel, summaryBySlug, summaryLang, summaryPath, unitName } from "@/features/summaries/summaries";

/* صفحة ملخّص واحد من إعداد Study with Zack. خارج الفهرسة: نصّها قصير،
   والصفحة المفهرسة هي الجامعة `/summaries/study-with-zack`. */
export const dynamicParams = false;
export function generateStaticParams() { return PARTNER_SUMMARIES.map((p) => ({ slug: p.slug })); }

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = partnerBySlug((await params).slug);
  if (!p) return { title: "ملخّص غير موجود" };
  const title = `${p.title} — ملخص ${PARTNER.name}`;
  return {
    title, description: p.about,
    robots: { index: false, follow: true },
    alternates: { canonical: partnerPath(p) },
    openGraph: { images: OG_DEFAULT, type: "article", locale: "ar_DZ", url: absUrl(partnerPath(p)), title, description: p.about, siteName: "BacZone" },
  };
}

export default async function PartnerSummaryPage({ params }: Props) {
  const p = partnerBySlug((await params).slug);
  if (!p) { notFound(); return null; }
  const ours = p.units.map(summaryBySlug).filter((s) => !!s);
  const rest = PARTNER_SUMMARIES.filter((x) => x.subject === p.subject);
  return <>
    <PublicHeader />
    <main className="bz-sum bz-v9-guide min-h-screen bg-[var(--bz-bg)]">
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex flex-wrap items-center gap-2 text-[11px] text-white/65"><FontAwesomeIcon icon={faHouse} className="h-3 w-3" /><Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span><Link href="/summaries" className="hover:text-white hover:underline">الملخّصات</Link><span>←</span><Link href={PARTNER.path} className="font-bold text-white hover:underline" dir="ltr">{PARTNER.name}</Link></nav>
          <PublicBackButton fallbackHref={PARTNER.path} fallbackLabel={PARTNER.name} tone="dark" className="mt-4" />
          <span className="bz-guides-kicker mt-6"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> {p.subject}</span>
          <h1 className="mt-4 max-w-4xl font-display text-[26px] font-extrabold leading-[1.35] text-white sm:text-[40px]">{p.title}</h1>
          <p className="mt-3 text-[14px] text-white/85"><PartnerCredit /></p>
          <div className="bz-sum-meta"><span><FontAwesomeIcon icon={faFilePdf} /> {pagesWord(p.pages)} PDF</span><span>مجّاني</span></div>
          <div className="bz-sum-actions">
            <a href={partnerView(p)} target="_blank" rel="noopener" className="bz-sum-primary"><FontAwesomeIcon icon={faFilePdf} /> افتح الملخّص</a>
            <a href={partnerDownload(p)} rel="noopener" className="bz-sum-secondary"><FontAwesomeIcon icon={faDownload} /> تحميل PDF</a>
          </div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          <div className="bz-sum-detail">
            <article>
              <section className="bz-sum-card" aria-labelledby="bz-sum-about">
                <h2 id="bz-sum-about">ماذا في هذا الملخّص؟</h2>
                <p>{p.about}</p>
                <ol className="bz-sum-lessons">{p.points.map((x, i) => <li key={x}><span>{String(i + 1).padStart(2, "0")}</span><div><b>{x}</b></div></li>)}</ol>
              </section>
              <section className="bz-sum-card" aria-labelledby="bz-sum-tip"><h2 id="bz-sum-tip">نصيحة للمراجعة</h2><p>{p.tip}</p></section>
              <section className="bz-sum-embed" aria-label="معاينة الملخّص"><iframe src={partnerPreview(p)} title={`معاينة: ${p.title}`} loading="lazy" allow="autoplay" /></section>
            </article>
            <aside className="bz-sum-side">
              {ours.length ? <div className="bz-sum-card">
                <h2>ملخّص BacZone للوحدة نفسها</h2>
                <ul className="bz-sum-toc">{ours.map((s) => <li key={s.id}><Link href={summaryPath(s)}><span>{s.unitNo}</span><b><span lang={summaryLang(s)} dir="auto" className="is-plain">{unitName(s)}</span>{ours.length > 1 ? <small> · {streamsLabel(s)}</small> : null}</b></Link></li>)}</ul>
              </div> : null}
              {rest.length > 1 ? <div className="bz-sum-card">
                <h2>ملخّصاته في {p.subject}</h2>
                <ul className="bz-sum-toc">{rest.map((x, i) => <li key={x.slug}><Link href={partnerPath(x)} prefetch={false} aria-current={x.slug === p.slug ? "page" : undefined}><span>{i + 1}</span><b>{x.title}</b></Link></li>)}</ul>
              </div> : null}
              <p className="bz-sum-note"><FontAwesomeIcon icon={faCircleInfo} /><span>الملفّ محفوظ عند ناشره على Google Drive ونعرضه برابطه الأصلي. لطلب التعديل أو الحذف <Link href="/contact">راسلنا</Link>.</span></p>
            </aside>
          </div>
        </div>
      </PublicSidebarLayout>
    </main>
  </>;
}
