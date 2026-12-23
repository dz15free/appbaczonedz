import type { Metadata } from "next";
import Link from "next/link";
import "./download.css";

/* صفحة هبوط إعلانات التطبيق. Meta ترفض في حملة «الزيارات» أيّ رابط ينتهي
   إلى Play Store — حتى عبر تحويل من الخادم (#1487810) — فهذه صفحة حقيقية
   تعرض التطبيق وزرّاً إلى المتجر. معامل referrer (utm_…) يمرّ إلى Play Store
   كما هو ليُنسب التثبيت إلى الحملة. */

const PLAY = "https://play.google.com/store/apps/details?id=app.baczone";
const TITLE = "حمّل تطبيق BacZone — الباك كامل في جيبك";
const DESC =
  "تطبيق BacZone المجّاني لتلاميذ البكالوريا في الجزائر: 1273 موضوع بكالوريا بالحلول (2008–2026)، " +
  "الخبّاشة تشرحلك خطوة بخطوة، غرف مراجعة مباشرة، ملخّصات وحاسبة المعدّل.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/download" },
  openGraph: {
    type: "website", locale: "ar_DZ", url: "/download",
    title: TITLE, description: DESC, siteName: "BacZone", images: "/og/default.png",
  },
};

/* referrer وحده يُمرَّر، ومحصور في رموز utm المعتادة — لا يُحقن شيء آخر في رابط المتجر */
function playUrl(referrer?: string | string[]) {
  const r = Array.isArray(referrer) ? referrer[0] : referrer;
  if (!r || r.length > 300 || !/^[\w.\-=&%]+$/.test(r)) return PLAY;
  return `${PLAY}&referrer=${encodeURIComponent(r)}`;
}

function PlayMark() {
  return (
    <svg viewBox="0 0 24 26" aria-hidden="true">
      <path d="M1.2.6 13.6 13 1.2 25.4C.7 25.1.4 24.6.4 23.9V2.1C.4 1.4.7.9 1.2.6Z" fill="#00D7FE" />
      <path d="M17.7 8.9 13.6 13 1.2.6c.4-.2 1-.2 1.6.1l14.9 8.2Z" fill="#00F076" />
      <path d="M17.7 17.1 2.8 25.3c-.6.3-1.2.3-1.6.1L13.6 13l4.1 4.1Z" fill="#FF3A44" />
      <path d="m22.6 14.4-4.9 2.7-4.1-4.1 4.1-4.1 4.9 2.7c1.1.6 1.1 2.2 0 2.8Z" fill="#FFD400" />
    </svg>
  );
}

const FEATURES = [
  { t: "الحوليات بالحلول", d: "1273 موضوع بكالوريا من 2008 حتى 2026، وتجرّب الموضوع بتوقيت رسمي." },
  { t: "الخبّاشة", d: "حبست في تمرين؟ تشرحلك خطوة بخطوة وتعرف شعبتك — تعلّمك تحلّ، ماشي تحلّ في بلاصتك." },
  { t: "غرف المراجعة", d: "راجع مباشرة مع تلاميذ من كل الولايات أو في غرفة أستاذ: سبورة، صوت بلا كاميرا، تمارين، ومحاكاة بكالوريا." },
  { t: "الملخّصات والمعدّل", d: "ملخّصات كل المواد، وحاسبة المعدّل بالمعاملات الرسمية لشعبتك." },
];

export default async function DownloadPage({
  searchParams,
}: {
  searchParams: Promise<{ referrer?: string | string[] }>;
}) {
  const { referrer } = await searchParams;
  const href = playUrl(referrer);

  return (
    <main className="bz-dl" dir="rtl">
      <section className="bz-dl-hero">
        <img src="/icon-192.png" alt="" width={72} height={72} className="bz-dl-icon" />
        <p className="bz-dl-kicker">تطبيق أندرويد · باطل</p>
        <h1>
          الباك كامل <em>في جيبك</em>
        </h1>
        <p className="bz-dl-lead">
          BacZone هو تطبيق تلاميذ البكالوريا في الجزائر — بكالوريا 2027 تبدا من دركا.
        </p>
        <a href={href} className="bz-dl-play" aria-label="حمّل تطبيق BacZone من Google Play">
          <PlayMark />
          <span>
            <small>حمّله الآن من</small>
            <b>Google Play</b>
          </span>
        </a>
        <p className="bz-dl-note">مجّاني · يخدم حتى بالـ 4G الضعيفة · نفس حسابك على baczone.app</p>
      </section>

      <ul className="bz-dl-grid">
        {FEATURES.map((f) => (
          <li key={f.t}>
            <h2>{f.t}</h2>
            <p>{f.d}</p>
          </li>
        ))}
      </ul>

      <div className="bz-dl-end">
        <a href={href} className="bz-dl-play is-small" aria-label="حمّل تطبيق BacZone من Google Play">
          <PlayMark />
          <span>
            <small>حمّله الآن من</small>
            <b>Google Play</b>
          </span>
        </a>
        <Link href="/" className="bz-dl-web">ولّا كمّل في الموقع</Link>
      </div>
    </main>
  );
}
