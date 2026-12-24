import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBookOpen, faFilePdf, faFolderOpen, faHouse } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { PublicSidebarLayout } from "@/features/sidebar/sidebar-server";
import { absUrl } from "@/lib/site-url";
import { OG_DEFAULT } from "@/lib/seo";
import { SUBJECT_LABELS, driveRef, getLibraryPages, resourcePath, type LibraryPage } from "@/features/library/library-seo";

/* فهرس المكتبة العامّة: كلّ مصدر منشور مجمَّعاً حسب المادّة. يربط
   الصفحات ببعضها (الزاحف يصل إليها من هنا لا من الخريطة وحدها). */

/* 🐛 كانت تُولَّد أثناء البناء، والبناء بلا مفتاح القاعدة: بعد كلّ نشر
   تبقى الصفحة «لا مصادر منشورة» حتى تنتهي ساعة التخزين. الآن تُولَّد عند
   الطلب (`connection`)، وقراءة القاعدة نفسها تبقى مخزّنة ساعة. */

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
  await connection();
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
          {pages.length > 0 && <ResourcesOverview subjects={subjects.map((s) => ({ id: s, label: SUBJECT_LABELS[s] ?? s, pages: groups.get(s)! }))} />}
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

/* ماذا يوجد فعلاً في كلّ مادّة — محسوب من عناوين المصادر المنشورة، ومعه
   ما ينقص وأين يُعوَّض. جدول يجيب «هل أجد هنا ما أبحث عنه؟» قبل التمرير. */
const KINDS = [
  { id: "trial", label: "بكالوريات تجريبية", re: /تجريبي|باقة الامتياز/ },
  { id: "term", label: "اختبارات الفصول", re: /الفصل (الأول|الأوّل|الثاني|الثالث)/ },
  { id: "summary", label: "ملخّصات وكتب ومجلّات", re: /ملخ|كتاب|خرائط|مطوي|أساسيات|قواعد|مجلة|مصطلحات/ },
] as const;

function kindOf(title: string): string {
  return KINDS.find((k) => k.re.test(title))?.id ?? "other";
}

function ResourcesOverview({ subjects }: { subjects: { id: string; label: string; pages: LibraryPage[] }[] }) {
  const rows = subjects.map((s) => {
    const n: Record<string, number> = {};
    for (const p of s.pages) { const k = kindOf(p.h1); n[k] = (n[k] ?? 0) + 1; }
    return { ...s, n };
  });
  const noSummary = rows.filter((r) => !r.n.summary).map((r) => r.label);
  const noTrial = rows.filter((r) => !r.n.trial).map((r) => r.label);
  return (
    <section aria-labelledby="overview">
      <h2 id="overview" className="mb-3 font-display text-xl font-extrabold">ماذا تجد في كلّ مادّة</h2>
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface px-4 py-2">
        <table className="w-full min-w-[460px] text-[13px]">
          <thead><tr className="text-[11.5px] text-text-muted">{["المادّة", ...KINDS.map((k) => k.label), "أخرى"].map((h) => <th key={h} scope="col" className="whitespace-nowrap py-2 pe-3 text-start font-bold">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <th scope="row" className="py-2 pe-3 text-start font-bold"><a href={`#${r.id}`} className="hover:text-primary hover:underline">{r.label}</a></th>
                {[...KINDS.map((k) => k.id), "other"].map((k) => <td key={k} className="py-2 pe-3">{r.n[k] ?? "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 space-y-1.5 text-[13.5px] leading-7 text-text-muted">
        <p>«بكالوريات تجريبية» مواضيع كاملة على شكل البكالوريا، والشعبة مكتوبة في عنوان كلّ واحد: موضوع شعبة أخرى قد يحوي وحدات خارج برنامجك. والمواضيع الرسمية ليست هنا بل في <Link href="/annales" className="font-bold text-primary hover:underline">الحوليات</Link>.</p>
        {noSummary.length > 0 && <p>لا ملخّصات هنا بعد في: {noSummary.join("، ")}. ابحث عنها في <Link href="/summaries" className="font-bold text-primary hover:underline">ملخّصات الدروس</Link>، مرتّبة حسب الشعبة والوحدة.</p>}
        {noTrial.length > 0 && <p>ولا بكالوريات تجريبية بعد في: {noTrial.join("، ")}. تدرّب فيها على مواضيع الدورات السابقة.</p>}
      </div>
    </section>
  );
}
