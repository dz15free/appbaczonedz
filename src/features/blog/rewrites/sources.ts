/* ════════════════════════════════════════════════════════════
   قسم «المصادر» في آخر كلّ مقال من مقالات لوحة الإدارة (ديسمبر 2026)

   كلّ قائمة خاصّة بمقالها: تذكر المرجع الرسمي لكلّ معلومة عن الامتحان
   (المدد، المعاملات، الرزنامة، بطاقة الرغبات، القانون)، والدراسة
   العلمية وراء كلّ نصيحة مراجعة يذكرها المقال. لا يُذكر مرجع لم يُبنَ
   عليه شيء في النصّ.

   يُضاف القسم إلى أحدث نسخة من كلّ مقال (انظر index.ts)، ويحلّ محلّ
   سطر «المصدر» أو «المرجع» القديم إن وُجد. وتاريخ SOURCES_SINCE يجعل
   لوحة الإدارة تعرض المقالات الـ25 من جديد ليُطبَّق كلّ منها.
   ════════════════════════════════════════════════════════════ */

export const SOURCES_SINCE = 1798056000000; // 23 ديسمبر 2026، 20:00 UTC

/* مراجع مشتركة تتكرّر في أكثر من مقال: صياغة واحدة دقيقة لكلّ منها */
const MEN = `وزارة التربية الوطنية (education.gov.dz): القرارات والمناشير المتعلّقة بامتحان البكالوريا`;
const ONEC = `الديوان الوطني للامتحانات والمسابقات (ONEC)، موقع البكالوريا <a href="https://bac.onec.dz">bac.onec.dz</a>: الاستدعاءات والنتائج والتعليمات الرسمية للمترشّحين`;
const ONPS = (book: string) => `${book}، الديوان الوطني للمطبوعات المدرسية (ONPS)`;
const DUNLOSKY = `Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., &amp; Willingham, D. T. (2013). Improving students' learning with effective learning techniques. <em>Psychological Science in the Public Interest</em>, 14(1), 4–58.`;
const ROEDIGER = `Roediger, H. L., &amp; Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. <em>Psychological Science</em>, 17(3), 249–255.`;
const KARPICKE = `Karpicke, J. D., &amp; Blunt, J. R. (2011). Retrieval practice produces more learning than elaborative studying with concept mapping. <em>Science</em>, 331(6018), 772–775. <a href="https://pubmed.ncbi.nlm.nih.gov/21252317/">PubMed</a>`;
const CEPEDA = `Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., &amp; Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. <em>Psychological Bulletin</em>, 132(3), 354–380.`;
const ROHRER = `Rohrer, D., &amp; Taylor, K. (2007). The shuffling of mathematics problems improves learning. <em>Instructional Science</em>, 35(6), 481–498.`;
const PARUTHI = `Paruthi, S., et al. (2016). Recommended amount of sleep for pediatric populations: A consensus statement of the American Academy of Sleep Medicine. <em>Journal of Clinical Sleep Medicine</em>, 12(6), 785–786. <a href="https://pubmed.ncbi.nlm.nih.gov/27250809/">PubMed</a>`;
const DIEKELMANN = `Diekelmann, S., &amp; Born, J. (2010). The memory function of sleep. <em>Nature Reviews Neuroscience</em>, 11(2), 114–126.`;
const LAW_20_06 = `القانون رقم 20-06 المؤرّخ في 28 أفريل 2020، المعدّل والمتمّم للأمر 66-156 المتضمّن قانون العقوبات، الجريدة الرسمية عدد 25 الصادرة في 29 أفريل 2020: الفصل التاسع «المساس بنزاهة الامتحانات والمسابقات»، المواد 253 مكرّر 6 إلى 253 مكرّر 12`;
const MESRS = `وزارة التعليم العالي والبحث العلمي (mesrs.dz): المنشور الوزاري السنوي المتعلّق بالتسجيل الأوّلي والتوجيه لحاملي شهادة البكالوريا، دورتا 2025 و2026`;
const PAPERS = (y: string) => `مواضيع امتحان البكالوريا الرسمية لدورة ${y} (نصوص المواضيع)، وهي متاحة بحلولها في <a href="/annales">أرشيف المواضيع على BacZone</a>`;
const OWN = (what: string) => `${what} من إعداد BacZone، وقد أُعيد حساب نتائجها للتحقّق منها.`;

