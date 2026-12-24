import Link from "next/link";
import type { Metadata } from "next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpRightFromSquare, faBookOpen, faHouse } from "@fortawesome/free-solid-svg-icons";
import { ldJson } from "@/lib/ld-json";
import { OG_DEFAULT } from "@/lib/seo";
import { PublicHeader } from "@/components/public-shell";
import { PublicBackButton } from "@/components/ui/public-back-button";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/features/guide/site-url";
import { PartnerCards } from "@/features/summaries/partner-block";
import { PARTNER, PARTNER_SUMMARIES, partnerSubjects } from "@/features/summaries/partner-summaries";

const TITLE = "ملخصات Study with Zack لبكالوريا 2027 — PDF مجانية";
const DESC = `${PARTNER_SUMMARIES.length} ملخّصاً لبكالوريا 2027 من إعداد Study with Zack: رياضيات وفيزياء وعلوم وفلسفة ولغات وتاريخ وجغرافيا، مع شرح ما يحتويه كلّ ملفّ وكيف تراجع به.`;

export const metadata: Metadata = {
  title: TITLE, description: DESC,
  keywords: ["study with zack", "ملخصات study with zack", "ملخصات بكالوريا 2027", "ملخصات الفصل الأول بكالوريا"],
  alternates: { canonical: PARTNER.path },
  openGraph: { images: OG_DEFAULT, type: "website", locale: "ar_DZ", url: absUrl(PARTNER.path), title: TITLE, description: DESC, siteName: "BacZone" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC },
};

export default function PartnerHub() {
  const groups = partnerSubjects();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", name: TITLE, description: DESC, url: absUrl(PARTNER.path), inLanguage: "ar", isAccessibleForFree: true, creator: { "@type": "Organization", name: PARTNER.name, url: PARTNER.telegram } },
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "الملخّصات", item: absUrl("/summaries") }, { "@type": "ListItem", position: 2, name: PARTNER.name, item: absUrl(PARTNER.path) }] },
    ],
  };
  return <>
    <PublicHeader />
    <main className="bz-sum bz-v9-guide min-h-screen bg-[var(--bz-bg)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-12">
          <nav aria-label="مسار التصفّح" className="flex flex-wrap items-center gap-2 text-[11px] text-white/65"><FontAwesomeIcon icon={faHouse} className="h-3 w-3" /><Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span><Link href="/summaries" className="hover:text-white hover:underline">الملخّصات</Link><span>←</span><span className="font-bold text-white" dir="ltr">{PARTNER.name}</span></nav>
          <PublicBackButton fallbackHref="/summaries" fallbackLabel="الملخّصات" tone="dark" className="mt-4" />
          <span className="bz-guides-kicker mt-6"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> بكالوريا 2027</span>
          <h1 className="mt-4 max-w-3xl font-display text-[28px] font-extrabold leading-[1.3] text-white sm:text-[42px]">ملخّصات <span dir="ltr">{PARTNER.name}</span></h1>
          <p className="mt-4 max-w-2xl text-[14px] leading-[2] text-white/75 sm:text-[16px]">{PARTNER_SUMMARIES.length} ملخّصاً نشرها للجميع في قناته على تيليغرام، مرتّبة هنا حسب المادّة. افتح أيّ ملخّص لتعرف ما فيه وتقرأه مباشرة.</p>
          <div className="bz-sum-actions"><a href={PARTNER.telegram} target="_blank" rel="noopener" className="bz-sum-primary">قناته على تيليغرام <FontAwesomeIcon icon={faArrowUpRightFromSquare} /></a></div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          <nav className="bz-sum-jump" aria-label="الموادّ">{groups.map((g, i) => <a key={g.subject} href={`#s${i + 1}`}>{g.subject}<small>{g.items.length}</small></a>)}</nav>
          {groups.map((g, i) => <section key={g.subject} id={`s${i + 1}`} className="bz-sum-subject" aria-labelledby={`h-s${i + 1}`}>
            <div className="bz-sum-subject-head"><h2 id={`h-s${i + 1}`}>{g.subject}</h2></div>
            <PartnerCards items={g.items} />
          </section>)}
          <section className="bz-sum-how" aria-labelledby="bz-partner-use">
            <h2 id="bz-partner-use">متى تستعمل هذه الملخّصات ومتى تستعمل ملخّصات BacZone؟</h2>
            <div className="bz-sum-prose">
              <p>ملخّصات BacZone تسير مع البرنامج وحدةً بوحدة، وتذكر دروس كلّ وحدة لتتابع ما أنهيته. وملخّصات Study with Zack مركّزة على محاور الفصل الأول، وفيها ملفّات لا تجدها عندنا في هذا الشكل: قالب المقالة الفلسفية، وقواعد الإنجليزية مرقّمة، والمكتسبات القبلية في الفيزياء والعلوم.</p>
              <p>ابدأ بملخّص واحد للوحدة ولا تجمع بين ملفّين في الجلسة نفسها. فإن بقيت فكرة غامضة فافتح الآخر، لأنّ صياغة مختلفة للفكرة قد تكفي لفهمها. وبعدها أغلق الملخّصين واكتب ما تتذكّره في نصف صفحة: ما لم تكتبه هو ما يجب أن تراجعه.</p>
              <p>المواضيع والتمارين المحلولة التي نشرها موجودة في <Link href="/resources">مصادر المكتبة</Link>.</p>
            </div>
          </section>
          <p className="bz-sum-note">الملفّات محفوظة عند ناشرها على Google Drive ونعرضها برابطها الأصلي. لطلب التعديل أو الحذف <Link href="/contact">راسلنا</Link>.</p>
        </div>
      </PublicSidebarLayout>
    </main>
  </>;
}
