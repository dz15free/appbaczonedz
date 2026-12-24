"use client";

import { authHeader } from "@/lib/firebase/auth-header";

export interface RecInfo {
  id: string; title: string; at: number; ms: number; size: number;
  status: "rec" | "draft" | "published"; by: string;
}
export interface RecSeg { i: number; ms: number; url: string }

export class RecError extends Error { constructor(m: string, public status: number) { super(m); } }

export async function recApi<T>(action: string, body: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/room-recordings/${action}`, { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeader()) }, body: JSON.stringify(body), cache: "no-store" });
  } catch { throw new RecError("تعذّر الاتّصال. تحقّق من الإنترنت ثمّ أعد المحاولة.", 0); }
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new RecError(j.error || "تعذّر الاتّصال بالخادم. أعد المحاولة.", r.status);
  return j;
}

export const listRecordings = (roomId: string) => recApi<{ list: RecInfo[]; canRecord: boolean }>("list", { roomId });
/** أسماء المنشور ومدّته لمن لم يدفع بعد */
export const previewRecordings = (roomId: string) => recApi<{ list: Pick<RecInfo, "title" | "at" | "ms">[] }>("preview", { roomId });
export const openRecording = (roomId: string, recId: string) => recApi<{ rec: RecInfo; segs: RecSeg[] }>("open", { roomId, recId });
