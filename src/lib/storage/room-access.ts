import "server-only";
import { dbGet } from "@/lib/firebase/server-db";
import { HttpError, isId } from "@/lib/video/server";

/** ما لصاحب الطلب في هذه الغرفة: لملفّاتها ولتسجيلاتها */
export async function roomAccess(uid: string, roomId: unknown) {
  if (!isId(roomId)) throw new HttpError(400, "طلب غير صالح.");
  const [ownerId, paid, mod, role, banned, access] = await Promise.all([
    dbGet<string>(`rooms/${roomId}/ownerId`),
    dbGet<boolean>(`rooms/${roomId}/isPaid`),
    dbGet<unknown>(`roomLive/${roomId}/mods/${uid}`),
    dbGet<string>(`users/${uid}/role`),
    dbGet(`bannedUsers/${roomId}/${uid}`),
    dbGet(`userAccess/${uid}/room/${roomId}`),
  ]);
  if (!ownerId) throw new HttpError(404, "الغرفة غير موجودة.");
  const admin = role === "admin", owner = ownerId === uid, isMod = Boolean(mod);
  return {
    owner, admin, role,
    /* «القلم» يكتب على السبورة ولا يضيف ملفّات */
    canAdd: owner || admin || (mod === true && !banned),
    /* شرط قراءة الغرفة نفسه في القواعد، وبلا المطرودين */
    canSee: owner || admin || (!banned && (paid !== true || isMod || Boolean(access))),
  };
}
