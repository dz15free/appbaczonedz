import { NextRequest } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";
import { isServerDbReady } from "@/lib/firebase/server-db";
import { plannedRooms } from "@/features/rooms/planned";
import { endLessons } from "@/features/rooms/lesson-end";

export const runtime = "nodejs";

const DB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
const ROOM_ID = /^[A-Za-z0-9_-]{1,120}$/;
function dbUrl(path = "", idToken = "") {
  return `${DB}/${path.replace(/^\/+/, "")}.json?auth=${encodeURIComponent(idToken)}`;
}

async function dbGet<T>(path: string, idToken: string): Promise<T | null> {
  const response = await fetch(`${DB}/${path.replace(/^\/+/, "")}.json?auth=${encodeURIComponent(idToken)}`, { cache: "no-store" });
  if (!response.ok) return null;
  return (await response.json()) as T | null;
}

/** كـ`dbGet`، لكنّ القراءة الفاشلة توقف العمل: موعد لم نقرأه قد تُحذف غرفته */
async function dbRead<T>(path: string, idToken: string): Promise<T | null> {
  const response = await fetch(dbUrl(path, idToken), { cache: "no-store" });
  if (!response.ok) throw new Error(`admin room read failed: ${response.status}`);
  return (await response.json()) as T | null;
}

async function dbPatch(updates: Record<string, null>, idToken: string) {
  const response = await fetch(dbUrl("", idToken), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`admin room patch failed: ${response.status}`);
}

export async function POST(req: NextRequest) {
  if (!DB) return Response.json({ error: "الخدمة الإدارية غير مهيّأة." }, { status: 503 });

  let body: { idToken?: string; roomId?: string; action?: "close" | "delete" | "delete-all" };
  try { body = await req.json(); } catch { return Response.json({ error: "طلب غير صالح." }, { status: 400 }); }

  const idToken = typeof body.idToken === "string" ? body.idToken : "";
  const uid = await verifyFirebaseIdToken(idToken);
  if (!uid) return Response.json({ error: "انتهت جلسة الدخول." }, { status: 401 });

  const role = await dbGet<string>(`users/${uid}/role`, idToken);
  if (role !== "admin") return Response.json({ error: "لا تملك صلاحية هذا الإجراء." }, { status: 403 });

  if (body.action === "delete-all") return deleteAll(idToken);

  const roomId = typeof body.roomId === "string" ? body.roomId : "";
  if (!ROOM_ID.test(roomId)) return Response.json({ error: "معرّف غرفة غير صالح." }, { status: 400 });

  const room = await dbGet<{ ownerId?: string }>(`rooms/${roomId}`, idToken);
  if (!room) return Response.json({ error: "الغرفة غير موجودة." }, { status: 404 });

  const del = body.action === "delete";
  const updates: Record<string, null> = { [`roomLive/${roomId}`]: null };
  if (del) wipe(updates, new Set([roomId]), (await dbGet<Sessions>("scheduledSessions", idToken)) ?? {});

  try {
    await dbPatch(updates, idToken);
    await endNotices([roomId], del ? "deleted" : "closed");
    return Response.json({ ok: true, action: del ? "delete" : "close", roomId, deletedPaths: Object.keys(updates) });
  } catch (error) {
    console.error("[Admin rooms] cleanup failed", error);
    return Response.json({ error: "تعذّر تنفيذ الإجراء الإداري." }, { status: 500 });
  }
}

type Sessions = Record<string, { roomId?: string; scheduledAt?: number }>;

/** كلّ ما يخصّ هذه الغرف في القاعدة، ومعه مواعيدها */
function wipe(updates: Record<string, null>, rooms: Set<string>, sessions: Sessions) {
  for (const roomId of rooms) {
    for (const path of [
      `rooms/${roomId}`,
      /* المرآة العامّة تُحذف مع الغرفة. بلا هذا تبقى بطاقة الغرفة
         معروضة في الاكتشاف والبحث إلى الأبد، ورابطها يؤدّي إلى
         غرفة لا وجود لها. */
      `roomsPublic/${roomId}`,
      `roomLive/${roomId}`,
      `notesDraft/${roomId}`,
      `presence/${roomId}`,
      `bannedUsers/${roomId}`,
      `roomChallengeAnswers/${roomId}`,
      `roomChallengeScores/${roomId}`,
      `roomSummaries/${roomId}`,
      `roomExamPapers/${roomId}`,
      `roomExamGrades/${roomId}`,
      `paidPreview/room/${roomId}`,
    ]) updates[path] = null;
  }
  for (const [id, s] of Object.entries(sessions)) {
    if (!s?.roomId || !rooms.has(s.roomId)) continue;
    updates[`scheduledSessions/${id}`] = null;
    updates[`sessionReminders/${id}`] = null;
  }
}

/** الغرفة حُذفت فعلاً: تعثّر تحديث إشعارها لا يُظهر للإدارة فشلاً لم يقع */
async function endNotices(rooms: string[], by: "closed" | "deleted") {
  if (!isServerDbReady()) return;
  await endLessons(rooms, by).catch((e) => console.error("[Admin rooms] notices", String(e).slice(0, 200)));
}

/** «حذف كلّ الغرف»: كلّ ما في القائمة، وتبقى الحصص المبرمجة (planned.ts) */
async function deleteAll(idToken: string) {
  try {
    const [rooms, planned] = await Promise.all([
      dbRead<Record<string, unknown>>("roomsPublic", idToken), dbRead<Sessions>("scheduledSessions", idToken),
    ]);
    const sessions = planned ?? {};
    const keep = plannedRooms(Object.values(sessions), Date.now());
    const gone = Object.keys(rooms ?? {}).filter((id) => ROOM_ID.test(id) && !keep.has(id));
    /* دفعات: كتابة واحدة بمئات الغرف قد تتجاوز حدّ الطلب */
    for (let i = 0; i < gone.length; i += 40) {
      const part = gone.slice(i, i + 40), updates: Record<string, null> = {};
      wipe(updates, new Set(part), sessions);
      await dbPatch(updates, idToken);
      await endNotices(part, "deleted");
    }
    return Response.json({ ok: true, deleted: gone.length, kept: Object.keys(rooms ?? {}).length - gone.length });
  } catch (error) {
    console.error("[Admin rooms] delete all failed", error);
    return Response.json({ error: "لم يكتمل الحذف. أعد المحاولة." }, { status: 500 });
  }
}
