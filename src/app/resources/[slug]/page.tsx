import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBookOpen, faDownload, faFilePdf, faFolderOpen, faHouse, faArrowUpRightFromSquare, faCircleInfo, faListUl } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicBackButton } from "@/components/ui/public-back-button";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/lib/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import {
  downloadUrl, driveRef, getLibraryPage, getLibraryPages, parseBody, previewUrl, resourcePath,
} from "@/features/library/library-seo";

/* صفحة مصدر من المكتبة، عامّة وقابلة للفهرسة. المحتوى من `librarySeo`
   (يكتبه الأدمن)، والملفّ من سجلّ المكتبة نفسه — راجع library-seo.ts. */

export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getLibraryPage(slug);
  if (!p) return { title: "المصدر غير موجود", robots: { index: false, follow: true } };
  const url = resourcePath(p);
  return {
    title: { absolute: p.seoTitle },
    description: p.description,
    keywords: p.keywords?.length ? p.keywords : undefined,
    alternates: { canonical: url },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
    openGraph: {
      images: OG_DEFAULT, type: "article", locale: "ar_DZ", url: absUrl(url), siteName: "BacZone",
      title: p.seoTitle, description: p.description,
      publishedTime: p.publishedAt ? new Date(p.publishedAt).toISOString() : undefined,
      modifiedTime: new Date(p.updatedAt).toISOString(),
    },
    twitter: { card: "summary_large_image", title: p.seoTitle, description: p.description },
  };
}

function fmtDate(ms: number) {
  return new Intl.DateTimeFormat("ar-DZ", { year: "numeric", month: "long", day: "numeric", timeZone: "Africa/Algiers" }).format(ms);
}

/* رابط صاحب الملفّ (قناته مثلاً) يُكتب في «المصدر» نصّاً فيظهر قابلاً للضغط */
function SourceText({ text }: { text: string }) {
  return <>{text.split(/(https:\/\/[^\s،]+)/).map((part, i) => i % 2
    ? <a key={i} href={part} target="_blank" rel="noopener" dir="ltr" className="inline-block font-bold text-primary hover:underline">{part.replace("https://", "")}</a>
    : part)}</>;
}

