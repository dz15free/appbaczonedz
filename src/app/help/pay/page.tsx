import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/ui/icon";
import { OG_DEFAULT } from "@/lib/seo";
import { FILMS, GuideVideo } from "@/features/help/guide-video";
import { absUrl } from "@/lib/site-url";

/* ════════════════════════════════════════════════════════════
   من التطبيق إلى الموقع — شرح بالصور لمن يدفع أوّل مرّة

   الصور شاشات المنصّة نفسها، وخانات الحساب فيها مُفرَّغة عمداً: من
   يرى رقماً في صورة قد يحوّل إليه.

   🔒 الشرح للموقع وحده. تطبيق Android يفتح صفحات الموقع داخله، وسياسة
   Google Play لا تسمح هناك بدعوة إلى الشراء من الخارج: فيه يظهر خبر
   قصير لا خطوات.
════════════════════════════════════════════════════════════ */

const TITLE = "كيف تشتري من الموقع وتدرس في التطبيق";
const DESC = "شرح بالصور، خطوة بخطوة: من التطبيق إلى موقع baczone.app، ثمّ الدفع بالبطاقة أو BaridiMob أو من مكتب البريد، والعودة إلى التطبيق.";

export const metadata: Metadata = {
  title: TITLE, description: DESC, alternates: { canonical: "/help/pay" },
  openGraph: { images: OG_DEFAULT, type: "article", locale: "ar_DZ", url: absUrl("/help/pay"), title: TITLE, description: DESC, siteName: "BacZone" },
};

interface Step { img: string; alt: string; title: string; text: string; more?: string }

const BEFORE: Step[] = [
  { img: "1-save", alt: "شاشة الغرفة في التطبيق وعليها زرّ كيف أدخل؟ شرح بالصور", title: "في التطبيق: اضغط «كيف أدخل؟»",
    text: "افتح الغرفة أو الدورة أو الملخّص، واقرأ نبذته، ثمّ اضغط «كيف أدخل؟». نحفظه لك، فتجده في الموقع دون بحث." },
  { img: "2-browser", alt: "خانة العنوان في المتصفّح وفيها baczone.app", title: "افتح المتصفّح واكتب baczone.app",
    text: "المتصفّح هو Chrome أو أيّ برنامج تفتح به المواقع. اكتب العنوان في الخانة التي في الأعلى، ثمّ اضغط زرّ الدخول في لوحة المفاتيح." },
  { img: "3-login", alt: "صفحة تسجيل الدخول في الموقع", title: "ادخل بحسابك نفسه",
    text: "اكتب البريد وكلمة المرور اللذين تستعملهما في التطبيق. هذه أهمّ خطوة: ما تشتريه يُفتح في الحساب الذي دفعت به.", more: "نسيت كلمة المرور؟ اكتب بريدك واضغط «نسيت كلمة المرور؟» فيصلك رابط تغييرها." },
  { img: "10-item", alt: "صفحة الغرفة في الموقع بعد تسجيل الدخول", title: "تُفتح لك صفحة ما اخترته وحدها",
    text: "بعد تسجيل الدخول ننقلك مباشرة إلى الغرفة أو الدورة أو الملخّص الذي ضغطت عليه في التطبيق. اقرأ وانزل إلى السعر.", more: "لم تظهر؟ تجدها في «قائمتي» في الصفحة الرئيسية: اضغط «أكمل»." },
  { img: "5-method", alt: "اختيار طريقة الدفع وزرّ ادفع", title: "اختر طريقة الدفع واضغط «ادفع»",
    text: "البطاقة الذهبية أو CIB: تكتب بياناتها في صفحة Chargily الآمنة، ويُفتح المحتوى مباشرة. تحويل عبر بريد الجزائر: من BaridiMob أو من مكتب البريد، وشرحهما تحت." },
];
const WAYS: Step[] = [
  { img: "6-mob", alt: "معلومات التحويل من BaridiMob وأزرار النسخ", title: "من BaridiMob",
    text: "اضغط «نسخ» بجانب رقم الحساب. افتح BaridiMob، اختر التحويل، والصق الرقم والمبلغ. تأكّد من الاسم قبل أن تؤكّد، ثمّ خذ لقطة شاشة للوصل." },
  { img: "7-post", alt: "معلومات الدفع في مكتب البريد وزرّ حفظها صورة", title: "من مكتب البريد",
    text: "اختر «مكتب البريد» واضغط «احفظها صورة في هاتفك». أظهر الصورة لعون الشبّاك، وادفع المبلغ، وخذ الوصل ثمّ صوّره." },
];
const AFTER: Step[] = [
  { img: "8-receipt", alt: "مكان إرفاق صورة الوصل وزرّ أرسل الوصل", title: "أرسل صورة الوصل",
    text: "ارجع إلى الصفحة نفسها، اضغط «اختر صورة الوصل»، ثمّ «أرسل الوصل».", more: "تأكّد أنّ المبلغ والتاريخ ورقم العملية واضحة في الصورة." },
  { img: "9-open", alt: "إشعار فُتح لك المحتوى", title: "ارجع إلى التطبيق وادرس",
    text: "بعد أن تتأكّد الإدارة من وصول المبلغ يصلك إشعار «فُتح لك المحتوى». افتح التطبيق وادخل: لا تحتاج إلى كود ولا إلى أيّ خطوة أخرى." },
];

