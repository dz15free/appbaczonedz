"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { useRole } from "@/features/auth/use-profile";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChalkboardUser, faUserGraduate } from "@fortawesome/free-solid-svg-icons";

/* ════════════════════════════════════════════════════════════
   صفة صاحب الغرفة: «أستاذ» أو «تلميذ»

   `ownerRole` يُكتب في الغرفة عند إنشائها ("teacher" للأستاذ والمدير،
   وغيابه = تلميذ) — لا حقل جديد. ما يُعرض يتحكّم فيه المدير من لوحة
   الإدارة ← «تطبيق الهاتف» ← «الغرف» (`settings/app/rooms`)، ويقرؤه
   الموقع والتطبيق حيّاً. الغائب = الافتراضيّ.
════════════════════════════════════════════════════════════ */

export interface RoomRoleConfig {
  showRole: boolean;
  teacherLabel: string;
  studentLabel: string;
}

export const ROOM_ROLE_DEFAULTS: RoomRoleConfig = {
  showRole: true,
  teacherLabel: "أستاذ",
  studentLabel: "تلميذ",
};

export function parseRoomRoles(raw: unknown): RoomRoleConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const label = (v: unknown, d: string) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 20) : d);
  return {
    showRole: r.showRole !== false,
    teacherLabel: label(r.teacherLabel, ROOM_ROLE_DEFAULTS.teacherLabel),
    studentLabel: label(r.studentLabel, ROOM_ROLE_DEFAULTS.studentLabel),
  };
}

/* اشتراك واحد للصفحة كلّها مهما كثرت البطاقات. */
let current: RoomRoleConfig = ROOM_ROLE_DEFAULTS;
const subs = new Set<(c: RoomRoleConfig) => void>();
let stop: (() => void) | null = null;

export function useRoomRoles(): RoomRoleConfig {
  const [cfg, setCfg] = useState(current);
  useEffect(() => {
    subs.add(setCfg);
    if (!stop) {
      stop = onValue(ref(rtdb, "settings/app/rooms"), (snap) => {
        current = parseRoomRoles(snap.val());
        subs.forEach((f) => f(current));
      }, () => { /* القراءة عامّة؛ إن تعذّرت يبقى الافتراضيّ */ });
    }
    setCfg(current);
    return () => {
      subs.delete(setCfg);
      if (!subs.size && stop) { stop(); stop = null; }
    };
  }, []);
  return cfg;
}

/** هل صاحب الغرفة أستاذ الآن؟ دور حسابه، ثمّ ختم الغرفة لما قبل وصوله. */
export function useOwnerIsTeacher(room: { ownerId: string; ownerRole?: "teacher" | null }): boolean {
  const { role, isStaff } = useRole(room.ownerId);
  return role ? isStaff : room.ownerRole === "teacher";
}

/** كيف نسمّي صاحب الغرفة في نصوصها: لا يُسمّى التلميذ أستاذاً في غرفته. */
export const BossWord = createContext("الأستاذ");
export const useBoss = () => useContext(BossWord);

/**
 * شارة صغيرة بجانب اسم صاحب الغرفة. لا شيء إن أوقفها المدير.
 *
 * 🐛 `ownerRole` يُختم وقت إنشاء الغرفة: من رُقّي أستاذاً بعدها بقيت
 * غرفه القديمة «تلميذ». فإن مُرّر `uid` غلب دورُ حسابه الحاليّ، ويبقى
 * الختم لما قبل وصوله.
 */
export function OwnerRoleTag({ role, uid, className = "" }: { role?: "teacher" | null; uid?: string; className?: string }) {
  const cfg = useRoomRoles();
  const { role: live, isStaff } = useRole(uid);
  if (!cfg.showRole) return null;
  const teacher = live ? isStaff : role === "teacher";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-extrabold leading-[1.5] ${
        teacher
          ? "bg-[var(--bz-blue-050,#EEF0FF)] text-[var(--bz-blue-700,#2B31C9)]"
          : "bg-[var(--bz-amber-050,#FFF6E0)] text-[var(--bz-amber,#B7791F)]"
      } ${className}`}
    >
      <FontAwesomeIcon icon={teacher ? faChalkboardUser : faUserGraduate} className="h-2.5 w-2.5" />
      {teacher ? cfg.teacherLabel : cfg.studentLabel}
    </span>
  );
}

/** صفة أيّ حاضر من دور حسابه لا من موقعه في الغرفة. المجهول لا يُنسب إلى صفة. */
export function MemberRoleText({ uid, isOwner }: { uid: string; isOwner?: boolean }) {
  const cfg = useRoomRoles();
  const { role } = useRole(uid);
  if (role === "admin") return <>الإدارة</>;
  if (role === "teacher") return <>{cfg.teacherLabel}</>;
  if (isOwner) return <>{cfg.studentLabel}، صاحب الغرفة</>;
  return role ? <>{cfg.studentLabel}</> : <>&nbsp;</>;
}
