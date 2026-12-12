import type { Metadata, Viewport } from "next";
import { APP_MODE_SCRIPT } from "@/lib/app-mode";
import { Suspense } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
import "./globals.css";
/* طبقة التصميم v7 «الكرّاس» — بعد globals عمداً لتتغلّب بالترتيب.
   حذف هذا السطر يُعيد الشكل القديم كما كان. */
import "./design-v7.css";
/* طبقة التصميم v9 «واضح» — تُعمَّم صفحةً بصفحة بعد كلّ موافقة. حذف السطر يُعطّلها. */
import "./design-v9.css";
import { Providers } from "./providers";
import { Preloader } from "@/components/preloader";
import { PublicSiteFooter } from "@/components/ui/public-site-footer";
import { Analytics } from "@/components/analytics";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { Toaster } from "@/components/ui/toast";
import { NavProgress } from "@/components/ui/nav-progress";
import { VersionGuard } from "@/components/version-guard";
import { AppModeKeeper } from "@/components/app-mode-keeper";
import { SITE_URL } from "@/lib/site-url";
import { OG_DEFAULT } from "@/lib/seo";

// نمنع FontAwesome من حقن CSS تلقائياً (نستورده يدوياً أعلاه)
config.autoAddCss = false;

/* الخطوط مستضافة في /public/fonts (IBM Plex Sans Arabic للنصّ + Cairo للعناوين، وAlexandria احتياطاً) ومعرّفة في
   design-v7.css — لا اعتماد على Google لا وقت البناء ولا وقت التشغيل. */

/* العنوان من المصدر الوحيد — كان مكرّراً في ثمانية ملفّات */
const SITE_NAME = "BacZoneDZ";
const SITE_TITLE = "BacZoneDZ — منصّة ومجتمع تلاميذ البكالوريا في الجزائر";
const SITE_DESC =
  "منصّة تعليمية ومجتمع دراسي متكامل لتلاميذ البكالوريا في الجزائر: دورات من أساتذة، " +
  "غرف مراجعة مباشرة، سبورة ذكية، ملخّصات ومواضيع، حاسبة المعدّل، ودليل التخصّصات الجامعية.";

/* ملء الشاشة الحقيقي على iPhone لا يوجد داخل Safari بأيّ واجهة
   برمجية (انظر `lib/fullscreen.ts`). طريقه الوحيد هو التثبيت على
   الشاشة الرئيسية — وهذه الوسوم هي ما يجعل التثبيت يعمل بلا واجهة
   متصفّح. كانت ناقصة، فحتّى من ثبّت التطبيق كان يحصل على شريط
   Safari داخله. */
