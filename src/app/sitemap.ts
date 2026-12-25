import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getGuideRows } from "@/features/guide/guide-server";
import { BRANCHES } from "@/features/calculator/branches";
import { GUIDES } from "@/features/guides/guides-data";
import { SITE_URL } from "@/lib/site-url";
import { CALC_UPDATED } from "@/features/calculator/seo";
import { GUIDE_UPDATED } from "@/features/help/guide-data";
import { LEGAL_PATHS } from "@/features/settings/legal-links";
import { getPublishedEntries } from "@/features/blog/blog-server";
import { FEATURE_PAGES } from "@/features/landing/features-data";
import { AUTHORS } from "@/features/authors/authors";
import { SUMMARIES, SUMMARIES_UPDATED, SUMMARY_STREAMS, summaryPath } from "@/features/summaries/summaries";
import { getLibraryPages, resourcePath } from "@/features/library/library-seo";

/* ════════════════════════════════════════════════════════════
   خريطة الموقع

   الخريطة تعلن الصفحات العامة المكتملة لمحركات البحث، بينما تبقى صفحات
   التخصصات التي تحتاج استكمالاً قابلة للوصول عبر الدليل والروابط المباشرة
   دون أن تُقدَّم في الخريطة كأنها مراجع مكتملة.

   الصفحات المحمية بتسجيل الدخول **ليست هنا عمداً**: إدراج صفحة لا
   يستطيع الزائر رؤيتها يُهدر ميزانية الزحف ويُضعف تقييم الموقع.
════════════════════════════════════════════════════════════ */

/* العنوان من المصدر الوحيد (`@/lib/site-url`) — كان مكتوباً هنا بالدومين
   القديم `app.baczonedz.com`. وخريطةٌ تُعلن الدومين القديم بعد نقله تعني
   أنّ Google يزحف روابط تُحوّل كلّها 301: هدرٌ لميزانية الزحف وإشارة
   متناقضة مع `canonical` الذي يقول baczone.app. */
const BASE = SITE_URL;

/* التخصصات من نفس loader الذي تصيّر به الصفحة العامة. بهذا لا ينفصل
   شرط النشر وقابلية الفهرسة في Sitemap عن الصفحة، ولا يعود fallback
   الشبكة إلى إدراج صفحة ناقصة على أنها دليل مكتمل. */
async function guidePages(): Promise<{ slug: string; at?: number }[]> {
  const rows = await getGuideRows();
  return rows
    .filter((row) => row.published && row.indexable)
    .map((row) => ({
      slug: (row.permalink?.trim() || row.slug).replace(/^\/+|\/+$/g, ""),
      at: row.updatedAt,
    }));
}

/* الدورات المنشورة — تُقرأ من `coursesPublic`، وهي العقدة الوحيدة
   التي لا تحوي إلّا المنشور. المسوّدة والمرفوضة لا تصل هنا أصلاً،
   فلا تُفهرَس صفحة خاصّة بالخطأ. */
