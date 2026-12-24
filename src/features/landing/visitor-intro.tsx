"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faBookOpen } from "@fortawesome/free-solid-svg-icons";
import { PublicHeader } from "@/components/public-shell";
import { SiteFooter } from "@/components/ui/site-footer";
import { getFeaturePage } from "@/features/landing/features-data";
import { VisitorSessions } from "@/features/landing/visitor-sessions";
import { FEATURE_ICON } from "@/features/landing/feature-icon";

/* ════════════════════════════════════════════════════════════
   ما يراه الزائر بلا حساب في الغرف والمجتمع والمكتبة والخبّاشة.

   كان يُرمى مباشرة إلى تسجيل الدخول: لا يعرف ماذا وراء الباب، ومراجع
   أيّ خدمة يرى جداراً. الآن: ما هذه الصفحة، كيف تعمل، ما المفتوح
   بلا حساب، ثمّ الدخول — مع العودة إلى الرابط نفسه بعده.

   النصّ من `features-data` نفسه، فلا نسختان تتباعدان.
   ════════════════════════════════════════════════════════════ */

type Area = "rooms" | "community" | "library" | "aibot";

const AREAS: Record<Area, { feature: string; title: string; lede: string; need: string; insideTitle: string; inside: { t: string; d: string }[]; open: { href: string; label: string; hint: string }[] }> = {
  rooms: {
    feature: "study-rooms",
    title: "غرف الدراسة",
    lede: "حصّة مباشرة من المتصفّح: سبورة، صوت، فيديو معاً، وامتحان بوقته الرسمي.",
    need: "الدخول إلى الغرفة يحتاج حساباً مجّانياً، ليعرف الأستاذ من يحضر معه ومن رفع يده.",
    insideTitle: "ماذا يحدث داخل حصّة",
    inside: [
      { t: "لم تفهم نقطة؟", d: "تضغط «ما فهمتش هنا» فيرى الأستاذ أين توقّف القسم. ويمكنك أن تسأل دون أن يظهر اسمك." },
      { t: "تأخّرت عن البداية؟", d: "تعيد ما كُتب على السبورة من أوّله، ثمّ تنسخه إلى كرّاسك وتحفظه PDF." },
      { t: "الميكروفون", d: "تدخل مستمعاً ولا يُطلب منك إذن الميكروفون. يُفتح حين يعطيك الأستاذ الكلمة وتضغط أنت، ولا توجد كاميرا." },
      { t: "امتحان جماعي", d: "موضوع من 2008 إلى 2026 بوقته الرسمي عند الجميع. تكتب حلّك أو تصوّر ورقتك، وتصلك العلامة." },
      { t: "فتحت الرابط من فيسبوك أو إنستغرام؟", d: "متصفّحهما الداخلي لا يدعم الميكروفون. افتح الرابط في Chrome أو Safari." },
    ],
    open: [
      { href: "/features/group-voice", label: "الصوت داخل الغرف", hint: "كيف تُعطى الكلمة، وماذا تفعل إن ضعفت الشبكة" },
      { href: "/tools/exam-simulator", label: "محاكاة البكالوريا", hint: "موضوع كامل بوقته الرسمي، وحدك" },
      { href: "/annales", label: "حوليات البكالوريا", hint: "مواضيع 2008–2026 لكلّ الشعب" },
    ],
  },
  community: {
    feature: "community",
    title: "مجتمع تلاميذ البكالوريا",
    lede: "أسئلة وأجوبة في الدروس والتمارين، مع مجموعة لكلّ مادّة.",
    need: "المنشورات والتعليقات لأصحاب الحسابات، حتى تبقى المساحة دراسية ومحترمة. الحساب مجّاني.",
    insideTitle: "ماذا تكتب فيه، ومن يراه",
    inside: [
      { t: "سؤال في تمرين", d: "ترفق صورة التمرين وتكتب الخطوة التي توقّفت عندها. يجيبك زميل أو أستاذ، وقد تعلّق الخبّاشة بردّ مكتوب عليه أنّه آليّ." },
      { t: "مجموعة لكلّ مادّة", d: "لكلّ مجموعة أعضاؤها وملفّاتها، فلا يضيع سؤال الفلسفة بين تمارين الرياضيات." },
      { t: "هل يظهر اسمي؟", d: "نعم في المنشورات. إن أردت أن تسأل بلا اسم فذلك ممكن داخل غرف الدراسة." },
      { t: "ما لا يُقبل", d: "الإعلانات والرسائل المتكرّرة والإساءة. لكلّ منشور زرّ تبليغ تراجعه الإدارة." },
    ],
    open: [
      { href: "/blog", label: "المقالات", hint: "طرق المراجعة والمنهجية، مادّة بمادّة" },
      { href: "/guides", label: "أدلّة المراجعة", hint: "دليل لكلّ شعبة" },
      { href: "/help", label: "دليل المنصّة", hint: "كيف تستعمل كلّ قسم" },
    ],
  },
  library: {
    feature: "file-sharing",
    title: "مكتبة البكالوريا",
    lede: "ملخّصات وسلاسل ومواضيع ينشرها الأساتذة وفريق BacZone، تقرؤها في مكانها.",
    need: "داخل حسابك تبحث في المكتبة وتقيّم الملفّات. والمصادر المجّانية تقرؤها من الآن بلا تسجيل.",
    insideTitle: "ما الذي يزيده الحساب",
    inside: [
      { t: "القراءة دون تحميل", d: "يُفتح الملفّ داخل المنصّة صفحةً صفحة، فتقرؤه من الهاتف دون أن يبقى في ذاكرته." },
      { t: "الملفّ في الغرفة", d: "يعرض الأستاذ الملفّ بجانب السبورة، وحين ينتقل إلى صفحة أخرى ينتقل الجميع معه." },
      { t: "المجّاني والمدفوع", d: "المصادر المجّانية مفتوحة للجميع في صفحة المصادر. وبعض الأساتذة ينشرون ملفّات مدفوعة، وسعرها ظاهر قبل فتحها." },
      { t: "ملفّ يخصّك نُشر دون إذنك؟", d: "راسلنا من صفحة «اتصل بنا» مع رابطه، فنراجعه ونحذفه." },
    ],
    open: [
      { href: "/resources", label: "المصادر المجّانية", hint: "ملخّصات ومواضيع PDF حسب المادّة" },
      { href: "/summaries", label: "ملخّصات الدروس", hint: "كلّ الشعب، وحدة بوحدة" },
      { href: "/annales", label: "حوليات البكالوريا", hint: "مواضيع 2008–2026 لكلّ الشعب" },
    ],
  },
  aibot: {
    feature: "ai-assistant",
    title: "الخبّاشة",
    lede: "مساعدة دراسية آلية: تشرح الخطوة التي توقّفت عندها، من نصّك أو صورتك أو ملفّك.",
    need: "محادثتك مع الخبّاشة تُحفظ في حسابك وحدك، لذلك تحتاج إلى تسجيل الدخول. الحساب مجّاني.",
    insideTitle: "كيف تأخذ منها جواباً ينفعك",
    inside: [
      { t: "اسأل عن خطوة لا عن التمرين كلّه", d: "ألصق الحلّ النموذجي وقل: لماذا انتقلنا من السطر الثاني إلى الثالث؟ تأخذ شرحاً لتلك النقطة بالذات." },
      { t: "أرسل ملفّاً أو صورة", d: "تقرأ PDF وWord والصور، فتسألها عن درسك أنت لا عن درس عامّ." },
      { t: "اطلب تمريناً بأرقام أخرى", d: "حلّه وحدك، ثمّ أرسل حلّك لتراجعه معك." },
      { t: "أين تُخطئ", d: "في الحسابات الطويلة خصوصاً. راجع النتيجة بنفسك، وخذ المعاملات والمواعيد من صفحاتها في الموقع لا منها." },
    ],
    open: [
      { href: "/tools/study-planner", label: "برنامج المراجعة", hint: "حوّل أسبوعك إلى خطّة" },
      { href: "/calculate", label: "حساب المعدّل", hint: "بمعاملات شعبتك" },
      { href: "/summaries", label: "ملخّصات الدروس", hint: "كلّ الشعب، وحدة بوحدة" },
    ],
  },
};

