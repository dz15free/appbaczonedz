import { dbGet, isServerDbReady } from "@/lib/firebase/server-db";
import { isDbKey } from "@/lib/firebase/server-auth";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   الحصص القادمة للزائر بلا حساب.

   قراءة `scheduledSessions` تحتاج حساباً، فلا يرى الزائر أيّ موعد. هنا
   يخرج ما ينفعه فقط: العنوان والمادّة والوقت والسعر. لا معرّفات ولا
   أسماء، ولحصص الأساتذة والإدارة وحدها.
   ════════════════════════════════════════════════════════════ */

interface Stored { name?: string; subject?: string | null; ownerId?: string; scheduledAt?: number; isPaid?: boolean; price?: number }
export interface PublicSession { name: string; subject: string | null; at: number; price: number }

const MAX = 6;

export async function GET() {
  if (!isServerDbReady()) return Response.json({ sessions: [] });
  try {
    const now = Date.now();
    const upcoming = Object.values((await dbGet<Record<string, Stored>>("scheduledSessions")) ?? {})
      .filter((s) => s?.name && isDbKey(s.ownerId) && (s.scheduledAt ?? 0) > now - 30 * 60 * 1000)
      .sort((a, b) => a.scheduledAt! - b.scheduledAt!)
      .slice(0, MAX * 2);
    const owners = [...new Set(upcoming.map((s) => s.ownerId!))];
    const roles = new Map(await Promise.all(owners.map(async (id) => [id, await dbGet<string>(`users/${id}/role`)] as const)));
    const sessions: PublicSession[] = upcoming
      .filter((s) => ["teacher", "admin"].includes(roles.get(s.ownerId!) ?? ""))
      .slice(0, MAX)
      .map((s) => ({ name: s.name!.slice(0, 90), subject: s.subject ?? null, at: s.scheduledAt!, price: s.isPaid ? s.price ?? 0 : 0 }));
    return Response.json({ sessions }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=120" } });
  } catch (error) {
    console.error("public sessions", error);
    return Response.json({ sessions: [] });
  }
}
