/* أنواع ملفّات الغرفة: مشتركة بين المتصفّح والخادم. لا HTML ولا SVG ولا
   برامج: ما يُعرض للتلاميذ لا يحمل كوداً. */

export const MAX_ROOM_FILE = 50 * 1024 * 1024;
export const MAX_GROUP_FILE = 10 * 1024 * 1024;
/** ورقة تلميذ أو مرفق تمرين */
export const MAX_WORK_FILE = 8 * 1024 * 1024;
/** رفع الفيديو من الجهاز إلى الغرفة: موقوف حتّى يكبر التخزين. طريقه الآن رابط
    Google Drive أو YouTube (features/video/drive-guide.tsx). ما رُفع سابقاً يبقى يُعرض */
export const ROOM_VIDEO_UPLOAD = false;

export type RoomFileView = "pdf" | "image" | "audio" | "video" | "doc";

const T: Record<string, [mime: string, view: RoomFileView]> = {
  pdf: ["application/pdf", "pdf"],
  jpg: ["image/jpeg", "image"], jpeg: ["image/jpeg", "image"], png: ["image/png", "image"], webp: ["image/webp", "image"], gif: ["image/gif", "image"],
  mp3: ["audio/mpeg", "audio"], m4a: ["audio/mp4", "audio"], ogg: ["audio/ogg", "audio"], wav: ["audio/wav", "audio"],
  mp4: ["video/mp4", "video"], webm: ["video/webm", "video"],
  doc: ["application/msword", "doc"], docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "doc"],
  ppt: ["application/vnd.ms-powerpoint", "doc"], pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "doc"],
  xls: ["application/vnd.ms-excel", "doc"], xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "doc"],
  odt: ["application/vnd.oasis.opendocument.text", "doc"], odp: ["application/vnd.oasis.opendocument.presentation", "doc"],
  txt: ["text/plain", "doc"], csv: ["text/csv", "doc"],
};

export const extOf = (name: string) => (/\.([A-Za-z0-9]{1,5})$/.exec(name.trim())?.[1] ?? "").toLowerCase();
export const roomFileType = (name: string): { ext: string; mime: string; view: RoomFileView } | null => {
  const ext = extOf(name), t = Object.hasOwn(T, ext) ? T[ext] : null;
  return t && { ext, mime: t[0], view: t[1] };
};

/** فيديو، ولو بصيغة لا نعرضها (mov من iPhone) أو باسم بلا امتداد */
export const isVideoFile = (name: string, mime = "") => /^video\//i.test(mime) || /^(mp4|webm|mov|m4v|mkv|avi|3gp|wmv|mpe?g)$/.test(extOf(name));

export const isWorkType = (name: string) => /^(pdf|jpe?g|png|webp|gif|docx?|odt)$/.test(extOf(name));

/** بعض اللوحيّات والتطبيقات تسلّم الملفّ باسم بلا امتداد (`document:1234`)،
    ومعه نوعه. نُكمل الاسم من النوع بدل رفضه */
export function nameWithExt(name: string, mime: string): string {
  if (roomFileType(name)) return name;
  const ext = Object.keys(T).find((k) => T[k][0] === mime.toLowerCase().split(";")[0].trim());
  return ext ? `${name.trim() || "ملف"}.${ext}` : name;
}

export function sizeText(n: number): string {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} كيلوبايت` : `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} ميغابايت`;
}
