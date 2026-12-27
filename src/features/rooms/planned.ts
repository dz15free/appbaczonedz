/** الموعد يبقى معروضاً ساعة بعد وقته: الأستاذ قد يتأخّر، أو الحصّة في أوّلها */
export const SESSION_HIDE_AFTER_MS = 60 * 60 * 1000;

/** غرف لها حصّة مبرمجة لم يفت وقتها: «حذف كلّ الغرف» يتركها. للوحة الإدارة وللخادم معاً */
export const plannedRooms = (sessions: { roomId?: string; scheduledAt?: number }[], now: number) =>
  new Set(sessions.filter((s) => s?.roomId && (s.scheduledAt ?? 0) > now - SESSION_HIDE_AFTER_MS).map((s) => s.roomId!));
