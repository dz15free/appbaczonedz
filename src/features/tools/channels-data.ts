/* ════════════════════════════════════════════════════════════
   قنوات يوتيوب للمراجعة

   كلّ قناة لها معرّفها الثابت في يوتيوب (UC…) فيفتح الرابط القناة
   نفسها مباشرة. المعرّف لا يتغيّر حتى لو غيّر الأستاذ اسم القناة
   أو عنوانها (@…)، فهو أثبت من رابط البحث ومن رابط الـ@.

   الأسماء التي لم نجد لها قناة مؤكَّدة بقيت بلا معرّف، فتفتح بحثاً
   بالاسم في يوتيوب كما كانت.

   `inactive`: قناة لم تنشر منذ أكثر من سنة؛ دروسها باقية لكن لا
   جديد فيها، ونقول ذلك للزائر.

   `streams`: الشعب التي تهمّها المادّة (بلا قيمة = كلّ الشعب).
   أسماء الشعب كما في الحوليات وتطبيق الهاتف.

   آخر تحقّق من القنوات (الأسماء، المعرّفات، آخر نشر): 2026-12-10.
   ⚠️ تطبيق الهاتف ينسخ هذه القائمة: بعد أيّ تعديل هنا شغّل
   `node scripts/export-channels.mjs` وانسخ الملف إلى التطبيق.
════════════════════════════════════════════════════════════ */

export const STREAMS = ["علوم تجريبية", "رياضيات", "تقني رياضي", "آداب وفلسفة", "تسيير واقتصاد", "لغات أجنبية"] as const;
export type StreamName = (typeof STREAMS)[number];

export interface Channel {
  name: string;
  /** معرّف القناة في يوتيوب (UC…). بلا معرّف ← رابط بحث بالاسم */
  id?: string;
  /** لم تنشر منذ أكثر من سنة */
  inactive?: boolean;
}

export interface ChannelCategory {
  category: string;
  /** الشعب المعنيّة؛ بلا قيمة = كلّ الشعب */
  streams?: StreamName[];
  channels: Channel[];
}

const SCI: StreamName[] = ["علوم تجريبية", "رياضيات", "تقني رياضي"];
const TECH: StreamName[] = ["تقني رياضي"];

