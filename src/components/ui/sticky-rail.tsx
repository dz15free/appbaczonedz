"use client";

import { useEffect, useRef, type ReactNode } from "react";

/* ════════════════════════════════════════════════════════════
   عمود جانبي يرافق الصفحة

   🐛 ما يعالجه: عمود الرئيسية أقصر بكثير من المحتوى، فينتهي ويبقى مكانه
   فراغاً حتى آخر الصفحة.

   السلوك: ينزل مع الصفحة حتى تظهر نهايته فيثبت عليها، وعند الصعود يصعد
   معها حتى تظهر بدايته فيثبت تحت الترويسة. والأقصر من الشاشة يثبت تحت
   الترويسة مباشرةً. لا شريط تمرير داخلي.

   التثبيت من `position: sticky` نفسه، ولا نكتب شيئاً إلّا عند انقلاب
   الاتّجاه: موضع يُحسب مع كلّ تمريرة يرتجف لأنّ المتصفّح يمرّر قبل أن
   يصل حسابنا. والفاصل فوق العمود يحفظ مكانه لحظة الانقلاب فلا يقفز.
   ════════════════════════════════════════════════════════════ */
const GAP = 24;

export function StickyRail({ children, className = "" }: { children: ReactNode; className?: string }) {
  const col = useRef<HTMLElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = col.current, s = spacer.current, r = rail.current;
    if (!c || !s || !r) return;

    let down = true;
    let last = window.scrollY;
    let fits: boolean | null = null;

    /* موضع العمود داخل مكانه عند التمريرة السابقة: عليه يُثبَّت الفاصل،
       فتتحرّك أوّل لفّة صعود مع الصفحة ولو كانت قفزة واحدة */
    const offset = () => Math.max(0, r.getBoundingClientRect().top - c.getBoundingClientRect().top);
    let at = 0;

    const place = () => {
      const head = document.querySelector(".bz-header")?.getBoundingClientRect().height ?? 0;
      const view = document.documentElement.clientHeight;
      const tall = r.offsetHeight;
      const nowFits = tall + head + GAP * 2 <= view;
      if (nowFits !== fits) { fits = nowFits; if (fits) s.style.height = "0px"; }
      if (fits || down) {
        r.style.bottom = "auto";
        r.style.top = `${fits ? head + GAP : view - tall - GAP}px`;
      } else {
        r.style.top = "auto";
        r.style.bottom = `${view - tall - head - GAP}px`;
      }
    };

    const onScroll = () => {
      const y = window.scrollY;
      if (y === last) return;
      const goingDown = y > last;
      last = y;
      if (!fits && goingDown !== down) {
        s.style.height = `${at}px`;
        down = goingDown;
        place();
      }
      at = offset();
    };

    const refit = () => { place(); at = offset(); };
    refit();
    /* البطاقات تصل بعد القراءة فيطول العمود، والنافذة قد يتغيّر مقاسها */
    const ro = new ResizeObserver(refit);
    ro.observe(r);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refit);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", refit);
    };
  }, []);

  return (
    <aside ref={col} className="[overflow-anchor:none]">
      <div ref={spacer} aria-hidden="true" />
      <div ref={rail} className={`sticky ${className}`}>{children}</div>
    </aside>
  );
}
