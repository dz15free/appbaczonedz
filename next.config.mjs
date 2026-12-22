import { execSync } from "node:child_process";

/* 🐛 كانت `Date.now()`: Next يقرأ هذا الملف أكثر من مرّة في البناء، فاختلفت
   بصمة الخادم عن بصمة المتصفّح وصار كلّ انتقال إعادة تحميل. البصمة الآن
   ثابتة للبناء كلّه: معرّف الإيداع في git. إن تعذّر معرفته تبقى فارغة،
   والحارس يتوقّف بدل أن يخطئ. */
function buildId() {
  const env = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 12);
  try { return execSync("git rev-parse --short=12 HEAD").toString().trim(); } catch { return ""; }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  /* بصمة هذا البناء: تُخبَز في الخادم والمتصفّح معاً. `VersionGuard` يقارن
     بصمة الصفحة المفتوحة ببصمة الخادم الحاليّة، فإن نُشر إصدار جديد أعاد
     التحميل عند أوّل انتقال — بدل أن يبقى التطبيق على شيفرة قديمة لساعات. */
  env: { BZ_BUILD: buildId() },
  // تحسين الأداء: ضغط، إزالة console في الإنتاج، تحسين الحزم
  compress: true,
  poweredByHeader: false,
  // خرائط المصدر في الإنتاج: تجعل أخطاء المتصفّح تُظهر اسم الملف والسطر الحقيقي
  // بدل الرموز المصغّرة مثل "i is not a function". مفيدة للتشخيص، ولا تؤثّر على المستخدم.
  productionBrowserSourceMaps: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  experimental: {
    // تحسين استيراد المكتبات الكبيرة (الأيقونات فقط).
    // ملاحظة: أُزيل "firebase" عمداً — تحسين استيراد firebase عبر هذه الميزة
    // التجريبية يكسر بعض دوالها في الإنتاج فيظهر خطأ "i is not a function".
    optimizePackageImports: [
      "@fortawesome/react-fontawesome",
      "@fortawesome/free-solid-svg-icons",
    ],
  },
  images: {
    // على Cloudflare Workers لا نستعمل تحسين الصور المدفوع: تُعرض الصور من مصدرها مباشرة
    // (Supabase / Cloudinary / Google). remotePatterns تبقى للتوثيق ولـ next dev.
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "blogger.googleusercontent.com" },
    ],
  },
  /* روابط تخصّصات قديمة لم يعد لها سطر في الدليل (أُدمجت في صفحات أخرى أو
     أُعيدت تسميتها). كانت تُجيب بـ200 وnoindex وcanonical إلى الرئيسية —
     «soft 404» يعدّه Search Console ضمن «Excluded by noindex». تحويل دائم
     إلى الصفحة الحيّة لنفس الموضوع ينقل إشاراتها بدل أن يهدرها.
     ⚠️ لا تمسّ منطق التخصّصات ولا قائمة noindex: هذه عناوين لا صفحات لها. */
  async redirects() {
    const moved = {
      "architecture": "architecture-uni",
      "autonomous-systems": "ensas",
      "biomedical-eng": "biomedical",
      "data-science": "ensia",
      "food-science": "agroalimentaire",
      "industrial-engineering": "gi",
      "logistics-engineering": "gt",
      "marine-eng": "marine",
      "political-science": "sciences-po",
      "renewable-energy": "renouvelables",
      /* تكراران حُذفا من الدليل (22 نوفمبر 2026): الاسم الآخر للتخصّص نفسه */
      "agronomie": "agro",
      "ensrpc": "enscrbc",
    };
    return [
      ...Object.entries(moved).map(([from, to]) => ({
        source: `/specialties/${from}`,
        destination: `/specialties/${to}`,
        permanent: true,
      })),
      /* ⚠️ لا تحويل لـ/download إلى Play Store: Meta تتبع التحويل وترفض الرابط
         في حملة «الزيارات» (#1487810). /download صفحة هبوط حقيقية (src/app/download). */
    ];
  },
  async headers() {
    return [
      {
        /* 🔒 رؤوس الأمان لكلّ الصفحات (الملفّات الثابتة: public/_headers):
           • لا يُعرض الموقع داخل إطار موقع آخر (خداع النقر).
           • HTTPS دائماً، ولا تخمين لنوع الملفّ.
           • لا `<base>` ولا إضافات مزروعة، ولا موقع جغرافي (لا نستعمله).
           لا نقيّد السكربتات هنا: الإعلانات وKaTeX وFirebase من نطاقات عدّة. */
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), camera=(self), microphone=(self), display-capture=(self)" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'self'" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
      {
        // تخزين مؤقّت طويل للأصول الثابتة
        source: "/:path*\\.(svg|png|jpg|jpeg|gif|webp|ico|woff|woff2)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
