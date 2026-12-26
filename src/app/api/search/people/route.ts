import { NextRequest } from "next/server";
import { isServerDbReady } from "@/lib/firebase/server-db";
import { peopleIndex } from "@/lib/people-index";
import { bearerUid, tooMany } from "@/lib/firebase/server-auth";
import { rank } from "@/lib/search-match";

export const runtime = "nodejs";

/* بحث الأشخاص بأيّ كلمة من الاسم.
   Firebase لا تبحث إلّا ببداية الاسم، وتنزيل كلّ الحسابات في كلّ هاتف يستهلك
   الباقة. هنا فهرس صغير يخدم الجميع (lib/people-index.ts)؛ ومن سجّل للتوّ
   تجده الواجهة ببداية اسمه مباشرة. */
export async function GET(req: NextRequest) {
  const uid = await bearerUid(req);
  if (!uid) return Response.json({ error: "سجّل الدخول للبحث." }, { status: 401 });
  if (tooMany(`people:${uid}`, 60, 60_000)) return Response.json({ error: "محاولات كثيرة. انتظر دقيقة." }, { status: 429 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2 || !isServerDbReady()) return Response.json({ people: [] });
  try {
    const found = rank(q, await peopleIndex(), (r) => [r.name], 20, (r) => (r.role === "teacher" ? 3 : 0));
    return Response.json(
      { people: found.map((r) => ({ uid: r.uid, name: r.name, role: r.role, track: r.track, teachSubject: r.subject })) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json({ error: "تعذّر البحث." }, { status: 503 });
  }
}
