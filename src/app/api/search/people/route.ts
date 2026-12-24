import { NextRequest } from "next/server";
import { dbGet, isServerDbReady } from "@/lib/firebase/server-db";
import { bearerUid, tooMany } from "@/lib/firebase/server-auth";
import { rank } from "@/lib/search-match";

export const runtime = "nodejs";

/* بحث الأشخاص بأيّ كلمة من الاسم.
   Firebase لا تبحث إلّا ببداية الاسم، وتنزيل كلّ الحسابات في كلّ هاتف يستهلك
   الباقة. هنا فهرس صغير (الاسم والدور والمادّة) يُحفظ نصف ساعة ويخدم الجميع؛
   ومن سجّل للتوّ تجده الواجهة ببداية اسمه مباشرة. */
type Row = [uid: string, name: string, role: string, track: string, subject: string];
const TTL = 30 * 60_000;
const KEY = "https://people-index.baczone.internal/v1";
let mem: { at: number; rows: Row[] } | null = null;
let loading: Promise<Row[]> | null = null;

async function load(): Promise<Row[]> {
  const shared = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await shared?.match(KEY).catch(() => undefined);
  if (hit) return (await hit.json()) as Row[];
  const users = (await dbGet<Record<string, Record<string, unknown>>>("users")) ?? {};
  const s = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
  const rows = Object.entries(users)
    .map(([uid, u]): Row => [uid, s(u?.name), s(u?.role), s(u?.track), s(u?.teachSubject)])
    .filter((r) => r[1]);
  await shared?.put(KEY, new Response(JSON.stringify(rows), { headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${TTL / 1000}` } })).catch(() => {});
  return rows;
}

export async function GET(req: NextRequest) {
  const uid = await bearerUid(req);
  if (!uid) return Response.json({ error: "سجّل الدخول للبحث." }, { status: 401 });
  if (tooMany(`people:${uid}`, 60, 60_000)) return Response.json({ error: "محاولات كثيرة. انتظر دقيقة." }, { status: 429 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2 || !isServerDbReady()) return Response.json({ people: [] });
  try {
    if (!mem || Date.now() - mem.at > TTL) {
      loading ??= load().finally(() => { loading = null; });
      mem = { at: Date.now(), rows: await loading };
    }
    const found = rank(q, mem.rows, (r) => [r[1]], 20, (r) => (r[2] === "teacher" ? 0.4 : 0));
    return Response.json(
      { people: found.map(([id, name, role, track, teachSubject]) => ({ uid: id, name, role, track, teachSubject })) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json({ error: "تعذّر البحث." }, { status: 503 });
  }
}
