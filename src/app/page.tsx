import { ldJson } from "@/lib/ld-json";
import type { Metadata } from "next";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faAward,
  faBookOpen,
  faChalkboard,
  faChalkboardUser,
  faCircleCheck,
  faClipboardCheck,
  faCompass,
  faFileLines,
  faDesktop,
  faStar,
  faComments,
  faBook,
  faGraduationCap,
  faHandPointUp,
  faLayerGroup,
  faMicrophone,
  faPeopleGroup,
  faPlay,
  faRightToBracket,
  faScrewdriverWrench,
  faTrophy,
  faUserPlus,
  faUsers,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { SiteFooter } from "@/components/ui/site-footer";
import { FaviconSync } from "@/components/landing/landing-client";
import { getPublicSiteSettings } from "@/features/settings/site-settings-server";
import { REAL_TOOLS, NO_LOGIN_TOOLS } from "@/features/tools/tools-data";
import { getGuideRows } from "@/features/guide/guide-server";
import { DEFAULT_LOGO } from "@/lib/brand-assets";
import { PublicRootRedirect } from "@/components/ui/public-root-redirect";
import { LANDING } from "@/features/landing/landing-content";
import { MODULES, STEPS, STUDENT_POINTS, TEACHER_POINTS, TRUST, type ModuleIcon } from "@/features/landing/landing-data";
import { AppPromoCard } from "@/components/ui/app-promo-card";
import { DEFAULT_AUTHOR } from "@/features/authors/authors";
import { OG_DEFAULT } from "@/lib/seo";
/* التصميم «منصّة» — طبقة على هذه الصفحة وحدها. */
import "./landing-pro.css";

export const revalidate = 600;

const TITLE = "BacZone — المنصّة التعليمية لتلاميذ البكالوريا وأساتذتهم";
const DESC = "ملخّصات مجّانية لكلّ الشعب، حوليات البكالوريا بحلولها، غرف دراسة مباشرة بسبورة وصوت، الخبّاشة المساعدة الذكيّة، مجتمع ومجموعات للمواد، وأدوات لحساب المعدّل والتوجيه — في منصّة واحدة لتلاميذ البكالوريا في الجزائر.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESC,
  alternates: { canonical: "/" },
  openGraph: {
    images: OG_DEFAULT,
    type: "website",
    locale: "ar_DZ",
    url: "/",
    title: TITLE,
    description: "منصّة واحدة للدراسة والتدريس: غرف مباشرة، دورات، مكتبة، مجتمع، ومساعدة ذكيّة.",
    siteName: "BacZone",
  },
};

const MODULE_ICON: Record<ModuleIcon, typeof faUsers> = {
  rooms: faChalkboard,
  voice: faMicrophone,
  courses: faGraduationCap,
  library: faBookOpen,
  community: faUsers,
  groups: faPeopleGroup,
  ai: faWandMagicSparkles,
  exam: faClipboardCheck,
  tools: faScrewdriverWrench,
  specialties: faCompass,
  achievements: faTrophy,
  files: faFileLines,
  screen: faDesktop,
  rating: faStar,
  messages: faComments,
  shelf: faBook,
};

