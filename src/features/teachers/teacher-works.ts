import { useEffect, useState } from "react";
import { equalTo, get, limitToLast, onValue, orderByChild, query, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { listenPublicCourses } from "@/features/courses/courses";
import type { Course } from "@/features/courses/types";
import { listPublicRooms, listUpcomingSessions, type Room, type ScheduledSession } from "@/features/rooms/rooms";

/* ما نشره الأستاذ، مجموعاً في مكان واحد. لا بيانات جديدة: الدورات
   والمكتبة والغرف نفسها، مصفّاة بصاحبها. `null` = لم يصل بعد (فلا نقول
   «لا شيء» قبل أن نعرف). */

export interface TeacherFile {
  id: string;
  title: string;
  subject: string;
  chapter?: string;
  fileType?: string;
  fileUrl?: string;
  uploaderId: string;
  createdAt: number;
  isPaid?: boolean;
  price?: number;
}

export interface TeacherRoom extends Room {
  /** عدد الحاضرين الآن */
  live: number;
}

export interface TeacherWorks {
  courses: Course[] | null;
  files: TeacherFile[] | null;
  rooms: TeacherRoom[] | null;
  sessions: ScheduledSession[];
  /** تلاميذ حضروا إحدى غرفه */
  attended: number | null;
}

const EMPTY: TeacherWorks = { courses: null, files: null, rooms: null, sessions: [], attended: null };
const LIVE_WINDOW_MS = 60_000;

async function liveCount(roomId: string): Promise<number> {
  const snap = await get(ref(rtdb, `presence/${roomId}`));
  const now = Date.now();
  return Object.values((snap.val() as Record<string, { lastActive?: number }> | null) ?? {})
    .filter((m) => typeof m?.lastActive === "number" && now - m.lastActive < LIVE_WINDOW_MS).length;
}

/** `everything`: الإدارة ترى أيضاً ما لم يُنشر من دوراته (القاعدة تسمح لها وحدها). */
export function useTeacherWorks(uid: string, everything: boolean): TeacherWorks {
  const [works, setWorks] = useState<TeacherWorks>(EMPTY);

  useEffect(() => {
    let alive = true;
    const patch = (p: Partial<TeacherWorks>) => { if (alive) setWorks((w) => ({ ...w, ...p })); };
    setWorks(EMPTY);

    const stopCourses = everything
      ? onValue(query(ref(rtdb, "courses"), orderByChild("teacherId"), equalTo(uid)), (snap) => {
          const list = Object.entries((snap.val() as Record<string, Omit<Course, "id">> | null) ?? {})
            .map(([id, c]) => ({ ...c, id }) as Course);
          patch({ courses: list.sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt)) });
        }, () => patch({ courses: [] }))
      : listenPublicCourses((list) => patch({ courses: list.filter((c) => c.teacherId === uid) }));

    const stopFiles = onValue(query(ref(rtdb, "library"), orderByChild("createdAt"), limitToLast(300)), (snap) => {
      const list = Object.entries((snap.val() as Record<string, Omit<TeacherFile, "id">> | null) ?? {})
        .filter(([, f]) => f.uploaderId === uid)
        .map(([id, f]) => ({ ...f, id }));
      patch({ files: list.sort((a, b) => b.createdAt - a.createdAt) });
    }, () => patch({ files: [] }));

    listPublicRooms()
      .then(async (all) => {
        const mine = all.filter((r) => r.ownerId === uid);
        const counts = await Promise.all(mine.slice(0, 20).map((r) => liveCount(r.id).catch(() => 0)));
        patch({
          rooms: mine
            .map((r, i) => ({ ...r, live: counts[i] ?? 0 }))
            .sort((a, b) => b.live - a.live || (b.createdAt ?? 0) - (a.createdAt ?? 0)),
        });
      })
      .catch(() => patch({ rooms: [] }));

    listUpcomingSessions()
      .then((all) => patch({ sessions: all.filter((s) => s.ownerId === uid) }))
      .catch(() => {});

    get(ref(rtdb, `attendance/${uid}`))
      .then((s) => patch({ attended: s.size }))
      .catch(() => {});

    return () => { alive = false; stopCourses(); stopFiles(); };
  }, [uid, everything]);

  return works;
}
