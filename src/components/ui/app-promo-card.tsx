import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faMobileScreen } from "@fortawesome/free-solid-svg-icons";
import "./promo-cards.css";

/* تطبيق BacZone على Google Play — بطاقة واحدة تُستعمل في رئيسية المنصّة
   (/home) والصفحة الرئيسية وصفحات حاسبة المعدّل. منذ 1.1.2 التطبيق هو المنصّة
   كلّها (لا الحاسبة وحدها)، والنصّ يقول ذلك. داخل التطبيق تختفي (data-app-hide).
   بلا خطّافات، فتعمل في صفحات الخادم والعميل معاً. */
export const APP_PLAY_URL = "https://play.google.com/store/apps/details?id=app.baczone";

/* مثلّث Google Play بألوانه — رسم بسيط، لا صورة خارجية */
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

export function AppPromoCard({ variant = "wide", className = "" }: { variant?: "wide" | "compact"; className?: string }) {
  return (
    <aside data-app-hide className={`bz-app is-${variant} ${className}`} aria-labelledby={`bz-app-title-${variant}`}>
      <div className="min-w-0">
        <span className="bz-app-kicker"><i aria-hidden="true" />تطبيق أندرويد مجّاني</span>
        <h3 id={`bz-app-title-${variant}`}>BacZone <em>في جيبك</em></h3>
        <p>المنصّة كلّها في تطبيق واحد وبحسابك نفسه: الغرف المباشرة، المجتمع والخبّاشة، الملخّصات والحوليات، وحاسبة المعدّل بالمعاملات الرسمية.</p>
        <div className="bz-app-points">
          <span><FontAwesomeIcon icon={faCircleCheck} className="h-3 w-3" />الغرف المباشرة</span>
          <span><FontAwesomeIcon icon={faCircleCheck} className="h-3 w-3" />الملخّصات والحوليات</span>
          <span><FontAwesomeIcon icon={faCircleCheck} className="h-3 w-3" />حاسبة المعدّل</span>
        </div>
        <div className="bz-app-cta">
          <a href={APP_PLAY_URL} target="_blank" rel="noopener noreferrer" className="bz-play" aria-label="حمّل تطبيق BacZone من Google Play">
            <PlayMark />
            <span><small>حمّله الآن من</small><b>Google Play</b></span>
          </a>
          {variant === "wide" && <span className="bz-app-free"><FontAwesomeIcon icon={faMobileScreen} className="ml-1 h-3 w-3" />لأجهزة Android</span>}
        </div>
      </div>

      {/* هاتف مرسوم بمثال توضيحي — ليس نتيجة أحد */}
      <div className="bz-app-phone" aria-hidden="true">
        <div className="bz-app-phone-body">
          <div className="bz-app-phone-screen">
            <div className="bz-app-phone-notch" />
            <div className="bz-app-phone-head">علوم تجريبية · مثال</div>
            <div className="bz-app-score"><small>معدّلك</small><strong>15.42</strong><em>جيّد</em></div>
            <div className="bz-app-rows">
              <span>علوم الطبيعة والحياة <b>×6</b></span>
              <span>الرياضيات <b>×5</b></span>
              <span>العلوم الفيزيائية <b>×5</b></span>
            </div>
          </div>
        </div>
        <span className="bz-app-badge">⭐ نتيجة فورية</span>
      </div>
    </aside>
  );
}