export default async function LandingPage() {
  const s = await getPublicSiteSettings();
  const verifiedSpecs = (await getGuideRows()).filter((r) => r.indexable).length;
  const footerDescription = s.landingFooterDescription || "منصّة تعليمية لتلاميذ البكالوريا وأساتذتهم في الجزائر: غرف مباشرة، دورات، مكتبة، مجتمع، وأدوات في مكان واحد.";
  const logo = s.logoUrl || DEFAULT_LOGO;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", name: s.siteName || "BacZone", description: DESC, url: "https://baczone.app/", inLanguage: "ar" },
      { "@type": "Organization", name: s.siteName || "BacZone", url: "https://baczone.app/", logo, founder: { "@type": "Person", name: DEFAULT_AUTHOR.name, url: `https://baczone.app/author/${DEFAULT_AUTHOR.slug}` } },
      { "@type": "FAQPage", mainEntity: LANDING.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };

  return (
    <>
      <PublicRootRedirect />
      <main dir="rtl" className="lp relative min-h-screen overflow-x-hidden antialiased">
        <FaviconSync href={s.faviconUrl} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
        <PublicHeader />

        {/* ══════════ البطل ══════════ */}
        <section className="lp-hero" aria-labelledby="lp-title">
          <div className="lp-hero-glow" aria-hidden="true" />
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <span className="lp-pill"><i aria-hidden="true" />منصّة تعليمية متكاملة · الجزائر</span>
              <h1 id="lp-title" className="lp-h1">
                البكالوريا كلّها،
                <span className="lp-grad"> في منصّة واحدة.</span>
              </h1>
              <p className="lp-lede">
                غرف دراسة مباشرة بسبورة وصوت، دورات من أساتذة، مكتبة ملخّصات، مجتمع لكلّ مادّة، ومساعدة ذكيّة — مصمّمة للتلميذ الجزائري وأستاذه، وتعمل من الهاتف.
              </p>
              <div className="lp-actions">
                <Link href="/register" className="lp-btn is-primary"><FontAwesomeIcon icon={faUserPlus} className="h-4 w-4" />أنشئ حسابك مجّاناً</Link>
                <Link href="/login" className="lp-btn is-glass"><FontAwesomeIcon icon={faRightToBracket} className="h-4 w-4 -scale-x-100" />تسجيل الدخول</Link>
              </div>
              <div className="lp-roles-mini">
                <a href="#lp-students"><FontAwesomeIcon icon={faGraduationCap} className="h-3.5 w-3.5" />أنا تلميذ</a>
                <a href="#lp-teachers"><FontAwesomeIcon icon={faChalkboardUser} className="h-3.5 w-3.5" />أنا أستاذ</a>
              </div>
              <ul className="lp-trust">
                {TRUST.map((t) => <li key={t}><FontAwesomeIcon icon={faCircleCheck} className="h-3.5 w-3.5" />{t}</li>)}
              </ul>
            </div>

            {/* نموذج مرسوم لغرفة دراسة — توضيحي */}
            <div className="lp-stage" aria-hidden="true">
              <div className="lp-window">
                <div className="lp-window-bar"><i /><i /><i /><span>baczone.app/rooms</span></div>
                <div className="lp-window-body">
                  <div className="lp-room-top">
                    <span className="lp-live"><b />مباشر</span>
                    <span className="lp-room-name">رياضيات · الدوال الأسّية</span>
                    <span className="lp-avatars"><i>أ</i><i>س</i><i>م</i><em>+24</em></span>
                  </div>
                  <div className="lp-board">
                    <svg viewBox="0 0 320 150" className="lp-board-svg">
                      <path d="M20 125 L300 125" />
                      <path d="M40 140 L40 12" />
                      <path className="lp-curve" d="M40 122 C 120 120, 170 112, 210 90 S 270 30, 292 14" />
                      <text x="200" y="40">f(x) = eˣ</text>
                      <text x="58" y="70">lim f(x) = +∞</text>
                    </svg>
                    <span className="lp-board-tools"><i /><i /><i /><i /></span>
                  </div>
                  <div className="lp-room-bottom">
                    <span className="lp-speaking"><FontAwesomeIcon icon={faMicrophone} className="h-3 w-3" />الأستاذ يتكلّم</span>
                    <span className="lp-hand"><FontAwesomeIcon icon={faHandPointUp} className="h-3 w-3" />3 أيادٍ مرفوعة</span>
                  </div>
                </div>
              </div>
              <div className="lp-float is-ai">
                <span className="ic"><FontAwesomeIcon icon={faWandMagicSparkles} /></span>
                <span><small>الخبّاشة</small><b>لنبدأ بإشارة المشتقّة…</b></span>
              </div>
              <div className="lp-float is-award">
                <span className="ic"><FontAwesomeIcon icon={faAward} /></span>
                <span><small>وسام جديد</small><b>7 أيّام متتالية 🔥</b></span>
              </div>
            </div>
          </div>

          <div className="lp-wrap">
            <dl className="lp-stats">
              <div><dd>{MODULES.length}</dd><dt>قسماً في منصّة واحدة</dt></div>
              <div><dd>{REAL_TOOLS.length}</dd><dt>أدوات مراجعة مجّانية</dt></div>
              <div><dd>{verifiedSpecs}</dd><dt>تخصّصاً موثّقاً في دليل التوجيه</dt></div>
              <div><dd>0 دج</dd><dt>لإنشاء حسابك</dt></div>
            </dl>
          </div>
        </section>

        {/* ══════════ أقسام المنصّة ══════════ */}
        <section className="lp-sec" id="lp-modules" aria-labelledby="lp-modules-t">
          <div className="lp-wrap">
            <header className="lp-head">
              <span className="lp-kicker">كلّ ما نملكه</span>
              <h2 id="lp-modules-t" className="lp-h2">أقسام المنصّة</h2>
              <p className="lp-sub">من الحصّة المباشرة إلى اختيار التخصّص: كلّ قسم يحلّ مشكلة حقيقية يواجهها التلميذ أو الأستاذ في سنة البكالوريا.</p>
            </header>
            <div className="lp-modules">
              {MODULES.map((m) => (
                <Link key={m.title} href={m.href} className={`lp-mod is-${m.tone}`}>
                  <span className="lp-mod-ic" aria-hidden="true"><FontAwesomeIcon icon={MODULE_ICON[m.icon]} /></span>
                  {m.tag && <span className="lp-mod-tag">{m.tag}</span>}
                  <h3>{m.title}</h3>
                  <p>{m.desc}</p>
                  <span className="lp-mod-go">اكتشف <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════ ثلاث ميزات بالتفصيل ══════════ */}
        <section className="lp-sec is-tint" aria-label="كيف تعمل المنصّة">
          <div className="lp-wrap lp-rows">
            <article className="lp-row">
              <div className="lp-row-copy">
                <span className="lp-kicker"><FontAwesomeIcon icon={faChalkboard} className="h-3 w-3" /> غرف الدراسة</span>
                <h2 className="lp-h3">قسم كامل داخل متصفّح الهاتف</h2>
                <p>سبورة فيها رسوم مادّتك ومعادلاتها جاهزة، صوت على طريقة القسم، فيديو أو ملفّ بجانب السبورة، تمارين مباشرة، ومحاكاة بكالوريا بمواضيع 2008–2026.</p>
                <ul className="lp-checks">
                  <li>رفع اليد بالدور، والكلمة بإذن الأستاذ</li>
                  <li>«ما فهمتش هنا» بضغطة، أو سؤال دون اسمك</li>
                  <li>انسخ السبورة إلى كرّاسك لتراجعها بعد الحصّة</li>
                  <li>خفيفة على الشبكات الضعيفة</li>
                </ul>
                <Link href="/features/study-rooms" className="lp-link">كيف تعمل الغرف <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></Link>
              </div>
              <div className="lp-row-art" aria-hidden="true">
                <div className="lp-art-card">
                  <div className="lp-art-head"><b>تمرين مباشر</b><span>12 حلّاً وصل</span></div>
                  <div className="lp-art-grid">
                    {["أ", "س", "م", "ر", "ن", "ل"].map((x, i) => (
                      <span key={x} className={i % 3 === 0 ? "is-ok" : i % 3 === 1 ? "is-mid" : ""}><i>{x}</i><em /></span>
                    ))}
                  </div>
                </div>
              </div>
            </article>

            <article className="lp-row is-flip">
              <div className="lp-row-copy">
                <span className="lp-kicker"><FontAwesomeIcon icon={faLayerGroup} className="h-3 w-3" /> الدورات والمكتبة</span>
                <h2 className="lp-h3">تعلّم بترتيب، لا بالبحث في المجموعات</h2>
                <p>دورات منظّمة من أساتذة بدروس متتالية وتقدّم محفوظ عبر أجهزتك، ومكتبة ملخّصات ومواضيع مرتّبة حسب المادّة والشعبة، تُقرأ صفحةً صفحة داخل المنصّة.</p>
                <ul className="lp-checks">
                  <li>دورات مجّانية وأخرى مدفوعة بوضوح قبل الشراء</li>
                  <li>تقييمات التلاميذ لكلّ دورة وملخّص</li>
                  <li>كلّ ملفّ يُفتح بلا تحميل</li>
                </ul>
                <Link href="/register" className="lp-link">تصفّح الدورات بعد التسجيل <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></Link>
              </div>
              <div className="lp-row-art" aria-hidden="true">
                <div className="lp-art-card">
                  <div className="lp-art-course">
                    <span className="cover"><FontAwesomeIcon icon={faPlay} /></span>
                    <span className="meta"><b>الفيزياء · التطوّرات الرتيبة</b><small>14 درساً · فيديو وملفّات</small></span>
                  </div>
                  <div className="lp-art-progress"><span>تقدّمك</span><b>64%</b></div>
                  <div className="lp-art-bar"><i /></div>
                  <ol className="lp-art-lessons">
                    <li className="is-done">الدرس 1 · ثنائي القطب RC</li>
                    <li className="is-done">الدرس 2 · ثنائي القطب RL</li>
                    <li className="is-now">الدرس 3 · الاهتزازات الحرّة</li>
                  </ol>
                </div>
              </div>
            </article>

            <article className="lp-row">
              <div className="lp-row-copy">
                <span className="lp-kicker"><FontAwesomeIcon icon={faWandMagicSparkles} className="h-3 w-3" /> الخبّاشة</span>
                <h2 className="lp-h3">مساعدة ذكيّة تشرح ولا تحلّ مكانك</h2>
                <p>اكتب سؤالك بأسلوبك أو الصق نصّ التمرين: تشرح المفهوم، تقترح أوّل خطوة، وتتركك تكمل. وتضع لك خطّة مراجعة حسب شعبتك والأسابيع المتبقّية.</p>
                <ul className="lp-checks">
                  <li>معادلات مكتوبة بشكلها الرياضي الصحيح</li>
                  <li>خطّة مراجعة على مقاسك</li>
                  <li>متاحة في كلّ صفحة من المنصّة</li>
                </ul>
                <Link href="/features/ai-assistant" className="lp-link">تعرّف على الخبّاشة <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" /></Link>
              </div>
              <div className="lp-row-art" aria-hidden="true">
                <div className="lp-art-card lp-chat">
                  <p className="me">ما معنى أنّ النهاية تساوي +∞؟</p>
                  <p className="ai">يعني أنّ قيم الدالّة تكبر بلا حدّ كلّما كبُر x. جرّب: احسب e¹⁰ ثمّ e²⁰، ماذا تلاحظ؟</p>
                  <p className="me">تكبر بسرعة كبيرة!</p>
                  <p className="ai is-typing"><i /><i /><i /></p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* ══════════ للتلميذ · للأستاذ ══════════ */}
        <section className="lp-sec" aria-labelledby="lp-roles-t">
          <div className="lp-wrap">
            <header className="lp-head">
              <span className="lp-kicker">لكلّ دور مساحته</span>
              <h2 id="lp-roles-t" className="lp-h2">مصمّمة للتلميذ والأستاذ معاً</h2>
            </header>
            <div className="lp-roles">
              <article id="lp-students" className="lp-role">
                <span className="lp-role-ic"><FontAwesomeIcon icon={faGraduationCap} /></span>
                <h3>للتلميذ</h3>
                <p>كلّ ما تحتاجه لسنة البكالوريا، من الحصّة إلى التوجيه.</p>
                <ul className="lp-checks">{STUDENT_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
                <Link href="/register" className="lp-btn is-primary">ابدأ كتلميذ <FontAwesomeIcon icon={faArrowLeft} className="h-3.5 w-3.5" /></Link>
              </article>
              <article id="lp-teachers" className="lp-role is-teacher">
                <span className="lp-role-ic"><FontAwesomeIcon icon={faChalkboardUser} /></span>
                <h3>للأستاذ</h3>
                <p>قسمك الافتراضي: درّس، تابع، وانشر محتواك لتلاميذ كلّ الولايات.</p>
                <ul className="lp-checks">{TEACHER_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
                <div className="lp-role-btns">
                  <Link href="/register" className="lp-btn is-gold">سجّل كأستاذ <FontAwesomeIcon icon={faArrowLeft} className="h-3.5 w-3.5" /></Link>
                  <Link href="/contact" className="lp-btn is-line">تفعيل حساب أستاذ</Link>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ══════════ كيف تبدأ ══════════ */}
        <section className="lp-sec is-tint" aria-labelledby="lp-steps-t">
          <div className="lp-wrap">
            <header className="lp-head">
              <span className="lp-kicker">ثلاث خطوات</span>
              <h2 id="lp-steps-t" className="lp-h2">ابدأ في أقلّ من دقيقة</h2>
            </header>
            <ol className="lp-steps">
              {STEPS.map((st, i) => (
                <li key={st.title}><span className="n">{i + 1}</span><h3>{st.title}</h3><p>{st.body}</p></li>
              ))}
            </ol>
          </div>
        </section>

        {/* ══════════ أدوات بلا حساب + التطبيق ══════════ */}
        <section className="lp-sec" aria-labelledby="lp-tools-t">
          <div className="lp-wrap">
            <header className="lp-head">
              <span className="lp-kicker">جرّب قبل أن تسجّل</span>
              <h2 id="lp-tools-t" className="lp-h2">أدوات مفتوحة للجميع</h2>
              <p className="lp-sub">هذه الأدوات تعمل الآن بلا حساب.</p>
            </header>
            <div className="lp-tools">
              {NO_LOGIN_TOOLS.map((t) => (
                <Link key={t.href} href={t.href} className="lp-tool">
                  <span className="dot" style={{ background: t.color }} aria-hidden="true" />
                  <span className="min-w-0"><b>{t.name}</b><small>{t.cta}</small></span>
                  <FontAwesomeIcon icon={faArrowLeft} className="go h-3 w-3" />
                </Link>
              ))}
            </div>
            <AppPromoCard className="mt-8" />
          </div>
        </section>

        {/* ══════════ أسئلة ══════════ */}
        <section className="lp-sec is-tint" aria-labelledby="lp-faq-t">
          <div className="lp-wrap" style={{ maxWidth: 920 }}>
            <header className="lp-head">
              <span className="lp-kicker">أسئلة شائعة</span>
              <h2 id="lp-faq-t" className="lp-h2">قبل أن تبدأ</h2>
            </header>
            <div className="lp-faq">
              {LANDING.faq.map((f) => (
                <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════ الدعوة الأخيرة ══════════ */}
        <section className="lp-sec !pt-4" aria-labelledby="lp-cta-t">
          <div className="lp-wrap">
            <div className="lp-cta">
              <img src={logo} alt="" width={60} height={60} />
              <h2 id="lp-cta-t">سنة البكالوريا تبدأ هنا</h2>
              <p>انضمّ مجّاناً، وادرس مع أساتذتك وزملائك في منصّة واحدة.</p>
              <div className="lp-actions is-center">
                <Link href="/register" className="lp-btn is-white"><FontAwesomeIcon icon={faUserPlus} className="h-4 w-4" />أنشئ حسابك مجّاناً</Link>
                <Link href="/login" className="lp-btn is-glass"><FontAwesomeIcon icon={faRightToBracket} className="h-4 w-4 -scale-x-100" />لديّ حساب</Link>
              </div>
            </div>
          </div>
        </section>

        <SiteFooter variant="full" landingDescription={footerDescription} />
      </main>
    </>
  );
}