export function VisitorIntro({ area }: { area: Area }) {
  const a = AREAS[area];
  const f = getFeaturePage(a.feature)!;
  const [next, setNext] = useState(`/${area}`);
  useEffect(() => setNext(window.location.pathname + window.location.search), []);
  const q = `?next=${encodeURIComponent(next)}`;

  return (
    <>
      <PublicHeader />
      <main className="min-h-screen bg-[var(--bz-bg)]">
        <div className="mx-auto max-w-3xl px-4 pb-14 pt-6 sm:pt-10">
          <header className="bz-feature-hero !mt-0">
            <span className="bz-feature-icon" aria-hidden="true"><FontAwesomeIcon icon={FEATURE_ICON[f.icon]} /></span>
            <h1>{a.title}</h1>
            <p className="bz-feature-lede">{a.lede}</p>
            <p className="mt-4 text-[14px] leading-8 text-text-muted">{a.need}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link href={`/register${q}`} className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-6 text-[15px] font-extrabold text-white transition hover:brightness-110">أنشئ حساباً مجّانياً</Link>
              <Link href={`/login${q}`} className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-border bg-surface px-6 text-[15px] font-bold transition hover:border-primary">لديّ حساب</Link>
            </div>
          </header>

          {area === "rooms" && <VisitorSessions />}

          <section className="mt-9">
            <h2 className="bz-feature-h2">{a.insideTitle}</h2>
            <dl className="bz-feature-details">
              {a.inside.map((d) => <div key={d.t}><dt>{d.t}</dt><dd>{d.d}</dd></div>)}
            </dl>
            <Link href={`/features/${f.slug}`} className="mt-4 inline-flex min-h-11 items-center gap-2 text-[14px] font-bold text-primary hover:underline">
              الشرح الكامل لهذه الميزة <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" />
            </Link>
          </section>

          <section className="mt-9">
            <h2 className="bz-feature-h2">مفتوح لك الآن بلا حساب</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {a.open.map((o) => (
                <Link key={o.href} href={o.href} className="bz-feature-mini">
                  <span className="min-w-0"><b>{o.label}</b><small>{o.hint}</small></span>
                  <FontAwesomeIcon icon={faBookOpen} className="ms-auto h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
