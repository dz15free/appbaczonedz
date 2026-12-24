import Link from "next/link";
import { ARCHIVE } from "@/features/annales/annales-data";
import { BRANCHES, totalCoef } from "@/features/calculator/branches";
import { SPECIALTY_KEYS, specialty } from "@/features/rooms/exam-sim/exam-data";

/* ════════════════════════════════════════════════════════════
   ما تضيفه صفحة الحوليات فوق الروابط: لكلّ شعبة جدول يقول أيّ مادّة
   تحرّك المعدّل أكثر، وكم دقيقة تملك لكلّ نقطة، وكم دورة تجد هنا.

   كلّ رقم محسوب من جداول الموقع نفسها (المعاملات من حاسبة المعدّل،
   والمدد من المحاكاة، والدورات من الأرشيف) — لا رقم مكتوب باليد،
   ولا نصائح عامّة تصلح لأيّ صفحة. يُصيَّر على الخادم وحده.
════════════════════════════════════════════════════════════ */

/** المادّة نفسها باسمها في الأرشيف ← [في جدول المعاملات، في المحاكاة] */
const NAMES: Record<string, [string, string]> = {
  "الرياضيات": ["الرياضيات", "الرياضيات"],
  "الفيزياء": ["العلوم الفيزيائية", "العلوم الفيزيائية"],
  "العلوم الطبيعية والحياة": ["علوم الطبيعة والحياة", "العلوم الطبيعية"],
  "اللغة العربية وآدابها": ["اللغة العربية وآدابها", "اللغة العربية"],
  "اللغة الإنجليزية": ["اللغة الإنجليزية", "اللغة الإنجليزية"],
  "اللغة الفرنسية": ["اللغة الفرنسية", "اللغة الفرنسية"],
  "العلوم الإسلامية": ["العلوم الإسلامية", "العلوم الإسلامية"],
  "التاريخ والجغرافيا": ["التاريخ والجغرافيا", "تاريخ وجغرافيا"],
  "الفلسفة": ["الفلسفة", "الفلسفة"],
  "المحاسبة": ["تسيير محاسبي ومالي", "التسيير المحاسبي والمالي"],
  "الاقتصاد والمناجمنت": ["اقتصاد ومناجمنت", "الاقتصاد والمناجمنت"],
  "القانون": ["القانون", "القانون"],
  "هندسة ميكانيكية": ["التكنولوجيا (مادة التخصص)", "هندسة ميكانيكية"],
  "هندسة كهربائية": ["التكنولوجيا (مادة التخصص)", "هندسة كهربائية"],
  "هندسة مدنية": ["التكنولوجيا (مادة التخصص)", "هندسة مدنية"],
  "هندسة طرائق": ["التكنولوجيا (مادة التخصص)", "هندسة طرائق"],
  "اللغة الألمانية": ["لغة أجنبية 3 (إسبانية/ألمانية/إيطالية)", "اللغة الألمانية"],
  "اللغة الإسبانية": ["لغة أجنبية 3 (إسبانية/ألمانية/إيطالية)", "اللغة الإسبانية"],
  "اللغة الإيطالية": ["لغة أجنبية 3 (إسبانية/ألمانية/إيطالية)", "اللغة الإيطالية"],
};

const num = (n: number, digits: number) => String(Number(n.toFixed(digits))).replace(".", ",");

const hours = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

function minutesOf(stream: string, simName: string): number | null {
  for (const key of SPECIALTY_KEYS) {
    const sp = specialty(key);
    if (!sp?.label.startsWith(stream)) continue;
    const sub = sp.subjects.find((s) => s.name === simName);
    if (sub) return sub.duration;
  }
  return null;
}

function streamTables() {
  return ARCHIVE.streams.map((stream, si) => {
    const branch = BRANCHES.find((b) => b.ar === stream);
    const total = branch ? totalCoef(branch) : 0;
    const count = new Map<string, number>();
    for (const [, st, su] of ARCHIVE.papers) if (st === si) count.set(ARCHIVE.subjects[su], (count.get(ARCHIVE.subjects[su]) ?? 0) + 1);
    const rows = [...count].flatMap(([subject, sessions]) => {
      const names = NAMES[subject];
      const row = names && branch?.subjects.find((s) => s.name === names[0] && !s.optional);
      if (!row) return []; // الأمازيغية اختيارية: خارج القاسم
      return [{ subject, sessions, coef: row.coef, calcName: names[0], minutes: minutesOf(stream, names[1]) }];
    }).sort((a, b) => b.coef - a.coef);
    /* الأثقل: مادّة التخصّص تظهر أربع مرّات في تقني رياضي وتُحسب مرّة */
    const heavy: { name: string; coef: number }[] = [];
    for (const s of [...(branch?.subjects ?? [])].filter((x) => !x.optional).sort((a, b) => b.coef - a.coef).slice(0, 3)) heavy.push({ name: s.name, coef: s.coef });
    return { stream, slug: branch?.slug ?? "", total, rows, heavy, share: heavy.reduce((t, h) => t + h.coef, 0) / (total || 1) };
  });
}