function StepCard({ s, n }: { s: Step; n?: number }) {
  return (
    <li className="bz-how-step">
      <Image src={`/guide/pay/${s.img}.webp`} alt={s.alt} width={624} height={800} unoptimized />
      <div>
        {n && <i aria-hidden="true">{n}</i>}
        <h3>{s.title}</h3>
        <p>{s.text}</p>
        {s.more && <small>{s.more}</small>}
      </div>
    </li>
  );
}

const DIFF: [string, boolean, boolean][] = [
  ["حضور الحصص والمراجعة", true, true],
  ["فتح ما اشتريته", true, true],
  ["قراءة النبذة وملفّ الأستاذ", true, true],
  ["رؤية السعر والدفع", false, true],
];

const FAQ: [string, string][] = [
  ["دفعت، ولم يُفتح المحتوى في التطبيق", "تأكّد أنّك في التطبيق بالحساب نفسه الذي دفعت به. إن كان هو نفسه وأرسلت الوصل، فانتظر تأكيد الإدارة أو اكتب لها في محادثة الدفع في «الرسائل»."],
  ["لا أجد «قائمتي» في الموقع", "تظهر في الصفحة الرئيسية بعد تسجيل الدخول، وفيها ما حفظته ولم تشتره بعد. إن لم تظهر فأنت بحساب آخر، أو لم تضغط في التطبيق «كيف أدخل؟» أو «احفظ في قائمتي»."],
  ["الأستاذ أرسل لي رابطاً", "افتحه واقرأ النبذة، ثمّ ادخل بحسابك وادفع من الصفحة نفسها. لا تحتاج إلى الخطوات الأربع الأولى."],
  ["هل ترون رقم بطاقتي؟", "لا. تكتبه في صفحة Chargily وحدها. ولا نطلب منك أبداً رقم بطاقتك ولا رمزها السرّي، في رسالة أو مكالمة."],
];

export default function PayHelpPage() {
  return (
    <AppShell>
      <div className="bz-help mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:pt-10">
        <nav aria-label="مسار التنقّل" className="bz-help-crumbs">
          <Link href="/help">دليل المنصّة</Link><span aria-hidden="true">←</span><span data-buy-hide>الشراء بالصور</span><span data-buy-only>المحتوى المدفوع</span>
        </nav>

        <div data-buy-only className="bz-help-hero">
          <h1>المحتوى المدفوع في التطبيق</h1>
          <p>لا شراء داخل التطبيق. ما تشتريه في موقع baczone.app بحسابك نفسه يُفتح هنا وحده.</p>
        </div>

        <div data-buy-hide>
          <header className="bz-help-hero">
            <h1>{TITLE}</h1>
            <p>التطبيق للدراسة، والدفع في الموقع. الحساب واحد في الاثنين، فما تشتريه في الموقع تجده مفتوحاً في التطبيق.</p>
          </header>

          <div className="bz-films is-one"><GuideVideo film={FILMS.pay} /></div>

          <table className="bz-how-diff">
            <caption className="sr-only">ما الذي تفعله في التطبيق وفي الموقع</caption>
            <thead><tr><td /><th scope="col">التطبيق</th><th scope="col">الموقع</th></tr></thead>
            <tbody>
              {DIFF.map(([what, app, web]) => (
                <tr key={what}>
                  <th scope="row">{what}</th>
                  {[app, web].map((ok, i) => <td key={i} data-no={!ok || undefined}>{ok ? <><Icon name="check" size={18} /><span className="sr-only">نعم</span></> : "لا"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="bz-how-h">من التطبيق إلى الدفع</h2>
          <ol className="bz-how">{BEFORE.map((s, i) => <StepCard key={s.img} s={s} n={i + 1} />)}</ol>

          <h2 className="bz-how-h">إن اخترت التحويل عبر بريد الجزائر</h2>
          <p className="bz-help-callout is-note"><b>انتبه</b>خانات الحساب فارغة في هذه الصور. خذ الرقم والاسم من شاشة الدفع في حسابك وحدها، ولا تحوّل إلى رقم وصلك في رسالة أو تعليق.</p>
          <ul className="bz-how">{WAYS.map((s) => <StepCard key={s.img} s={s} />)}</ul>
          <ol className="bz-how" start={6}>{AFTER.map((s, i) => <StepCard key={s.img} s={s} n={i + 6} />)}</ol>

          <h2 className="bz-how-h">أسئلة تتكرّر</h2>
          <dl className="bz-how-faq">{FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>

          <aside className="bz-help-end">
            <h2>توقّفت عند خطوة؟</h2>
            <p>راسلنا واذكر رقم الخطوة وما يظهر لك، ومعها صورة للشاشة إن أمكن.</p>
            <div><Link href="/contact" className="bz-help-btn">اتصل بنا</Link><Link href="/help#ch-pay" className="bz-help-ghost">كلّ ما يخصّ الدفع</Link></div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
