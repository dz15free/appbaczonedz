import Link from "next/link";
import type { Metadata } from "next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBookOpen, faFilePdf, faFolderOpen, faHouse } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/lib/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import { SUBJECT_LABELS, driveRef, getLibraryPages, resourcePath, type LibraryPage } from "@/features/library/library-seo";

/* فهرس المكتبة العامّة: كلّ مصدر منشور مجمَّعاً حسب المادّة. يربط
   الصفحات ببعضها (الزاحف يصل إليها من هنا لا من الخريطة وحدها). */

export const revalidate = 3600;

const TITLE = "مكتبة البكالوريا 2027: ملخصات ومواضيع وباقات PDF مجانية لكل المواد | BacZone";
const DESCRIPTION = "مكتبة مجانية لتلاميذ البكالوريا في الجزائر: ملخصات الدروس، باقات عقبة بن نافع، اختبارات ومواضيع مع الحل بصيغة PDF، مرتّبة حسب المادة والشعبة.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/resources" },
  robots: { index: true, follow: true },
  openGraph: { images: OG_DEFAULT, type: "website", locale: "ar_DZ", url: absUrl("/resources"), siteName: "BacZone", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default async function ResourcesHub() {
  const pages = await getLibraryPages();
  const groups = new Map<string, LibraryPage[]>();
  for (const p of pages) groups.set(p.subject, [...(groups.get(p.subject) ?? []), p]);
  const order = Object.keys(SUBJECT_LABELS);
  const subjects = [...groups.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "مكتبة البكالوريا — BacZone",
    description: DESCRIPTION,
    url: absUrl("/resources"),
    inLanguage: "ar",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: pages.length,
      itemListElement: pages.slice(0, 200).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absUrl(resourcePath(p)), name: p.h1 })),
    },
  };

  return <>
    <PublicHeader />
    <main className="bz-v9-guide min-h-screen bg-[var(--bz-bg)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex items-center gap-2 text-[11px] text-white/65">
            <FontAwesomeIcon icon={faHouse} className="h-3 w-3" /><Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span><span className="font-bold text-white">مكتبة البكالوريا</span>
          </nav>
          <span className="bz-guides-kicker mt-6"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> {pages.length} مصدراً مجانياً</span>
          <h1 className="mt-4 max-w-4xl font-display text-[26px] font-extrabold leading-[1.3] text-white sm:text-[40px]">مكتبة البكالوريا: ملخصات ومواضيع PDF لكل المواد</h1>
          <p className="mt-3 max-w-3xl text-[14px] leading-7 text-white/80">{DESCRIPTION}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {subjects.map((s) => <a key={s} href={`#${s}`} className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-bold text-white hover:bg-white/20">{SUBJECT_LABELS[s] ?? s} ({groups.get(s)!.length})</a>)}
          </div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <div className="mx-auto w-full max-w-6xl space-y-8 px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          {subjects.map((s) => (
            <section key={s} id={s} className="scroll-mt-24" aria-labelledby={`h-${s}`}>
              <h2 id={`h-${s}`} className="mb-3 font-display text-xl font-extrabold">{SUBJECT_LABELS[s] ?? s}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {groups.get(s)!.map((p) => (
                  <li key={p.id}>
                    <Link href={resourcePath(p)} className="flex h-full gap-3 rounded-2xl border border-border bg-surface p-4 transition hover:border-primary">
                      <FontAwesomeIcon icon={driveRef(p.fileUrl)?.kind === "folder" ? faFolderOpen : faFilePdf} className="mt-1 h-5 w-5 shrink-0 text-primary" />
                      <span className="min-w-0">
                        <b className="block text-[14px] leading-6">{p.h1}</b>
                        <span className="mt-1 line-clamp-2 block text-[12px] leading-5 text-text-muted">{p.description}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!pages.length && <p className="py-16 text-center text-sm text-text-muted">لا مصادر منشورة بعد.</p>}
        </div>
      </PublicSidebarLayout>
    </main>
  </>;
}