/* من مقارنة روابط الملفّات في `annales-data` (الدورات 2008–2026). «أغلب
   الدورات» حيث اختلف الرابط في دورة واحدة. تُراجَع إن أُعيد توليد الجدول. */
const SHARED = [
  { subject: "العلوم الفيزيائية", note: "موضوع واحد لرياضيات وتقني رياضي في كلّ الدورات. وموضوع علوم تجريبية مختلف عنه دائماً: هو تدريبك الإضافي إن كنت في إحداهما، والعكس." },
  { subject: "الرياضيات", note: "لكلّ من علوم تجريبية ورياضيات وتقني رياضي وتسيير واقتصاد موضوعه الخاصّ. أمّا آداب وفلسفة ولغات أجنبية فلهما الموضوع نفسه في أغلب الدورات." },
  { subject: "علوم الطبيعة والحياة", note: "موضوع علوم تجريبية غير موضوع رياضيات في كلّ الدورات." },
  { subject: "الفلسفة", note: "علوم تجريبية ورياضيات لهما موضوع واحد في أغلب الدورات، وتقني رياضي وتسيير واقتصاد لهما موضوع آخر مشترك. فتلميذ علوم تجريبية يجد في ملفّ تقني رياضي أسئلة لم يرها." },
  { subject: "التاريخ والجغرافيا", note: "مشترك بين علوم تجريبية ورياضيات وتقني رياضي. ولكلّ من آداب وفلسفة، وتسيير واقتصاد، ولغات أجنبية موضوعه." },
  { subject: "العربية والفرنسية والإنجليزية", note: "مشتركة بين علوم تجريبية ورياضيات وتقني رياضي وتسيير واقتصاد في أغلب الدورات. ولآداب وفلسفة موضوع، وللغات أجنبية موضوع آخر." },
  { subject: "العلوم الإسلامية", note: "موضوع واحد لكلّ الشعب في أغلب الدورات: يكفيك أن تفتحه من شعبتك." },
];

const PARTIAL = ["الرياضيات", "الفيزياء", "علوم الطبيعة والحياة", "الفلسفة", "التاريخ والجغرافيا", "الفرنسية", "الإنجليزية"];

