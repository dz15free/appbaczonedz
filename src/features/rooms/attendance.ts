/* من يُعدّ تلميذاً في الغرفة: الأستاذ والإدارة حاضرون لا «يراجعون».
   في غرفة الزملاء صاحبها تلميذ مثلهم فيُعدّ معهم.
   النسخة نفسها في تطبيق الهاتف: lib/domain/services/platform_content.dart */

export const ACTIVE_WINDOW_MS = 60 * 1000;

export interface Seat { lastActive?: number; role?: string }
export interface SeatRoom { ownerId?: string; ownerRole?: string; type?: string }

const staffRole = (role?: string) => role === "teacher" || role === "admin";

/** دور صاحبها وحده: نوع الغرفة كان يختاره أيّ مستخدم، فلا يجعل التلميذ أستاذاً */
export const isTeacherRoom = (room: SeatRoom) => staffRole(room.ownerRole);

/** الدور في بطاقة الحضور، أو صاحب غرفة أستاذ (قد يكون دخل بنسخة قديمة لا تكتب دوره) */
export const isStaffSeat = (uid: string, seat: Seat, room: SeatRoom) =>
  staffRole(seat.role) || (uid === room.ownerId && isTeacherRoom(room));

/** الحاضرون الآن: كلّهم، ومنهم التلاميذ */
export function countSeats(presence: Record<string, Seat> | null | undefined, room: SeatRoom, now = Date.now()) {
  const here = Object.entries(presence ?? {}).filter(
    ([, m]) => typeof m?.lastActive === "number" && now - m.lastActive < ACTIVE_WINDOW_MS,
  );
  return { active: here.length, students: here.filter(([uid, m]) => !isStaffSeat(uid, m, room)).length };
}

export const studentsWord = (n: number) => {
  const r = n % 100;
  return r >= 3 && r <= 10 ? "تلاميذ" : r >= 11 ? "تلميذاً" : "تلميذ";
};

/** «تلميذ واحد»، «تلميذان»، «5 تلاميذ»، «12 تلميذاً» */
export const studentsLabel = (n: number) =>
  n === 1 ? "تلميذ واحد" : n === 2 ? "تلميذان" : `${n} ${studentsWord(n)}`;

/** سطر الغرفة الحيّة: من يراجع الآن، بلا عدّ الأستاذ */
export const studyingLabel = (n: number) =>
  n === 0 ? "القسم مفتوح الآن"
    : n === 1 ? "تلميذ واحد يراجع الآن"
    : n === 2 ? "تلميذان يراجعان الآن"
    : `${n} ${studentsWord(n)} يراجعون الآن`;