type Item = string | { ltr: string };

const SRC: Record<string, Item[]> = {
  "حساب-معدل-البكالوريا-بنفسك": [
    `${MEN}، وفيها جداول معاملات الموادّ لكلّ شعبة وقاعدة المادّة الاختيارية (الأمازيغية) التي لا تدخل في مجموع المعاملات.`,
    MESRS + `، للمعدّلات الدنيا والمعدّل الموزون المعتمد في التوجيه.`,
    OWN("أمثلة حساب المعدّل في المقال"),
  ],
  "بناء-برنامج-مراجعة-البكالوريا": [
    `${MEN}: معاملات الموادّ التي يقوم عليها توزيع الوقت في المقال.`,
    { ltr: `Buehler, R., Griffin, D., &amp; Ross, M. (1994). Exploring the "planning fallacy": Why people underestimate their task completion times. <em>Journal of Personality and Social Psychology</em>, 67(3), 366–381.` },
    { ltr: CEPEDA },
  ],
  "ادوات-باك-زون-كيف-تستعملها": [
    `${MEN}: المعاملات التي تعتمدها حاسبة المعدّل وأداة البرنامج.`,
    MESRS + `، للمعدّل الموزون الذي تحسبه أداة التوجيه.`,
    `فرانشيسكو سيريلو، كتاب <em>The Pomodoro Technique</em>، وهو أصل طريقة الجلسات المركّزة (25 دقيقة عمل و5 دقائق راحة) التي يعتمدها مؤقّت التركيز.`,
    { ltr: CEPEDA },
  ],
  "استعمال-الحوليات-والمواضيع-السابقة": [
    PAPERS("2008 إلى 2026"),
    `${MEN}: القرار المعمول به في المعاملات والمواقيت، وأيّ تعديل يصدر عليه.`,
    { ltr: ROEDIGER },
    { ltr: ROHRER },
  ],
  "النوم-والتغذية-اثناء-المراجعة": [
    { ltr: PARUTHI },
    { ltr: DIEKELMANN },
    { ltr: `Drake, C., Roehrs, T., Shambroom, J., &amp; Roth, T. (2013). Caffeine effects on sleep taken 0, 3, or 6 hours before going to bed. <em>Journal of Clinical Sleep Medicine</em>, 9(11), 1195–1200.` },
    { ltr: `Adolphus, K., Lawton, C. L., &amp; Dye, L. (2013). The effects of breakfast on behavior and academic performance in children and adolescents. <em>Frontiers in Human Neuroscience</em>, 7, 425.` },
  ],
  "مراجعة-الرياضيات": [
    `منهاج الرياضيات والتدرّجات السنوية للسنة الثالثة ثانوي، وزارة التربية الوطنية.`,
    PAPERS("2025") + `، ومنها توزيع النقاط على التمارين الأربعة في شعبة العلوم التجريبية.`,
    { ltr: ROHRER },
    OWN("دراسة الدالّة والمتتالية المساعدة في المقال"),
  ],
  "مراجعة-الفيزياء": [
    `منهاج العلوم الفيزيائية للسنة الثالثة ثانوي، وزارة التربية الوطنية (الميكانيك، الظواهر الكهربائية، التحوّلات النووية، المتابعة الزمنية والتوازن الكيميائي).`,
    ONPS(`الكتاب المدرسي في العلوم الفيزيائية، السنة الثالثة ثانوي`),
    PAPERS("2025") + `، الموضوع الأوّل لشعبة العلوم التجريبية.`,
    OWN("التطبيقات العددية (ثابت الزمن، نصف العمر)"),
  ],
  "مراجعة-اللغة-العربية": [
    `منهاج اللغة العربية وآدابها للسنة الثالثة ثانوي، وزارة التربية الوطنية.`,
    ONPS(`الكتاب المدرسي في اللغة العربية وآدابها، السنة الثالثة ثانوي`),
    PAPERS("2025") + `، ومنها توزيع النقاط بين البناء الفكري والبناء اللغوي والتقويم النقدي حسب الشعبة.`,
  ],
  "مراجعة-اللغات-الاجنبية": [
    ONPS(`الكتاب المدرسي للّغة الإنجليزية للسنة الثالثة ثانوي <em>New Prospects</em>`),
    ONPS(`الكتاب المدرسي للّغة الفرنسية، السنة الثالثة ثانوي`),
    PAPERS("2025") + ` في الإنجليزية والفرنسية (توزيع النقاط بين الفهم والتعبير الكتابي).`,
  ],
  "يوم-امتحان-البكالوريا": [
    ONEC + ` (سحب الاستدعاء).`,
    `${MEN}: رزنامة دورة 2026 (7 إلى 11 جوان) ومواقيت فتح مراكز الإجراء والممنوعات داخل القاعة.`,
    LAW_20_06 + `.`,
  ],
  "الدالة-الأسية-بكالوريا": [
    `التدرّجات السنوية لمادّة الرياضيات، السنة الثالثة من التعليم الثانوي، وزارة التربية الوطنية.`,
    ONPS(`الكتاب المدرسي في الرياضيات، السنة الثالثة ثانوي`),
    OWN("كلّ الأمثلة والتمارين في المقال"),
  ],
  "مراجعة-العلوم-الطبيعية": [
    `منهاج علوم الطبيعة والحياة للسنة الثالثة ثانوي، وزارة التربية الوطنية.`,
    PAPERS("2024") + `، ومنها توزيع النقاط على التمارين الثلاثة.`,
    `${MEN}: معاملات شعبة العلوم التجريبية.`,
    { ltr: KARPICKE },
  ],
  "اختيار-التخصص-الجامعي-بطاقة-الرغبات": [
    MESRS + `: عدد الرغبات (من 6 إلى 10، منها رغبتان على الأقلّ في ليسانس بتسجيل محلّي أو جهوي) ورزنامة التسجيل.`,
    `المنصّة الرقمية للتسجيلات الجامعية لدورة 2026، كما يعلنها المنشور الوزاري.`,
    `دليل التخصّصات في <a href="/specialties">BacZone</a>، للموادّ المدروسة في كلّ ليسانس وشروط الالتحاق.`,
  ],
  "التعبير-الكتابي-انجليزية-بكالوريا": [
    ONPS(`الكتاب المدرسي للّغة الإنجليزية للسنة الثالثة ثانوي <em>New Prospects</em>`),
    PAPERS("2025") + ` في الإنجليزية: عدد الكلمات المطلوب (80 إلى 120) ونقاط التعبير الكتابي.`,
    OWN("الفقرة النموذجية وعدد كلماتها"),
  ],
  "مراجعة-العلوم-الاسلامية": [
    `منهاج العلوم الإسلامية للسنة الثالثة ثانوي، وزارة التربية الوطنية.`,
    ONPS(`الكتاب المدرسي في العلوم الإسلامية، السنة الثالثة ثانوي`),
    PAPERS("2023 و2025") + `، ومنها بنية الموضوع والأسئلة المتكرّرة.`,
  ],
  "طرق-المراجعة-الفعالة": [
    { ltr: DUNLOSKY },
    { ltr: ROEDIGER },
    { ltr: CEPEDA },
  ],
  "التعامل-مع-قلق-الامتحان": [
    { ltr: `Eysenck, M. W., Derakshan, N., Santos, R., &amp; Calvo, M. G. (2007). Anxiety and cognitive performance: Attentional control theory. <em>Emotion</em>, 7(2), 336–353.` },
    { ltr: `Ramirez, G., &amp; Beilock, S. L. (2011). Writing about testing worries boosts exam performance in the classroom. <em>Science</em>, 331(6014), 211–213.` },
    { ltr: `Jamieson, J. P., Mendes, W. B., Blackstock, E., &amp; Schmader, T. (2010). Turning the knots in your stomach into bows: Reappraising arousal improves performance on the GRE. <em>Journal of Experimental Social Psychology</em>, 46(1), 208–212.` },
    { ltr: `Zaccaro, A., et al. (2018). How breath-control can change your life: A systematic review on psycho-physiological correlates of slow breathing. <em>Frontiers in Human Neuroscience</em>, 12, 353.` },
    `منظّمة الصحّة العالمية، صحيفة وقائع «الصحّة النفسية للمراهقين»، لعلامات القلق التي تستدعي استشارة مختصّ.`,
  ],
  "مراجعة-التاريخ-والجغرافيا": [
    `منهاج التاريخ والجغرافيا للسنة الثالثة ثانوي، وزارة التربية الوطنية.`,
    ONPS(`الكتابان المدرسيان في التاريخ وفي الجغرافيا، السنة الثالثة ثانوي`) + `، ومنهما التواريخ والتعاريف الواردة في المقال.`,
    PAPERS("2025") + `، ومنها نصّ المقال المطلوب في شعبة الآداب والفلسفة.`,
  ],
  "كيف-تبدأ-مراجعة-البكالوريا": [
    `${MEN}: المعاملات المستعملة في جدول الأولويات.`,
    { ltr: DUNLOSKY },
    { ltr: CEPEDA },
    OWN("حساب المكسب في المعدّل"),
  ],
  "أخطاء-مراجعة-البكالوريا": [
    { ltr: DUNLOSKY },
    { ltr: ROEDIGER },
    { ltr: DIEKELMANN },
    `${MEN}: معاملات شعبة الرياضيات المذكورة في المقال.`,
  ],
  "استغلال-الفروض-والاختبارات": [
    { ltr: `Hattie, J., &amp; Timperley, H. (2007). The power of feedback. <em>Review of Educational Research</em>, 77(1), 81–112.` },
    { ltr: ROEDIGER },
    `${MEN}: مدد اختبارات البكالوريا لكلّ مادّة، للتدرّب عليها في الفروض.`,
  ],
  "المراجعة-في-الشهر-الأخير": [
    `${MEN}: رزنامة دورة 2026 ومدد الاختبارات حسب المادّة والشعبة.`,
    { ltr: DUNLOSKY },
    { ltr: PARUTHI },
  ],
  "مراجعة-مادة-صعبة": [
    `منهاج العلوم الفيزيائية للسنة الثالثة ثانوي (وحدة التحوّلات النووية)، وزارة التربية الوطنية.`,
    { ltr: CEPEDA },
    { ltr: DUNLOSKY },
    OWN("حساب أثر رفع العلامة على المعدّل"),
  ],
  "المقالة-الفلسفية": [
    `منهاج الفلسفة للسنة الثالثة ثانوي حسب الشعبة، وزارة التربية الوطنية.`,
    ONPS(`الكتاب المدرسي في الفلسفة، السنة الثالثة ثانوي`) + `، للطرق الجدلية والاستقصائية والمقارنة.`,
    `مواضيع امتحان البكالوريا الرسمية في الفلسفة (ثلاثة مواضيع: مقالتان ونصّ)، متاحة في <a href="/annales">أرشيف المواضيع على BacZone</a>.`,
  ],
  "الدالة-اللوغاريتمية-بكالوريا": [
    `التدرّجات السنوية لمادّة الرياضيات، السنة الثالثة من التعليم الثانوي، وزارة التربية الوطنية.`,
    ONPS(`الكتاب المدرسي في الرياضيات، السنة الثالثة ثانوي`),
    OWN("كلّ الأمثلة والتمرين المقترح"),
  ],
};

function li(item: Item): string {
  return typeof item === "string" ? `<li>${item}</li>` : `<li dir="ltr">${item.ltr}</li>`;
}

/** قسم المصادر جاهزاً للإلحاق بآخر المقال، أو null إن لم يكن للمقال قائمة */
export function sourcesHtml(slug: string): string | null {
  const items = SRC[slug];
  if (!items) return null;
  return `\n<h2>المصادر</h2>\n<ul class="bz-sources">\n${items.map(li).join("\n")}\n</ul>\n`;
}

/** يحذف سطر «المصدر/المرجع» القديم في آخر المقال، لأنّ القسم الجديد يشمله */
export function stripOldSources(html: string): string {
  return html
    .replace(/<h2>المصدر<\/h2>\s*<p[^>]*>[\s\S]*?<\/p>\s*$/, "")
    .replace(/(?:<br\s*\/?>\s*)*<p><small>المرجع:[\s\S]*?<\/small><\/p>\s*$/, "");
}

export const SOURCE_SLUGS = Object.keys(SRC);
