"use client";

import { createContext } from "react";

/** ورقة تُنسخ إلى كرّاس التلميذ: صورتها، ونصّها إن كان معروفاً */
export interface CopiedPage { img: string; text?: string }

/** نسخ ورقة أو أكثر إلى الكرّاس. قائمة فارغة: تعذّر النسخ */
/** «انسخ» خارج اللوحة تجيب عنه اللوحة الظاهرة وحدها: المخفيّة تبقى محمَّلة خلفها */
export const COPY_EVENT = "bz-copy-page";
export function answersCopy(e: Event, el: Element | null): boolean {
  if (e.defaultPrevented || !el || getComputedStyle(el).visibility === "hidden" || !el.getClientRects().length) return false;
  e.preventDefault();
  return true;
}

export const CopyPage = createContext<((pages: CopiedPage[], what?: string) => void) | undefined>(undefined);