export const metadata: Metadata = {
  appleWebApp: {
    capable: true,
    title: "BacZone",
    statusBarStyle: "black-translucent",
  },
  /* 🐛 غياب `metadataBase` كان يجعل Next يحلّ **كل** رابط نسبيّ في
     المشروع مقابل `http://localhost:3000`. أي أنّ `canonical` ووسوم
     OpenGraph في صفحات التخصّصات والحاسبة والدورات كانت تشير في
     الإنتاج إلى جهاز التطوير — من أسوأ إشارات السيو الممكنة. */
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    /* قالب: كل صفحة تضيف اسمها قبل اسم المنصّة تلقائياً */
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESC,
  applicationName: SITE_NAME,
  /* `?v=3` على المانيفست أيضاً: أندرويد يُخزّنه ولا يُعيد قراءته إلّا
     إذا تغيّر رابطه — وبلا إعادة قراءته يبقى `orientation: portrait`
     القديم فاعلاً فلا يدور التطبيق المثبَّت. */
  manifest: "/manifest.json?v=4",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  /* 🐛 التحقّق من ملكيّة الموقع في Search Console: بلا هذا لا تستطيع
     رؤية الفهرسة ولا طلبها. القيمة تُوضع في متغيّر بيئة، فلا تُكتب
     في الشيفرة. */
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
  /* الأيقونات كلّها محلّية من `public/` — لا نطاق ثالث على المسار
     الحرج لكل صفحة. والترتيب مقصود، و`?v=3` مقصود:

     • `favicon.ico` أوّلاً وبمقاسات متعدّدة: كان ١٦×١٦ وحده، فكان
       أندرويد يُكبّره في التبويب والاختصار فيبدو باهتاً «قديماً».
       صار يحمل ١٦ و٣٢ و٤٨ و٦٤ و١٢٨ فيختار كل جهاز مقاسه.
     • `apple-touch-icon` ١٨٠×١٨٠ بلا شفافية — iOS يُسوّد الشفّاف.
     • `?v=3` يكسر كاش الأيقونات، وهو عنيد جداً في أندرويد ويدوم
       أسابيع بلا هذه الحيلة. */
  icons: {
    icon: [
      { url: "/favicon.ico?v=4", sizes: "16x16 32x32 48x48 64x64 128x128" },
      { url: "/icon-192.png?v=4", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=4", sizes: "512x512", type: "image/png" },
      { url: "/icon.svg?v=4", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=4", sizes: "180x180", type: "image/png" }],
    shortcut: "/favicon.ico?v=4",
  },
  openGraph: {
    type: "website",
    locale: "ar_DZ",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESC,
    images: OG_DEFAULT,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESC,
  },
};

/* ════════════════════════════════════════════════════════════
   `viewportFit: "cover"` — السطر الذي كان ينقص

   🐛 كل `env(safe-area-inset-*)` في المشروع كانت **تساوي صفراً على
   iPhone**. المواصفة صريحة: بلا `viewport-fit=cover` لا تُعرَّف هذه
   المتغيّرات ويقع الاحتياط على المتصفّح. وكان `globals.css` مليئاً
   بحشوات مكتوبة لأجل النتوء وشريط الـ home ولا تفعل شيئاً — ولهذا
   كان شريط الـ home الأسود يقع فوق تسميات أزرار شريط التحكّم في
   لقطات الـiPhone.

   `interactiveWidget: "resizes-content"` يجعل لوحة المفاتيح تُقلّص
   المحتوى بدل أن تدفعه خارج الشاشة، فلا نعتمد على قياس
   `visualViewport` إلّا كاحتياط. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3044E0",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

// منع وميض الثيم: نطبّق الوضع الداكن قبل رسم الصفحة (الافتراضي: فاتح)
const noFlashScript = `
(function(){try{var t=localStorage.getItem('bz-theme');
if(t==='dark'){document.documentElement.classList.add('dark');}
else{document.documentElement.classList.remove('dark');}}catch(e){}})();
`;

/* زرّ التثبيت (Chrome/Edge): الحدث قد يصل قبل أن يعمل React، فنحفظه
   هنا لتأخذه واجهة التثبيت لاحقاً (src/features/pwa/install.ts). */
const installCaptureScript = `
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__bzInstallEvt=e;});
window.addEventListener('appinstalled',function(){window.__bzInstallEvt=null;try{localStorage.setItem('bz-pwa-installed','1')}catch(e){}});
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="bz-font-fallbacks" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
        {/* وضع التطبيق قبل الرسم — انظر src/lib/app-mode.ts */}
        <script dangerouslySetInnerHTML={{ __html: APP_MODE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: installCaptureScript }} />
        {/* الوزنان الأكثر استعمالاً يُطلبان مع الصفحة لا بعد قراءة CSS —
            فلا يرمش النصّ من خطّ النظام إلى الخطّ الحقيقي. */}
        <link rel="preload" href="/fonts/plex-arabic-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/cairo-arabic.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen font-sans">
        <VersionGuard />
        <AppModeKeeper />
        {/* بيانات منظّمة على مستوى الموقع: تُعرّف المنصّة لمحرّكات
            البحث وتُفعّل مربّع البحث داخل نتيجة Google. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify([
            {
              "@context": "https://schema.org",
              "@type": "EducationalOrganization",
              name: SITE_NAME,
              alternateName: "باك زون",
              url: SITE_URL,
              logo: `${SITE_URL}/icon-512.png`,
              description: SITE_DESC,
              areaServed: { "@type": "Country", name: "الجزائر" },
              inLanguage: "ar",
            },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: SITE_NAME,
              url: SITE_URL,
              inLanguage: "ar",
              potentialAction: {
                "@type": "SearchAction",
                target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/courses?q={search_term_string}` },
                "query-input": "required name=search_term_string",
              },
            },
          ]) }}
        />
        <Providers>
          <Preloader />
          {children}
          <PublicSiteFooter />
          {/* لا معنى لعرض «ثبّت التطبيق» داخل التطبيق */}
          <div data-app-hide><InstallPrompt /></div>
          <Toaster />
          <NavProgress />
        </Providers>
        {/* آخر ما في الصفحة، وبعد التفاعل — فلا يزاحم الرسم الأوّل */}
        {/* ⚠️ `Suspense` إلزامية هنا: `Analytics` تستعمل
            `useSearchParams`، وبدون حدّ Suspense يُخرج Next **كل صفحة**
            من التصيير الساكن إلى الديناميكي — فتخسر المدوّنة والأدوات
            فهرستها السريعة كلّها لأجل سكربت تتبّع. */}
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
