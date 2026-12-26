import "server-only";
import { unstable_cache } from "next/cache";
import { dbGet } from "@/lib/firebase/server-db";

/* ════════════════════════════════════════════════════════════
   فهرس الأشخاص: سطر صغير لكلّ حساب

   سجلّ الحساب في `users` فيه صورته (نحو 10 كيلوبايت)، وقاعدة البيانات لا
   تعيد بعض الحقول دون بعض: فقراءة 500 حساب لحساب رتبة واحدة كانت تنزّل
   700 كيلوبايت مع كلّ فتح للملفّ الشخصي، والباقة المجّانية 10 جيغابايت في
   الشهر للجميع. هنا يُقرأ السجلّ مرّة كلّ ثلاث ساعات، ويُحفظ ما يلزم وحده
   في ذاكرة الموقع (R2) فيخدم الترتيب والبحث والاقتراحات عند الجميع.
   ════════════════════════════════════════════════════════════ */
export interface PersonRow {
  uid: string; name: string; role: string; track: string; subject: string;
  points: number; level: number; posts: number; comments: number;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const stored = unstable_cache(
  async (): Promise<PersonRow[]> => {
    const users = (await dbGet<Record<string, Record<string, unknown>>>("users")) ?? {};
    return Object.entries(users)
      .map(([uid, u]) => ({
        uid, name: text(u?.name), role: text(u?.role) || "student", track: text(u?.track), subject: text(u?.teachSubject),
        points: num(u?.points), level: num(u?.level) || 1, posts: num(u?.postCount), comments: num(u?.commentCount),
      }))
      .filter((r) => r.name);
  },
  ["people-index-v2"],
  { revalidate: 3 * 3600, tags: ["people-index"] },
);

let mem: { at: number; rows: PersonRow[] } | null = null;
let loading: Promise<PersonRow[]> | null = null;

export async function peopleIndex(): Promise<PersonRow[]> {
  if (mem && Date.now() - mem.at < 10 * 60_000) return mem.rows;
  loading ??= stored().finally(() => { loading = null; });
  const rows = await loading;
  mem = { at: Date.now(), rows };
  return rows;
}
