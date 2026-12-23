"use client";

import { prepareImagePair } from "@/lib/upload";
import { wordText } from "@/features/rooms/doc-source";
import type { KhabbashaAttachmentType } from "@/features/ai/khabbasha-conversations";

/* ما يُرفق بسؤال الخبّاشة يُقرأ في الجهاز ويُرسل مع السؤال، ولا يُحفظ عندنا.
   كانت الصورة كاملة تُخزَّن في قاعدة البيانات، وPDF يطلب ربط حساب Google. */

export interface QuestionFile {
  id: string; type: KhabbashaAttachmentType; fileName: string; mimeType: string; size: number;
  /** صورة أو PDF: رابط data. وWord: نصّه، لأنّ النموذج لا يقرأ ملفّ Word نفسه */
  content: string;
  /** معاينة صغيرة تبقى مع الرسالة */
  preview?: string;
}

const MAX = 8 * 1024 * 1024;
const readUrl = (f: File) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result as string);
  r.onerror = () => no(new Error("لم نستطع قراءة الملفّ من جهازك."));
  r.readAsDataURL(f);
});

async function tiny(src: string): Promise<string | undefined> {
  try {
    const i = new Image();
    i.src = src;
    await i.decode();
    const k = Math.min(1, 420 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.55);
  } catch { return undefined; }
}

export async function prepareQuestionFile(file: File): Promise<QuestionFile> {
  const base = { id: crypto.randomUUID(), fileName: file.name.slice(0, 200) || "مرفق", size: file.size };
  if (file.type.startsWith("image/")) {
    const pair = await prepareImagePair(file);
    return { ...base, type: "image", mimeType: "image/jpeg", content: pair.full, preview: await tiny(pair.thumb) };
  }
  if (file.size > MAX) throw new Error("أكبر حجم للمرفق 8 ميغابايت.");
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name))
    return { ...base, type: "pdf", mimeType: "application/pdf", content: (await readUrl(file)).replace(/^data:[^,]*,/, "data:application/pdf;base64,") };
  if (/\.docx$/i.test(file.name)) {
    const text = (await wordText(await file.arrayBuffer()).catch(() => { throw new Error("لم نستطع قراءة ملفّ Word. احفظه PDF ثمّ أعد المحاولة."); })).slice(0, 60_000);
    if (!text) throw new Error("لم نجد نصّاً في ملفّ Word. احفظه PDF ثمّ أعد المحاولة.");
    return { ...base, type: "docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", content: text };
  }
  if (/\.doc$/i.test(file.name)) throw new Error("صيغة Word القديمة لا تُقرأ. احفظ الملفّ docx أو PDF ثمّ أعد المحاولة.");
  throw new Error("يمكن إرفاق الصور وPDF وWord فقط.");
}
