"use client";

import type { ChallengeAttachment } from "@/features/rooms/challenge";
import { removeUploaded, uploadFile, uploadIdOf, uploadRef } from "@/features/rooms/room-file-client";

/** ما يقبله منتقي أوراق التلاميذ ومرفقات التمارين */
export const PAPER_ACCEPT = "image/*,.pdf,.doc,.docx,.odt";

/** يرفع ورقة تلميذ (`work`) أو مرفق تمرين (`task`) من الجهاز مباشرة، ويُرجع ما يُكتب في القاعدة */
export async function attachPaper(roomId: string, kind: "work" | "task", file: File, onPct: (n: number) => void): Promise<ChallengeAttachment> {
  const { id, name } = await uploadFile({ roomId, kind }, file, new AbortController().signal, onPct);
  return { url: uploadRef(id), name, kind: /\.(jpe?g|png|webp|gif)$/i.test(name) ? "image" : "doc" };
}

/** أزاله قبل التسليم: تعود مساحته الآن. وإن فشل يحذفه التنظيف بعد مدّته */
export function dropPaper(att: ChallengeAttachment | null | undefined) {
  const id = att && uploadIdOf(att.url);
  if (id) void removeUploaded(id).catch(() => {});
}
