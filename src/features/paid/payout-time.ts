/* ════════════════════════════════════════════════════════════
   متى يصل الربح إلى الأستاذ؟

   • البطاقة الذهبية وCIB: يمرّ المال على Chargily قبل حساب المنصّة،
     فيُحوّل إلى الأستاذ بين 15 و30 يوماً من الدفع.
   • CCP وBaridiMob: يدخل حساب المنصّة مباشرة، فيُحوّل بعد يوم أو يومين
     من تأكيد الوصل.
   • الكود: لا موعد له، فلا نعرف كيف دُفع ثمنه.

   القيم هنا وحدها: اللوحة والدليل ولوحة الإدارة تقرأ منها.
════════════════════════════════════════════════════════════ */

export type PaidVia = "card" | "transfer" | "code";

const DAY = 86_400_000;
const WINDOW: Record<"card" | "transfer", [min: number, max: number]> = { card: [15, 30], transfer: [1, 2] };

export const VIA_LABEL: Record<PaidVia, string> = {
  card: "بطاقة ذهبية / CIB",
  transfer: "CCP / بريدي موب",
  code: "كود دخول",
};

export const VIA_WAIT: Record<"card" | "transfer", string> = { card: "من 15 إلى 30 يوماً", transfer: "بعد يوم أو يومين" };

const day = (t: number, year = false) =>
  new Date(t).toLocaleDateString("ar-DZ", { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) });

/** موعد التحويل المنتظر لعملية لم تُحوّل بعد. `null`: لا موعد معروف */
export function payoutWindow(via: PaidVia, at: number, now = Date.now()): { text: string; late: boolean } | null {
  if (via === "code") return null;
  const [min, max] = WINDOW[via];
  const from = at + min * DAY, to = at + max * DAY;
  /* اليوم الأخير كلّه ضمن الموعد */
  if (now > to + DAY) return { text: "تجاوز الموعد", late: true };
  return { text: now >= from ? `قبل ${day(to)}` : `بين ${day(from)} و${day(to)}`, late: false };
}