async function publishedCourses(): Promise<{ id: string; at: number }[]> {
  const db = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
  if (!db) return [];
  try {
    const res = await fetch(`${db}/coursesPublic.json?shallow=false`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const val = (await res.json()) as Record<string, { publishedAt?: number; status?: string }> | null;
    return Object.entries(val ?? {})
      .filter(([, c]) => c?.status === "published")
      .map(([id, c]) => ({ id, at: c.publishedAt ?? Date.now() }));
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  /* تُولَّد عند الطلب: البناء بلا مفتاح القاعدة كان ينشر خريطة بلا أيّ صفحة
     من `/resources` بعد كلّ إصدار. القراءات نفسها مخزّنة ساعة. */
  await connection();
  const now = new Date();
  const posts = await getPublishedEntries();
  /* مصادر المكتبة المنشورة صفحاتٍ عامّة — الشروط في library-seo.ts
     (منشور، مجّاني، المصدر موجود)، فلا تُدرَج صفحة تُرجع 404 */
  const libraryPages = await getLibraryPages().catch(() => []);
  const resources: MetadataRoute.Sitemap = libraryPages.length ? [
    { url: `${BASE}/resources`, lastModified: new Date(Math.max(...libraryPages.map((p) => p.updatedAt))), changeFrequency: "weekly", priority: 0.85 },
    ...libraryPages.map((p) => ({ url: `${BASE}${resourcePath(p)}`, lastModified: new Date(p.updatedAt), changeFrequency: "monthly" as const, priority: 0.7 })),
  ] : [];
  const blogPages: MetadataRoute.Sitemap = [
    ...(posts.length > 0 ? [{
      url: `${BASE}/blog`,
      lastModified: posts[0]?.updatedAt ? new Date(posts[0].updatedAt) : now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    }] : []),
    ...posts.filter((post) => !post.noindex).map((post) => ({
      url: `${BASE}/blog/${encodeURIComponent(post.slug)}`,
      lastModified: new Date(post.updatedAt || post.publishedAt || now),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];

  const statics: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/specialties`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/guides`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    // صفحة لكل دليل — محتوى مرجعي يستحقّ الفهرسة منفرداً
    ...GUIDES.map((g) => ({
      url: `${BASE}/guides/${g.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),
    /* الملخّصات: الرئيسية + الشعب الستّ + صفحة أصلية واحدة لكلّ ملخّص
       (نسخها تحت الشعب الأخرى تشير إليها بـcanonical فلا تُدرَج) */
    { url: `${BASE}/summaries`, lastModified: new Date(SUMMARIES_UPDATED), changeFrequency: "weekly", priority: 0.9 },
    ...SUMMARY_STREAMS.map((s) => ({ url: `${BASE}/summaries/${s.slug}`, lastModified: new Date(SUMMARIES_UPDATED), changeFrequency: "weekly" as const, priority: 0.85 })),
    { url: `${BASE}/summaries/study-with-zack`, lastModified: new Date("2026-12-25"), changeFrequency: "monthly" as const, priority: 0.7 },
    ...SUMMARIES.map((s) => ({ url: `${BASE}${summaryPath(s)}`, lastModified: new Date(s.updatedAt), changeFrequency: "monthly" as const, priority: 0.75 })),
    ...blogPages,
    ...resources,
    { url: `${BASE}/tools`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    /* v8: صفحات الميزات العامّة وصفحة الكاتب */
    { url: `${BASE}/features`, lastModified: new Date(GUIDE_UPDATED), changeFrequency: "monthly", priority: 0.75 },
    { url: `${BASE}/help`, lastModified: new Date(GUIDE_UPDATED), changeFrequency: "monthly", priority: 0.75 },
    { url: `${BASE}/help/pay`, lastModified: new Date(GUIDE_UPDATED), changeFrequency: "monthly", priority: 0.6 },
    ...FEATURE_PAGES.map((f) => ({ url: `${BASE}/features/${f.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...AUTHORS.map((a) => ({ url: `${BASE}/author/${a.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: `${BASE}/tools/study-planner`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE}/tools/youtube-channels`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/annales`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE}/tools/exam-simulator`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE}/tools/weighted-average`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE}/tools/planner`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/tools/pomodoro`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    /* تاريخ آخر مراجعة فعلية للمحتوى — «الآن» في كلّ زحف يجعل Google
       يتجاهل lastmod كلّه لأنّه لا يدلّ على تغيير حقيقي. */
    { url: `${BASE}/calculate`, lastModified: new Date(CALC_UPDATED), changeFrequency: "monthly", priority: 0.95 },
    // صفحة لكل شعبة: كل واحدة تُفهرَس بعنوانها الدقيق
    ...BRANCHES.map((b) => ({
      url: `${BASE}/calculate/${b.slug}`,
      lastModified: new Date(CALC_UPDATED),
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
    /* الصفحات القانونية والتعريفية — غيابها عن الخريطة
       يُبطئ فهرستها.
       و`/blog` ليست هنا: لها خريطتها الخاصّة `/blog/sitemap.xml` لأنّها
       تتغيّر مع كل مقال، فلا يُبطَل تخزين هذه الخريطة معها. */
    ...LEGAL_PATHS.filter((path) => path !== "/blog").map((path) => ({
      url: `${BASE}${path}`,
      lastModified: now,
      changeFrequency: "yearly" as const,
      priority: 0.4,
    })),
  ];

  const specs: MetadataRoute.Sitemap = (await guidePages()).map((g) => ({
    url: `${BASE}/specialties/${g.slug}`,
    lastModified: g.at ? new Date(g.at) : now,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const courses: MetadataRoute.Sitemap = (await publishedCourses()).map((c) => ({
    url: `${BASE}/courses/${c.id}`,
    lastModified: new Date(c.at),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  /* إزالة التكرار: رابط واحد لا يجوز أن يظهر مرّتين في الخريطة */
  /* 🐛 /courses كان في الخريطة دائماً بأولوية 0.95 و«يومياً» — والكتالوج فارغ
     (لا دورة منشورة بعد) ويُرسم في المتصفّح، فيرى الزاحف 17 كلمة. صفحة فارغة
     مُعلَنة كأهمّ صفحة: إشارة «محتوى ضعيف» صريحة. تُعلَن حين توجد دورات فقط. */
  const catalog: MetadataRoute.Sitemap = courses.length
    ? [{ url: `${BASE}/courses`, lastModified: now, changeFrequency: "weekly", priority: 0.8 }]
    : [];
  const all = [...statics, ...catalog, ...specs, ...courses];
  const seen = new Set<string>();
  return all.filter((e) => (seen.has(e.url) ? false : (seen.add(e.url), true)));
}
