/* ════════════════════════════════════════════════════════════
   محتوى صفحة الهبوط — كلّ أقسام المنصّة وما يجده التلميذ والأستاذ.
   كلّ وصف هنا يطابق ميزة موجودة فعلاً، وكلّ رابط يقود إلى صفحة عامّة
   تشرحها (لا إلى صفحة تطلب الدخول).
   ════════════════════════════════════════════════════════════ */

export type ModuleIcon =
  | "rooms" | "voice" | "courses" | "library" | "community" | "ai"
  | "tools" | "specialties" | "achievements" | "files" | "groups" | "exam";

export interface PlatformModule {
  icon: ModuleIcon;
  title: string;
  desc: string;
  href: string;
  tone: "indigo" | "violet" | "emerald" | "amber" | "rose" | "sky" | "teal" | "orange";
  tag?: string;
}

export const MODULES: PlatformModule[] = [
  { icon: "rooms", title: "غرف الدراسة المباشرة", desc: "سبورة مشتركة، فيديو متزامن، دردشة وملفّات: حصّة كاملة داخل المتصفّح.", href: "/features/study-rooms", tone: "indigo", tag: "مباشر" },
  { icon: "voice", title: "الصوت الجماعي", desc: "الأستاذ يعطي الكلمة ويسحبها، ورفع اليد بالدور. خفيف على بيانات الهاتف.", href: "/features/group-voice", tone: "violet" },
  { icon: "courses", title: "الدورات", desc: "دورات من أساتذة: دروس مرتّبة، فيديو وملفّات، وتقدّمك محفوظ درساً درساً.", href: "/register", tone: "emerald" },
  { icon: "library", title: "مكتبة البكالوريا", desc: "ملخّصات ومواضيع سابقة مرتّبة حسب المادّة والشعبة، تُقرأ داخل المنصّة.", href: "/features/file-sharing", tone: "amber" },
  { icon: "community", title: "المجتمع", desc: "اسأل بصورة التمرين، أجب زملاءك، واحفظ كلّ منشور مفيد بطاقة مراجعة.", href: "/features/community", tone: "rose" },
  { icon: "groups", title: "مجموعات المواد", desc: "مجموعة لكلّ مادّة أو شعبة بأعضائها وملفّاتها وتحدّياتها.", href: "/features/community", tone: "sky" },
  { icon: "ai", title: "الخبّاشة — المساعدة الذكيّة", desc: "تشرح خطوة بخطوة، وتضع خطّة مراجعة حسب شعبتك ووقتك.", href: "/features/ai-assistant", tone: "violet", tag: "ذكاء اصطناعي" },
  { icon: "exam", title: "محاكاة البكالوريا", desc: "مواضيع حقيقية بالتوقيت الرسمي، وحدك أو مع زملائك داخل غرفة.", href: "/tools/exam-simulator", tone: "orange" },
  { icon: "tools", title: "أدوات المراجعة", desc: "حاسبة المعدّل والموزون، برنامج المراجعة، مؤقّت التركيز، البطاقات والمهامّ.", href: "/tools", tone: "teal" },
  { icon: "specialties", title: "دليل التخصّصات", desc: "ماذا تدرس، كيف تُقبل، وآخر معدّلات التوجيه بمصادرها الرسمية.", href: "/specialties", tone: "indigo" },
  { icon: "achievements", title: "الإنجازات والترتيب", desc: "نقاط ومستويات وأوسمة وسلسلة أيّام تحفّزك على الاستمرار.", href: "/features/achievements", tone: "amber" },
  { icon: "files", title: "عرض الملفّات", desc: "PDF وWord وPowerPoint تُعرض فوراً بلا تحميل، والأستاذ يكتب فوقها.", href: "/features/file-sharing", tone: "emerald" },
];

export const STUDENT_POINTS = [
  "احضر حصصاً مباشرة على سبورة تفاعلية، واسأل بالصوت أو الكتابة.",
  "حلّ تحدّيات الأستاذ في مساحتك الخاصّة، دون أن يرى غيرك حلّك.",
  "تابع دوراتك، وراجع بالبطاقات ومؤقّت التركيز وبرنامج المراجعة.",
  "احسب معدّلك وموزونك، واختر تخصّصك بأرقام التوجيه الحقيقية.",
];

export const TEACHER_POINTS = [
  "أنشئ غرفة في ثوانٍ، واشرح على السبورة بالصوت والملفّات.",
  "اطرح تحدّياً وشاهد حلول تلاميذك كلّهم في لوحة واحدة.",
  "انشر دوراتك وملخّصاتك، مجّانية أو مدفوعة، ليقيّمها تلاميذك.",
  "نظّم تلاميذك في مجموعات، وأرسل ملخّص الحصّة بعد نهايتها.",
];

export const STEPS = [
  { title: "أنشئ حسابك المجّاني", body: "ببريدك الإلكتروني في أقلّ من دقيقة. والأستاذ يُفعَّل حسابه بالتواصل مع الإدارة." },
  { title: "اختر شعبتك أو مادّتك", body: "فتظهر لك الغرف والدورات والمجموعات التي تخصّك أوّلاً." },
  { title: "ادرس، شارك، وتقدّم", body: "ادخل غرفة، تابع دورة، أو اسأل المجتمع، وتابع تقدّمك يوماً بيوم." },
];

export const TRUST = [
  "مصمّمة للهاتف أوّلاً",
  "تعمل على الشبكات الضعيفة",
  "بالعربية بالكامل",
  "الحساب مجّاني",
];
