"use client";

import { ref, get, set, remove } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { loadPdfJs, lockedDown, within, PDF_PKG } from "@/features/files/pdf-pages";

/* ════════════════════════════════════════════════════════════
   نبذة ما قبل الشراء — للغرف والملخّصات المدفوعة

   كان التلميذ يرى اسماً وسعراً وزرّ دفع، ولا يعرف ماذا يشتري. النبذة
   يكتبها صاحب المحتوى: وصف، ونقاط، وصفحات أولى يختارها بنفسه.

   🔒 الصفحات **صور** تُرسم في جهاز الأستاذ، لا رابط الملفّ ولا الملفّ:
   مصغّرة Drive مثلاً تحمل معرّف الملفّ في عنوانها، فتكشف ما ندفع مقابله.

   والعقدة منفصلة عن `library` و`roomsPublic` لأنّ القوائم تقرأ تلك
   كاملةً: صورتان لكلّ ملخّص داخلها تُثقل القائمة على كلّ زائر. هنا
   لا تُقرأ إلّا عند فتح النبذة.
════════════════════════════════════════════════════════════ */

export type BriefType = "library" | "room";

export interface PaidBrief {
  about?: string;
  points?: string[];
  pages?: number;
  images?: string[];
  updatedAt?: number;
}

export const BRIEF_MAX = { about: 1200, points: 8, point: 140, images: 3 } as const;

const briefRef = (type: BriefType, id: string) => ref(rtdb, `paidPreview/${type}/${id}`);

/** null حين لا نبذة — أو لم تُنشر قاعدتها بعد: الشراء لا يتعطّل لأجلها */
export async function getBrief(type: BriefType, id: string): Promise<PaidBrief | null> {
  try {
    const v = (await get(briefRef(type, id))).val() as PaidBrief | null;
    if (!v) return null;
    return { ...v, points: Object.values(v.points ?? {}), images: Object.values(v.images ?? {}) };
  } catch { return null; }
}

export function cleanBrief(b: PaidBrief): PaidBrief {
  return {
    about: (b.about ?? "").trim().slice(0, BRIEF_MAX.about),
    points: (b.points ?? []).map((p) => p.replace(/^[\s\-•*–]+/, "").trim().slice(0, BRIEF_MAX.point)).filter(Boolean).slice(0, BRIEF_MAX.points),
    pages: b.pages && b.pages > 0 ? Math.min(2000, Math.round(b.pages)) : undefined,
    images: (b.images ?? []).slice(0, BRIEF_MAX.images),
  };
}

export async function saveBrief(type: BriefType, id: string, b: PaidBrief) {
  const c = cleanBrief(b);
  if (!c.about && !c.points?.length && !c.images?.length && !c.pages) { await remove(briefRef(type, id)); return; }
  await set(briefRef(type, id), {
    about: c.about || null,
    points: c.points?.length ? c.points : null,
    pages: c.pages ?? null,
    images: c.images?.length ? c.images : null,
    updatedAt: Date.now(),
  });
}

export async function removeBrief(type: BriefType, id: string) {
  await remove(briefRef(type, id)).catch(() => {});
}

const PAGE_W = 820;
const MAX_IMG = 380_000;

function toJpeg(c: HTMLCanvasElement): string {
  for (const q of [0.68, 0.55, 0.42]) {
    const out = c.toDataURL("image/jpeg", q);
    if (out.length <= MAX_IMG) return out;
  }
  throw new Error("الصورة كبيرة جدّاً.");
}

/** أوّل صفحات الملفّ صوراً، داخل جهاز الأستاذ: الملفّ لا يُرفع */
export async function pdfFirstPages(file: File, count: number): Promise<{ images: string[]; pages: number }> {
  const url = URL.createObjectURL(file);
  try {
    const lib = await within(loadPdfJs(), 25);
    const doc = await within(lib.getDocument({
      url, isEvalSupported: false, disableFontFace: lockedDown(),
      standardFontDataUrl: `${PDF_PKG}/standard_fonts/`, cMapUrl: `${PDF_PKG}/cmaps/`, cMapPacked: true,
    }).promise, 45);
    const images: string[] = [];
    for (let n = 1; n <= Math.min(count, doc.numPages); n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: PAGE_W / page.getViewport({ scale: 1 }).width });
      const c = document.createElement("canvas");
      c.dir = "ltr";
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("canvas");
      await within(page.render({ canvasContext: ctx, viewport }).promise, 40);
      images.push(toJpeg(c));
    }
    return { images, pages: doc.numPages };
  } finally { URL.revokeObjectURL(url); }
}

export function imageToPage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const k = Math.min(1, PAGE_W / img.width, 1400 / img.height);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("canvas");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(toJpeg(c));
      } catch (e) { reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}
