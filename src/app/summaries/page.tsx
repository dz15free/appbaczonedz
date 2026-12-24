import { ldJson } from "@/lib/ld-json";
import Link from "next/link";
import type { Metadata } from "next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faBookOpen, faFilePdf, faHouse, faListCheck, faLayerGroup } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/features/guide/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import { PARTNER, PARTNER_SUMMARIES } from "@/features/summaries/partner-summaries";
import { SUMMARIES, SUMMARY_STREAMS, streamStats, subjectsOfStream } from "@/features/summaries/summaries";

/* ════════════════════════════════════════════════════════════
   /summaries — «اختر شعبتك وابدأ بالمراجعة»
   صفحة عامّة مفتوحة للجميع (بلا حساب) ومُفهرَسة: بطاقات الشعب الستّ،
   كلّ بطاقة تقود إلى موادّ الشعبة ووحداتها.
════════════════════════════════════════════════════════════ */

const TITLE = "ملخصات البكالوريا 2027 لكل الشعب — PDF مجانية";
const DESC = `${SUMMARIES.length} ملخّصاً مجّانياً لبكالوريا 2027 في الجزائر، وحدةً بوحدة لكل مواد الشعب الستّ: علوم تجريبية، رياضيات، تقني رياضي، تسيير واقتصاد، آداب وفلسفة، لغات أجنبية. اختر شعبتك وابدأ المراجعة.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  keywords: ["ملخصات البكالوريا", "ملخصات باك 2027", "ملخص دروس البكالوريا pdf", "ملخصات السنة الثالثة ثانوي", "ملخصات بكالوريا الجزائر", "BacZone"],
  alternates: { canonical: "/summaries" },
  openGraph: { images: OG_DEFAULT, type: "website", locale: "ar_DZ", url: absUrl("/summaries"), title: TITLE, description: DESC, siteName: "BacZone" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC },
};

const FAQ = [
  { q: "هل ملخصات BacZone مجانية؟", a: "نعم، كلّها مجّانية ومفتوحة للجميع: تقرؤها أو تحمّلها بصيغة PDF دون إنشاء حساب." },
  { q: "هل الملخصات مطابقة لبرنامج البكالوريا الحالي؟", a: "كلّ ملخّص مربوط بدروس البرنامج كما في التدرّجات السنوية الرسمية للسنة الثالثة ثانوي، ويُذكر في صفحته الدروس التي يغطّيها بالضبط." },
  { q: "لماذا تختلف ملخصات المادة نفسها من شعبة لأخرى؟", a: "لأنّ برنامج المادة يختلف: رياضيات شعبة الرياضيات ليست رياضيات الآداب. لذلك تجد لكل شعبة ملخّصات برنامجها، وتظهر المادة المشتركة (كالعلوم الإسلامية) في كل الشعب المعنية." },
  { q: "كيف أراجع بالملخصات بفعالية؟", a: "اقرأ الدرس أوّلاً من كتابك أو أستاذك، ثمّ استعمل ملخّص الوحدة للتثبيت قبل حلّ التمارين، وعلّم الدروس التي أتقنتها في متتبّع الدروس لترى ما بقي." },
  { q: "وجدت خطأ في ملخص، ماذا أفعل؟", a: "ملخّصات BacZone من إعدادنا وقد يفوتها خطأ، وملخّصات Study with Zack مكتوب عليها اسمه. راسلنا من صفحة «اتصل بنا» مع اسم الملخّص والصفحة، ونصحّحه وتُحدَّث النسخة في الرابط نفسه." },
];

export default function SummariesHub() {
  const lessons = SUMMARIES.reduce((n, s) => n + s.lessons.length, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", name: TITLE, description: DESC, url: absUrl("/summaries"), inLanguage: "ar", isAccessibleForFree: true, publisher: { "@type": "Organization", name: "BacZone" } },
      { "@type": "ItemList", itemListElement: SUMMARY_STREAMS.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: `ملخصات شعبة ${s.name}`, url: absUrl(`/summaries/${s.slug}`) })) },
      { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "الرئيسية", item: absUrl("/") }, { "@type": "ListItem", position: 2, name: "الملخّصات", item: absUrl("/summaries") }] },
    ],
  };
  return <>
    <PublicHeader />
    <main className="bz-sum bz-v9-guide min-h-screen bg-[var(--bz-bg)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <header className="bz-guides-editorial-hero bz-v9-tool-hero">
        <div className="mx-auto w-full max-w-6xl px-5 py-9 sm:px-6 sm:py-14">
          <nav aria-label="مسار التصفّح" className="flex items-center gap-2 text-[11px] text-white/65"><FontAwesomeIcon icon={faHouse} className="h-3 w-3" /><Link href="/" className="hover:text-white hover:underline">الرئيسية</Link><span>←</span><span className="font-bold text-white">الملخّصات</span></nav>
          <div className="bz-guides-editorial-grid mt-8">
            <div>
              <span className="bz-guides-kicker"><FontAwesomeIcon icon={faBookOpen} className="h-3 w-3" /> مكتبة BacZone المجّانية</span>
              <h1 className="mt-4 max-w-3xl font-display text-[29px] font-extrabold leading-[1.25] text-white sm:text-[46px]">ملخّصات البكالوريا 2027<br /><span className="text-sky-200">لكل الشعب، وحدةً بوحدة.</span></h1>
              <p className="mt-4 max-w-2xl text-[14px] leading-[2] text-white/75 sm:text-[16px]">{DESC}</p>
            </div>
            <div className="bz-guides-hero-stats"><div><b>{SUMMARIES.length}</b><span>ملخّص PDF</span></div><div><b>{lessons}</b><span>درس مغطّى</span></div><div><b>{SUMMARY_STREAMS.length}</b><span>شعب</span></div></div>
          </div>
        </div>
      </header>
      <PublicSidebarLayout placement="guides">
        <section className="mx-auto w-full max-w-6xl px-5 pb-16 pt-7 sm:px-6 sm:pt-10" aria-labelledby="bz-sum-pick">
          <div className="bz-guides-section-heading"><div><span>الخطوة الأولى</span><h2 id="bz-sum-pick">اختر شعبتك وابدأ بالمراجعة</h2></div><small>مجّاناً، بلا حساب</small></div>
          <div className="bz-sum-streams">
            {SUMMARY_STREAMS.map((s) => {
              const st = streamStats(s);
              const top = subjectsOfStream(s).slice(0, 3).map((g) => g.subject.replace(/^التكنولوجيا — /, "التكنولوجيا: "));
              return <Link key={s.slug} href={`/summaries/${s.slug}`} className="bz-sum-stream" style={{ "--sum-color": s.color } as React.CSSProperties}>
                <span className="bz-sum-stream-mark" aria-hidden><FontAwesomeIcon icon={faLayerGroup} /></span>
                <h3>شعبة {s.name}</h3>
                <p>{top.join(" · ")}…</p>
                <span className="bz-sum-stream-stats"><span><b>{st.units}</b> ملخّص</span><span><b>{st.subjects}</b> مادّة</span><span><b>{st.lessons}</b> درس</span></span>
                <span className="bz-sum-stream-go">ابدأ المراجعة <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></span>
              </Link>;
            })}
          </div>

          <div className="bz-sum-partner-link">
            <div><h2>ملخّصات <span dir="ltr">{PARTNER.name}</span></h2><p>{PARTNER_SUMMARIES.length} ملخّصاً إضافياً من إعداده، نشرها للجميع في قناته على تيليغرام. تجدها أيضاً تحت كلّ مادّة في شعبتك.</p></div>
            <Link href={PARTNER.path}>تصفّح ملخّصاته <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></Link>
          </div>

          <div className="bz-sum-how">
            <h2>كيف تستعمل الملخّصات؟</h2>
            <ol>
              <li><FontAwesomeIcon icon={faLayerGroup} /><div><b>اختر شعبتك ثمّ المادّة</b><span>المواد مرتّبة حسب معاملها في شعبتك: ابدأ بالأثقل وزناً.</span></div></li>
              <li><FontAwesomeIcon icon={faFilePdf} /><div><b>افتح ملخّص الوحدة</b><span>تراه في صفحته الدروسَ التي يغطّيها، ثمّ تقرؤه أو تحمّله PDF.</span></div></li>
              <li><FontAwesomeIcon icon={faListCheck} /><div><b>علّم ما أتقنته</b><span>في <Link href="/tools/tracker">متتبّع الدروس</Link>، لترى ما بقي قبل الامتحان.</span></div></li>
            </ol>
          </div>

          <section className="bz-sum-faq" aria-labelledby="bz-sum-faq">
            <h2 id="bz-sum-faq">أسئلة شائعة عن الملخّصات</h2>
            {FAQ.map((f) => <details key={f.q}><summary>{f.q}<b>+</b></summary><p>{f.a}</p></details>)}
          </section>
        </section>
      </PublicSidebarLayout>
    </main>
  </>;
}