export const CHANNELS: ChannelCategory[] = [
  {
    category: "الرياضيات",
    channels: [
      { name: "الأستاذ نور الدين", id: "UCqNApt8CUzeR92CKm4nYuMg" },
      { name: "الأستاذ سليم مختارة", id: "UC5jiALF9e3M-n_CJRNp4_8w" },
      { name: "الأستاذ جوفر", id: "UCeTOE3u-rzXJfKtIfRjVg3A" },
      { name: "الأستاذ عبد الباسط", id: "UCnMzRcYSang1SXOZLH77ljw" },
      { name: "Infinity Math (أنفينيتي)", id: "UCNcPPBXQf8xd0G2frq7hApA" },
      { name: "الأستاذ بكيري أنس", id: "UCDvJU5R1mK8EH0SwhDm8qpA" },
      { name: "Prof Boucif", id: "UCvkm4MWRkAWbp34RU2kO_SA" },
      { name: "Maths.07 — وليد بومرزوق", id: "UCx1JNit03ZqfUk2sZxZ4MFw" },
      { name: "الدكتور السكي داود", id: "UCv7J-ujGJpwLSPItH2hhW_Q" },
      { name: "Sabrinelle Maths", id: "UCqI936qxQotinr5D9bGhrhA" },
      { name: "الأستاذ كساسي" },
      { name: "الأستاذ مهاية رياضيات" },
    ],
  },
  {
    category: "الفيزياء",
    streams: SCI,
    channels: [
      { name: "الأستاذ عبد اللطيف", id: "UChwRLvVhjOMQKo8d7_iJ6tQ" },
      { name: "الأستاذ أحمد ترير", id: "UCheooCn0Aayp_XiXZ2ImYvA" },
      { name: "الأستاذ أحمد شعلال", id: "UCY-8yXDXiN9MJx6v2Z53HFw" },
      { name: "محمد الأمين زدون", id: "UCwD8J-1LnqE7eWUP_WYjPXg" },
      { name: "الأستاذ عبد الله", id: "UCs-Tn4cl0Mo0b6jx8tYDuxQ" },
      { name: "الأستاذة سلمى زنيبع", id: "UC0DzDdSj7j-QIUMdppH48jw" },
      { name: "الأستاذ طيايبة عبد الرزاق", id: "UC9HbDgq2CGZwnsXozedzbwg" },
    ],
  },
  {
    category: "العلوم الطبيعية",
    streams: ["علوم تجريبية", "رياضيات"],
    channels: [
      { name: "الأستاذة كتفي شريف زينة", id: "UCuJqXbrblfKeO9fa82a7KHQ" },
      { name: "الأستاذ شاوش", id: "UC0BE1aNXDWxcJqIVCBqN3rg" },
      { name: "الأستاذ شابو", id: "UC-e2B9TsnyXv-una8igCrYw" },
      { name: "الأستاذ مصطفى بدد", id: "UC8eT3eeWYgPkOgoEFDsYGLQ" },
      { name: "الأستاذ بن عثمان", id: "UCZSvIj-5Gsx6S0b7iOKb56A" },
      { name: "الأستاذ طلحي رحمان", id: "UCssTaejaQZvINAlhnn5rQEw" },
      { name: "أيوب للعلوم", id: "UCSvlOpnBLysOZngdzu8lz_Q" },
      { name: "الأستاذة خيرة فليتي", id: "UCtIlS5kQYjsl2Qz6aCehLnw" },
      { name: "Noureddine Science", id: "UCZ95AZy5FetaK1Y2JFcbm0Q" },
    ],
  },
  {
    category: "الأدب العربي",
    channels: [
      { name: "الأستاذ بوبكر مبروك", id: "UC86eaktFPyvirg2FmB2suEw" },
      { name: "الأستاذ شريفي", id: "UCEpuRLQpVVre6nwaV6cRjrw" },
      { name: "الأستاذ حيقون أسامة", id: "UCTiFoJXhyBE1QYL4ClQVprQ" },
      { name: "اقتدار", id: "UCJtWhQErtpHFbMkBgBVoNcA" },
      { name: "الأستاذ خالد حماش" },
      { name: "الأستاذ بلخير أسامة" },
    ],
  },
  {
    category: "العلوم الإسلامية",
    channels: [
      { name: "الأستاذة بوسعادي", id: "UC1aEULeoYOKR4r3_4yangQw" },
      { name: "الأستاذ شمس الدين (Dr_chms)", id: "UCPqxTYt_OoCEfKVmdei7oEQ" },
      { name: "الدكتور سعدون شعيب", id: "UCY0yKvNUPgLYdDSgpcflfLw" },
      { name: "الأستاذ عبد الحق موسلي", id: "UCo7e0-HkIPTaIbEDwPg7Eng" },
    ],
  },
  {
    category: "الفلسفة",
    channels: [
      { name: "الأستاذ خليل سعيداني", id: "UCwy5nzYHV06XfP9iixv_BZA" },
      { name: "الأستاذة ضيف", id: "UC_G_bFYh5u-SPDhJsBZ8RLg" },
      { name: "الفلسفة مع هواري", id: "UC3jphI166GZc_fMhg6CKiyw" },
      { name: "الأستاذ حمداش عبد الحق", id: "UCfnzdLo8o43hKRaSEeNXBEQ" },
      { name: "الأستاذ عادل مقرود", id: "UCEpjYCJ4YJNRCbbe2y5E_tQ" },
      { name: "الأستاذ عفيف حاجي", id: "UCTz8sGh8weGhZlK1kCRouCw" },
      { name: "الأستاذ فارس", id: "UCBOS3qcIWGBkQXzPqu-K5qQ" },
    ],
  },
  {
    category: "التاريخ والجغرافيا",
    channels: [
      { name: "الأستاذ بورنان", id: "UCeyN7ipOQs6Ld4jEIMFAaKw" },
      { name: "الأستاذ قنشوبة", id: "UC_4JcFVfzl5f5runRldZgtw" },
      { name: "الأستاذ أمين قزام", id: "UCTI_WGfl0B50DWH8sNAS2XA" },
      { name: "محمد العروق", id: "UCUMPr0RA7Dtxd9-NSUC7hBw" },
      { name: "El Amine School" },
      { name: "منير العمري" },
    ],
  },
  {
    category: "اللغة الإنجليزية",
    channels: [
      { name: "Nasri English", id: "UCFQml7iXQiim65pRfOG3SKg" },
      { name: "Amine English (الأستاذ أمين)", id: "UCZWnXQCYJIk9RyAm78r2L_w" },
      { name: "Mr. Mansouri", id: "UC1OxQheqDv1l0l7sj3HHqQQ" },
      { name: "الأستاذ عبد المؤمن", id: "UC_RbyT_L2E3HZJQiwMZ7Igw" },
      { name: "الأستاذ جيار", id: "UCCAOxcqQwG1PzL3dYSkj8zg" },
    ],
  },
  {
    category: "اللغة الفرنسية",
    channels: [
      { name: "Sally Français", id: "UCE-8XGVGfNhks935Pg08t9A" },
      { name: "الأستاذ أمين حمداني", id: "UCh848E7SkzfGZkcGkNxSZ1Q" },
      { name: "الأستاذ منير شبوة", id: "UCQjZXlgTrCtmZCHYm8ObMJg" },
      { name: "الأستاذة بوغدادة", id: "UCWm3ePAoZyDpheKI469yfiw" },
      { name: "الفرنسية لمن يرغب", id: "UCZZPnE7vfpOGFUFlDOjVxPw", inactive: true },
      { name: "الأستاذ أسامة فرنسية" },
    ],
  },
  {
    category: "المحاسبة والاقتصاد والقانون",
    streams: ["تسيير واقتصاد"],
    channels: [
      { name: "الأستاذ عبد الفتاح", id: "UCKXDmU2pApvNhIqMl36PE-Q" },
      { name: "الأستاذ عباشي", id: "UCM7tp8baoYOzfsfWcB1yAmQ" },
      { name: "Economics DZ", id: "UC23KYM-bk7wbpY2mI_-Cobw" },
      { name: "الدكتور خريفي حسام", id: "UCGznyyI_6YM-pHOtJ_gwyQQ" },
      { name: "الأستاذة إسمهان بلقاسم بوزيدة", id: "UCqwkOHU0xf1zYA_X_noPlOA" },
      { name: "التسيير المحاسبي والمالي — الطور الثانوي", id: "UCy0A5X0pbKB7NJDTY3XxfrQ" },
    ],
  },
  {
    category: "اللغة الألمانية",
    streams: ["لغات أجنبية"],
    channels: [
      { name: "الأستاذ براهمي", id: "UCy7m7S-jwohn_xoQiLLBA6g" },
      { name: "Deutsch mit Haddadi", id: "UC_tOXCNPkeoVJ6x7NMD-fOg" },
      { name: "Chaouki Deutsch", id: "UCZJy9rGu3w43bzfflELdrnQ" },
    ],
  },
  {
    category: "اللغة الإسبانية",
    streams: ["لغات أجنبية"],
    channels: [
      { name: "Hammoudi Español", id: "UCONbW93JoGYX5xmC2bx5vQA" },
      { name: "Señor Hocine", id: "UCTQJNtJgifM9VcKroEZs0rQ" },
      { name: "Señor RiHi", id: "UCWqW11DHQQwng-502IyPkww" },
      { name: "Señor Madouni Hakim", id: "UCeLG4B96D1XM-vR2OjMcW9g" },
    ],
  },
  {
    category: "اللغة الإيطالية",
    streams: ["لغات أجنبية"],
    channels: [
      { name: "الأستاذة دحدوح فيروز", id: "UCnJ405ljErsFafF4_1dw_WQ" },
      { name: "BAC DZ Italiano", id: "UCEPjG7GgOF8QkjUxnpJu86A", inactive: true },
    ],
  },
  {
    category: "اللغة الأمازيغية",
    channels: [
      { name: "Lmed Tamazight", id: "UCqcpfTeHhqvBYxLXUS_m-CA" },
      { name: "Oussama Tamazight", id: "UCa2v5MJ5MlMoaVqVupdgSFQ" },
      { name: "Kenza Tamazight", id: "UCGIoPXe1hSqGx6QvFJWa8Yw" },
    ],
  },
  {
    category: "الهندسة المدنية",
    streams: TECH,
    channels: [
      { name: "الأستاذ فيلالي", id: "UCqoGCNw6BVVWAaxyZXHfTKw" },
      { name: "Prof Souh", id: "UCAru9JchmIl_f0VVYcjV8OQ" },
      { name: "الأستاذ كمال مخلوفي", id: "UCycM05ZqS4HNGZGfmVtlV2w" },
      { name: "الأستاذ عبد الرحمان", id: "UCx9xTwCT6Z_TIXiwagC2HVQ" },
    ],
  },
  {
    category: "الهندسة الكهربائية",
    streams: TECH,
    channels: [
      { name: "العلامة الكاملة — الأستاذ كناز زكرياء", id: "UCzvLOzMUchKw1bWrzKM6Hvw" },
      { name: "TME — Bac", id: "UCJ3JtdhZIttdIBDDAtQsbWA" },
      { name: "الأستاذ بن عربية امحمد", id: "UCk1rs5vfnZMhHvxM9i7l40w" },
      { name: "الميسر في الكهرباء", id: "UC6E57UPsdHDSn-B5VsBOHBw" },
      { name: "الأستاذ جادل عبد المجيد", id: "UCbRk92JboFXhfus6iUEC2Cw" },
      { name: "الأستاذة لعروسي", id: "UCqIV3uYNhcU9U0_uipeARPw", inactive: true },
    ],
  },
  {
    category: "هندسة الطرائق",
    streams: TECH,
    channels: [
      { name: "الأستاذ رهواني سفيان", id: "UCEodnxv5tYQrmJAeDgX6XzA" },
      { name: "الأستاذ هاشمي محمد", id: "UCxaRofK-ID7QYTVjw4FV4eg" },
      { name: "الأستاذ بروال هاني", id: "UChkrynUt_xeiv-r6u2H1O4Q" },
      { name: "الأستاذ بن قداش", id: "UC969EovotkebUSDu1ifNsXA" },
    ],
  },
  {
    category: "الهندسة الميكانيكية",
    streams: TECH,
    channels: [
      { name: "Mufid Génie Mécanique", id: "UCIF-IHeJ3L5ic5EIW4YcPSg" },
      { name: "هندسة ميكانيكية — تقني رياضي", id: "UC2YG4-LdC9zdgqT5VifqHFQ" },
      { name: "رابحي أكرم وليد", id: "UCBwRMAzYVjgseO_ekLvT2ZA", inactive: true },
      { name: "رحاب قلعي" },
    ],
  },
  {
    category: "قنوات شاملة لجميع المواد",
    channels: [
      { name: "Cours DZ", id: "UCa4PrpaVLUAlb0XTIaj0TFA" },
      { name: "مدرسة مرسي", id: "UCBQuprdD9BzE9OsI_Yjid1g" },
      { name: "Bac Feljib", id: "UCvca_dCx_2CqldSPwhFxgKw" },
    ],
  },
  {
    category: "التنظيم والمنهجية",
    channels: [
      { name: "Red Zoon", id: "UCKi13-DdU_8YzUYuiB0BhCg" },
      { name: "Bacevolution", id: "UCev2pnw8hq-4V7zkD924orA" },
      { name: "BAC with 18 — Lyes", id: "UClVdZph6R7ZRoTq8FZHsx3A" },
      { name: "Prof 3lilo", id: "UCkUsyfj3_fodlx-2oKcY9jQ" },
    ],
  },
];

/** رابط بحث يوتيوب بالاسم */
export function searchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(name)}`;
}

/** رابط القناة المباشر إن عُرف معرّفها، وإلّا بحث بالاسم */
export function channelUrl(c: Channel): string {
  return c.id ? `https://www.youtube.com/channel/${c.id}` : searchUrl(c.name);
}

export const TOTAL_CHANNELS = CHANNELS.reduce((n, c) => n + c.channels.length, 0);
export const LINKED_CHANNELS = CHANNELS.reduce((n, c) => n + c.channels.filter((ch) => ch.id).length, 0);
