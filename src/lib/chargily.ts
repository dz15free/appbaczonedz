import "server-only";
import { dbGet } from "@/lib/firebase/server-db";

/* إعداد Chargily في مكان واحد: المفتاح، والوضع، والعنوان.

   🐛 المفتاح الملصوق في Cloudflare قد يحمل سطراً جديداً أو علامتي اقتباس،
   فترفضه البوابة بـ«Unauthenticated.» وهو صحيح. ننظّفه قبل كلّ استعمال
   (والتوقيع يُحسب به أيضاً، فيلزم أن يكون واحداً في المكانين). */
export function chargilySecret(): string {
  return (process.env.CHARGILY_SECRET_KEY ?? "").trim().replace(/^["']|["']$/g, "").trim();
}

export type ChargilyMode = "live" | "test";

/* الوضع يُقرأ من لوحة الإدارة أوّلاً ثم من البيئة.
   فالتحويل بين التجربة والإنتاج ضغطة زرّ لا إعادة نشر. */
export async function chargilyMode(): Promise<ChargilyMode> {
  try {
    const v = await dbGet<string>("settings/chargilyMode");
    if (v === "live" || v === "test") return v;
  } catch { /* نرجع إلى البيئة */ }
  return process.env.CHARGILY_MODE === "live" ? "live" : "test";
}

export const chargilyBase = (mode: ChargilyMode) =>
  mode === "live" ? "https://pay.chargily.net/api/v2" : "https://pay.chargily.net/test/api/v2";
