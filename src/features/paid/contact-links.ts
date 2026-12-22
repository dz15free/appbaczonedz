/* روابط تواصل الأستاذ — تحويل ما يكتبه إلى رابط يعمل، وإلى نصّ يُقرأ.

   الأستاذ يكتب كما اعتاد: «0555 12 34 56» في واتساب، «@prof.math» في
   إنستغرام، أو رابطاً كاملاً. كنّا نضع https:// أمام كلّ شيء، فيصير رقم
   واتساب «https://0555…» وهو رابط لا يفتح. */

export type ContactKey = "phone" | "facebook" | "instagram" | "telegram" | "whatsapp" | "youtube" | "website";

const HANDLE_BASE: Partial<Record<ContactKey, string>> = {
  facebook: "https://www.facebook.com/",
  instagram: "https://www.instagram.com/",
  telegram: "https://t.me/",
  youtube: "https://www.youtube.com/@",
};

const stripProtocol = (v: string) => v.replace(/^https?:\/\//i, "");

/** رقم جزائري محلّي أو دوليّ ← الصيغة الدولية بلا «+» (wa.me لا يقبل غيرها) */
export function intlDigits(v: string): string {
  let d = v.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `213${d.slice(1)}`;
  return d;
}

/** الرابط الذي يُفتح فعلاً — والهاتف يفتح المتّصل */
export function contactHref(k: ContactKey, value: string): string {
  const v = value.trim();
  if (!v) return "";
  if (k === "phone") return `tel:${v.replace(/[^\d+]/g, "")}`;
  const bare = stripProtocol(v);
  if (k === "whatsapp" && /^[+\d\s().-]+$/.test(bare)) return `https://wa.me/${intlDigits(bare)}`;
  const base = HANDLE_BASE[k];
  // «@prof.math» أو «prof_math»: اسم حساب لا رابط
  if (base && !bare.includes("/")) {
    const isHandle = bare.startsWith("@") || !/\.(com|me|be|net|org|dz)$/i.test(bare);
    if (isHandle) return base + encodeURIComponent(bare.replace(/^@/, ""));
  }
  return `https://${bare}`.slice(0, 300);
}

/** ما يقرؤه التلميذ تحت اسم الشبكة: الرقم أو اسم الحساب، لا الرابط الخام */
export function contactText(k: ContactKey, value: string): string {
  if (k === "phone") return prettyPhone(value);
  const href = contactHref(k, value);
  let u: URL;
  try { u = new URL(href); } catch { return ""; }
  if (k === "whatsapp" && u.hostname.endsWith("wa.me")) return prettyPhone(`+${u.pathname.replace(/\D/g, "")}`);
  if (k === "website") return u.hostname.replace(/^www\./, "");
  let seg = u.pathname.split("/").filter(Boolean)[0] ?? "";
  try { seg = decodeURIComponent(seg); } catch { /* نتركه كما هو */ }
  // روابط المشاركة والدعوات أرقام ورموز لا تعني القارئ
  if (!seg || /^(profile\.php|share|groups|channel|c|p|joinchat|\+.*)$/i.test(seg)) return "";
  return `@${seg.replace(/^@/, "")}`;
}

function prettyPhone(v: string): string {
  let d = v.replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (/^\+213\d{9}$/.test(d)) d = `0${d.slice(4)}`;
  if (/^0\d{9}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
  if (/^0\d{8}$/.test(d)) return `${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7)}`;
  return v.trim();
}