export function AnnalesGuide() {
  const tables = streamTables();
  return (
    <div className="mt-12 space-y-11">
      <section aria-labelledby="annales-weight">
        <h2 id="annales-weight" className="bz-feature-h2">بأيّ مادّة تبدأ؟ الأرقام حسب شعبتك</h2>
        <p className="mt-2 text-[14px] leading-8 text-text-muted">
          «أثر نقطة» هو ما يزيد في معدّلك العامّ إن ربحت نقطة واحدة في تلك المادّة. و«وقت النقطة» هو المدّة مقسومة على 20:
          اضربه في تنقيط التمرين تعرف متى تنتقل إلى التالي.
        </p>
        <div className="mt-4 space-y-2.5">
          {tables.map((t, i) => (
            <details key={t.stream} open={i === 0} className="overflow-hidden rounded-2xl border border-[var(--bz-line)] bg-[var(--bz-surface)]">
              <summary className="cursor-pointer px-4 py-3.5 text-[14.5px] font-extrabold text-[var(--bz-ink)]">{t.stream}</summary>
              <div className="border-t border-[var(--bz-line)] px-4 pb-4 pt-3">
                <p className="text-[13.5px] leading-7 text-text-muted">
                  {t.heavy.map((h) => `${h.name} (${h.coef})`).join("، ")}: ثلاث موادّ تساوي وحدها {Math.round(t.share * 100)}% من مجموع المعاملات ({t.total}).
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-[12.5px] sm:text-[13px]">
                    <thead>
                      <tr className="text-[11.5px] text-[var(--bz-ink-2)]">
                        {["المادّة", "المعامل", "أثر نقطة", "المدّة", "وقت النقطة", "الدورات"].map((h) => <th key={h} scope="col" className="py-2 pe-2 text-start align-bottom font-bold leading-4 sm:pe-3">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {t.rows.map((r) => (
                        <tr key={r.subject} className="border-t border-[var(--bz-line)]">
                          <th scope="row" className="py-2 pe-2 sm:pe-3 text-start font-bold text-[var(--bz-ink)]">{r.subject}</th>
                          <td className="py-2 pe-2 sm:pe-3">{r.coef}</td>
                          <td className="py-2 pe-2 sm:pe-3 font-bold text-[var(--bz-ink)]"><span dir="ltr">+{num(r.coef / t.total, 2)}</span></td>
                          <td className="whitespace-nowrap py-2 pe-2 sm:pe-3">{r.minutes ? hours(r.minutes) : "—"}</td>
                          <td className="whitespace-nowrap py-2 pe-2 sm:pe-3">{r.minutes ? `${num(r.minutes / 20, 1)} د` : "—"}</td>
                          <td className="py-2 pe-2 sm:pe-3">{r.sessions}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Link href={`/calculate/${t.slug}`} className="mt-3 inline-flex min-h-10 items-center text-[13px] font-bold text-[#2A27D8] hover:underline">جرّب علاماتك في حاسبة {t.stream}</Link>
              </div>
            </details>
          ))}
        </div>
        <p className="mt-3 text-[12.5px] leading-7 text-text-muted">
          المدّة بالساعات والدقائق، و«الدورات» عدد المواضيع الموجودة هنا. المدد هي المعتمدة في محاكاة الموقع، وحيث وضعنا «—» فلا مدّة مؤكّدة عندنا. وإن خالفتها المدّة المكتوبة على ورقة دورة قديمة فاعتمد ما على الورقة.
        </p>
      </section>

      <section aria-labelledby="annales-example">
        <h2 id="annales-example" className="bz-feature-h2">مثال: رياضيات علوم تجريبية</h2>
        <p className="mt-2 text-[14px] leading-8 text-text-muted">
          المدّة 3 ساعات ونصف، أي 210 دقائق، فوقت النقطة 10 دقائق ونصف. تمرين على 4 نقاط حقّه 42 دقيقة، وتمرين على 7 نقاط حقّه
          ساعة و13 دقيقة تقريباً. فإن بلغت الدقيقة 50 في تمرين الأربع نقاط فأنت تأخذ من وقت المسألة. وحين تتدرّب، اكتب بجانب كلّ
          تمرين الوقت الذي أخذته فعلاً: الفرق بينه وبين حقّه يدلّك على ما ينقصك، الفهم أم السرعة.
        </p>
      </section>

      <section aria-labelledby="annales-shared">
        <h2 id="annales-shared" className="bz-feature-h2">مواضيع مشتركة بين الشعب، وأين تجد تمارين جديدة</h2>
        <p className="mt-2 text-[14px] leading-8 text-text-muted">
          قارنّا ملفّات الأرشيف شعبةً بشعبة. حيث يتطابق الموضوع لن تكسب شيئاً من فتحه مرّتين، وحيث يختلف فهو تدريب إضافي لك،
          بعد أن تتأكّد أنّ الدرس في برنامجك.
        </p>
        <dl className="bz-feature-details">
          {SHARED.map((x) => <div key={x.subject}><dt>{x.subject}</dt><dd>{x.note}</dd></div>)}
        </dl>
      </section>

      <section aria-labelledby="annales-traps">
        <h2 id="annales-traps" className="bz-feature-h2">ما يجب أن تعرفه عن هذا الأرشيف</h2>
        <dl className="bz-feature-details">
          <div><dt>مكان الحلّ تغيّر في 2025</dt><dd>من 2008 إلى 2024 الحلّ في آخر ملفّ الموضوع نفسه: لا تنزل إلى نهايته قبل أن تحاول. ومن 2025 هو ملفّ مستقلّ له زرّ «الحلّ».</dd></div>
          <div><dt>2016 فيها دورتان</dt><dd>الدورة الجزئية 2016 موجودة لعلوم تجريبية في سبع موادّ: {PARTIAL.join("، ")}. وفي رياضيات وتقني رياضي وتسيير واقتصاد نجد منها الفلسفة والتاريخ والجغرافيا والفرنسية والإنجليزية فقط، وفي لغات أجنبية التاريخ والجغرافيا وحدها.</dd></div>
          <div><dt>2017 فيها دورة استثنائية</dt><dd>وهي متوفّرة لكلّ الشعب في كلّ الموادّ، فلك من 2017 موضوعان مختلفان في المادّة الواحدة.</dd></div>
          <div><dt>ما ينقص</dt><dd>اللغة الإيطالية تبدأ هنا من 2015، وحلّ اللغة الأمازيغية لدورة 2025 غير متوفّر. نكتب ذلك أمام الموضوع بدل أن نضع رابطاً لا يحوي الحلّ.</dd></div>
        </dl>
      </section>
    </div>
  );
}
