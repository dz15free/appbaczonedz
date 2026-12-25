import { dbGet } from "@/lib/firebase/server-db";
import { isDbKey } from "@/lib/firebase/server-auth";
import type { PaidItemType } from "@/features/paid/paid-access";

/* العنصر المدفوع كما هو في القاعدة: السعر والمالك من هنا لا من الطلب */

const PATHS: Record<PaidItemType, string> = { library: "library", room: "rooms", course: "courses" };

export const isPaidType = (t: unknown): t is PaidItemType => t === "library" || t === "room" || t === "course";

export interface PaidItem { title: string; price: number; ownerId: string; ownerName: string; about: string; subject: string }

export async function readPaidItem(type: PaidItemType, id: string): Promise<PaidItem | null> {
  if (!isDbKey(id)) return null;
  const base = `${PATHS[type]}/${id}`;
  /* الغرفة تحمل رسائلها وملفّاتها، فنقرأ حقولها لا كلّها */
  const v = type === "room"
    ? Object.fromEntries(await Promise.all(["name", "isPaid", "price", "ownerId", "ownerName", "subject"].map(async (k) => [k, await dbGet(`${base}/${k}`)])))
    : await dbGet<Record<string, unknown>>(base);
  if (!v) return null;
  if (type === "course" ? v.type !== "paid" || v.status !== "published" : !v.isPaid) return null;
  const s = (...xs: unknown[]) => String(xs.find((x) => typeof x === "string" && x) ?? "");
  return {
    title: s(v.title, v.name).slice(0, 120), price: Number(v.price) || 0,
    ownerId: s(v.uploaderId, v.ownerId, v.teacherId), ownerName: s(v.uploaderName, v.ownerName, v.teacherName),
    about: s(v.shortDesc, v.description).slice(0, 600), subject: s(v.subject),
  };
}