export default async function ResourcePage({ params }: Props) {
  const { slug } = await params;
  const p = await getLibraryPage(slug);
  if (!p) notFound();
  // الرابط التلقائي لمصدر صار له رابط مكتوب: تحويل نهائي فلا تتكرّر الصفحة
  if (p.slug !== slug) permanentRedirect(resourcePath(p));

  const all = await getLibraryPages();
  const related = all.filter((x) => x.id !== p.id && x.subject === p.subject).slice(0, 8);
  const preview = previewUrl(p.fileUrl);
  const dl = downloadUrl(p.fileUrl);
  const isFolder = driveRef(p.fileUrl)?.kind === "folder";
  const blocks = parseBody(p.body);
  const url = absUrl(resourcePath(p));

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LearningResource",
        "@id": `${url}#resource`,
        name: p.h1,
        headline: p.seoTitle,
        description: p.description,
        url,
        inLanguage: "ar",
        learningResourceType: isFolder ? "مجموعة ملفّات PDF" : "ملفّ PDF",
        educationalLevel: "السنة الثالثة ثانوي — بكالوريا",
        isAccessibleForFree: true,
        about: { "@type": "Thing", name: p.subjectLabel },
        ...(p.streams?.length ? { audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: p.streams.map((s) => `شعبة ${s}`).join("، ") } } : {}),
        ...(p.keywords?.length ? { keywords: p.keywords.join("، ") } : {}),
        ...(p.contents?.length ? { hasPart: p.contents.map((name) => ({ "@type": "CreativeWork", name })) } : {}),
        ...(p.source ? { creditText: p.source } : {}),
        datePublished: new Date(p.publishedAt ?? p.createdAt).toISOString(),
        dateModified: new Date(p.updatedAt).toISOString(),
        publisher: { "@type": "Organization", name: "BacZone", url: absUrl("/") },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: absUrl("/") },
          { "@type": "ListItem", position: 2, name: "مكتبة البكالوريا", item: absUrl("/resources") },
          { "@type": "ListItem", position: 3, name: p.subjectLabel, item: absUrl(`/resources#${p.subject}`) },
          { "@type": "ListItem", position: 4, name: p.h1, item: url },
        ],
      },
    ],
  };

  return <>
    <PublicHeader />
    <main className="bz-v9-guide min-h-screen bg-[var(--bz-bg)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex flex-wrap items-center gap-2 text-[11px] text-white/65">
            <FontAwesomeIcon icon={faHouse} className="h-3 w-3" />
            <Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span>
            <Link href="/resources" className="hover:text-white hover:underline">مكتبة البكالوريا</Link><span>←</span>
            <Link href={`/resources#${p.subject}`} className="font-bold text-white hover:underline">{p.subjectLabel}</Link>
          </nav>
          <PublicBackButton fallbackHref={`/resources#${p.subject}`} fallbackLabel={p.subjectLabel} tone="dark" className="mt-4" />
          <span className="bz-guides-kicker mt-6"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> {p.subjectLabel}{p.chapter ? ` · ${p.chapter}` : ""}</span>
          <h1 className="mt-4 max-w-4xl font-display text-[24px] font-extrabold leading-[1.35] text-white sm:text-[36px]">{p.h1}</h1>
          <p className="mt-3 max-w-3xl text-[14px] leading-7 text-white/80">{p.description}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-[12px] font-bold text-white/85">
            <span className="rounded-full bg-white/10 px-3 py-1"><FontAwesomeIcon icon={isFolder ? faFolderOpen : faFilePdf} className="ml-1 h-3 w-3" />{isFolder ? `مجلّد${p.contents?.length ? ` · ${p.contents.length} ملفّ` : ""}` : "ملفّ PDF"}</span>
            <span className="rounded-full bg-white/10 px-3 py-1">مجّاني</span>
            {p.streams?.map((s) => <span key={s} className="rounded-full bg-white/10 px-3 py-1">شعبة {s}</span>)}
            <span className="rounded-full bg-white/10 px-3 py-1">محدَّث {fmtDate(p.updatedAt)}</span>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={p.fileUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-primary hover:opacity-90">
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="h-3.5 w-3.5" /> {isFolder ? "افتح المجلّد" : "افتح الملفّ"}
            </a>
            {dl && (
              <a href={dl} rel="noopener nofollow" className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-5 py-3 text-sm font-extrabold text-white hover:bg-white/10">
                <FontAwesomeIcon icon={faDownload} className="h-3.5 w-3.5" /> تحميل PDF
              </a>
            )}
          </div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <article className="min-w-0 space-y-6">
              <section className="rounded-2xl border border-border bg-surface p-5 sm:p-7" aria-label="عن هذا المصدر">
                <div className="space-y-4 text-[15px] leading-8 text-text-primary">
                  {blocks.map((b, i) =>
                    b.t === "h" ? <h2 key={i} className="pt-2 font-display text-lg font-extrabold">{b.text}</h2>
                    : b.t === "ul" ? <ul key={i} className="list-disc space-y-1 pr-6">{b.items.map((x, j) => <li key={j}>{x}</li>)}</ul>
                    : <p key={i}>{b.text}</p>,
                  )}
                </div>
              </section>

              {p.contents?.length ? (
                <section className="rounded-2xl border border-border bg-surface p-5 sm:p-7" aria-labelledby="bz-res-contents">
                  <h2 id="bz-res-contents" className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold"><FontAwesomeIcon icon={faListUl} className="h-4 w-4 text-primary" /> محتوى {isFolder ? "المجلّد" : "الملفّ"}</h2>
                  <ol className="space-y-2 text-[14px]">
                    {p.contents.map((c, i) => (
                      <li key={i} className="flex gap-3 rounded-xl bg-[var(--bz-bg)] px-3 py-2">
                        <span className="font-bold text-primary">{String(i + 1).padStart(2, "0")}</span><span dir="auto">{c}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}

              {preview && (
                <section className="overflow-hidden rounded-2xl border border-border bg-surface" aria-label="معاينة">
                  <iframe src={preview} title={`معاينة: ${p.h1}`} loading="lazy" className="block h-[70vh] min-h-[420px] w-full bg-white" allow="autoplay" />
                </section>
              )}

              {p.source && (
                <p className="flex items-start gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-[13px] text-text-muted">
                  <FontAwesomeIcon icon={faCircleInfo} className="mt-1 h-3.5 w-3.5 shrink-0" />
                  <span>المصدر: <SourceText text={p.source} />. الملفّ محفوظ عند ناشره على Google Drive ونعرضه برابطه الأصلي. لطلب التعديل أو الحذف <Link href="/contact" className="font-bold text-primary hover:underline">راسلنا</Link>.</span>
                </p>
              )}
            </article>

            <aside className="space-y-4">
              <div className="rounded-2xl border border-border bg-surface p-5">
                <h2 className="mb-3 font-display text-base font-extrabold">مصادر أخرى في {p.subjectLabel}</h2>
                {related.length ? (
                  <ul className="space-y-2 text-[13px]">
                    {related.map((r) => <li key={r.id}><Link href={resourcePath(r)} className="block rounded-lg px-2 py-1.5 font-bold hover:bg-primary/10 hover:text-primary">{r.h1}</Link></li>)}
                  </ul>
                ) : <p className="text-[13px] text-text-muted">قريباً.</p>}
                <Link href={`/resources#${p.subject}`} className="mt-3 inline-block text-[13px] font-bold text-primary hover:underline">كلّ مصادر {p.subjectLabel} ←</Link>
              </div>
              <div className="rounded-2xl border border-border bg-surface p-5 text-[13px] leading-7">
                <h2 className="mb-2 font-display text-base font-extrabold">أكمل مراجعتك</h2>
                <p>ملخّصات BacZone وحدةً بوحدة في <Link href="/summaries" className="font-bold text-primary hover:underline">صفحة الملخّصات</Link>، ومواضيع البكالوريا السابقة في <Link href="/annales" className="font-bold text-primary hover:underline">الحوليات</Link>، واحسب معدّلك المتوقّع في <Link href="/calculate" className="font-bold text-primary hover:underline">حاسبة المعدّل</Link>.</p>
              </div>
            </aside>
          </div>
        </div>
      </PublicSidebarLayout>
    </main>
  </>;
}
