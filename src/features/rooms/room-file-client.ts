"use client";

import { authHeader } from "@/lib/firebase/auth-header";
import { MAX_GROUP_FILE, MAX_ROOM_FILE, MAX_WORK_FILE, isWorkType, nameWithExt, roomFileType, sizeText } from "@/lib/room-file-types";

/* رفع ملفّ من الجهاز إلى الغرفة أو المجموعة أو ورقة التلميذ: بلا ربط أيّ حساب. الخادم يعطي رابطاً
   موقّعاً، والملفّ يذهب إلى التخزين مباشرة. */

/** ملفّ لا تنفع معه الإعادة: نوعه أو حجمه أو أنّه فارغ */
export class RefusedFile extends Error {}

async function api<T>(action: string, body: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/room-files/${action}`, { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeader()) }, body: JSON.stringify(body), cache: "no-store" });
  } catch { throw new Error("تعذّر الاتّصال. تحقّق من الإنترنت ثمّ أعد المحاولة."); }
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error || "تعذّر الاتّصال بالخادم. أعد المحاولة.");
  return j;
}

export const removeUploaded = (id: string) => api("delete", { id });

/* الروابط تعيش 3 ساعات عند الخادم: نجدّدها قبل ذلك */
const links = new Map<string, { at: number; p: Promise<{ url: string; download: string }> }>();
export function fileLinks(id: string): Promise<{ url: string; download: string }> {
  const had = links.get(id);
  if (had && Date.now() - had.at < 2.5 * 3600_000) return had.p;
  const p = api<{ url: string; download: string }>("open", { id });
  links.set(id, { at: Date.now(), p });
  p.catch(() => links.delete(id));
  return p;
}

/** صور الهاتف واللوحيّ ثقيلة، وHEIC لا يُفتح عند الجميع: تصير JPEG خفيفة */
async function lighten(file: File, side = 2400, q = 0.85, over = 1.5): Promise<File> {
  const heic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  if (!heic && !(/^image\/(jpeg|png|webp)$/.test(file.type) && file.size > over * 1024 * 1024)) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const cx = c.getContext("2d");
    if (!cx) return file;
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    return b ? new File([b], `${file.name.replace(/\.[^.]+$/, "") || "صورة"}.jpg`, { type: "image/jpeg" }) : file;
  } catch {
    if (heic) throw new RefusedFile("هذه الصورة بصيغة HEIC ولا يفتحها هذا الجهاز. احفظها JPG ثمّ أعد المحاولة.");
    return file;
  } finally { URL.revokeObjectURL(url); }
}

function put(url: string, body: Blob, signal: AbortSignal, onPct: (n: number) => void): Promise<void> {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.floor((e.loaded / e.total) * 100)); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : no(new Error(`put ${x.status}`)));
    x.onerror = () => no(new Error("network"));
    x.onabort = () => no(new DOMException("aborted", "AbortError"));
    signal.addEventListener("abort", () => x.abort(), { once: true });
    x.send(body);
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** أين يذهب الملفّ. `work` ورقة التلميذ، و`task` مرفق التمرين: كلاهما يُحذف بعد 30 يوماً */
export type UploadTo = { roomId: string; kind?: "work" | "task" } | { groupId: string };

export const uploadRoomFile = (roomId: string, picked: File, signal: AbortSignal, onPct: (n: number) => void) => uploadFile({ roomId }, picked, signal, onPct).then((r) => r.id);

/** يرفع ملفّاً واحداً، ويُرجع معرّفه واسمه. الانقطاع القصير يُعاد وحده */
export async function uploadFile(to: UploadTo, picked: File, signal: AbortSignal, onPct: (n: number) => void): Promise<{ id: string; name: string }> {
  if (!picked.size) throw new RefusedFile("الملفّ فارغ، أو لم يكتمل تنزيله في جهازك. افتحه مرّة ثمّ أعد المحاولة.");
  const paper = "kind" in to && Boolean(to.kind), group = "groupId" in to;
  /* صفحة مكتوبة باليد بعرض 2000 بكسل مقروءة عند التكبير، وحجمها نحو نصف ميغابايت */
  const light = await (paper || group ? lighten(picked, 2000, 0.72, 0.6) : lighten(picked));
  const name = nameWithExt(light.name, light.type), max = paper ? MAX_WORK_FILE : group ? MAX_GROUP_FILE : MAX_ROOM_FILE;
  if (paper && !isWorkType(name)) throw new RefusedFile("أرفق صورة أو PDF أو Word.");
  if (!roomFileType(name)) throw new RefusedFile(`نوع غير مقبول. ارفع PDF أو صورة أو Word أو PowerPoint أو Excel أو صوتاً${group ? " أو فيديو" : ""}.`);
  if (light.size > max) throw new RefusedFile(`أكبر حجم ${sizeText(max)}. ${paper ? "صوّر الورقة بدل إرسالها ملفّاً." : group ? "قسّم الملفّ أو صغّره." : "قسّم الملفّ أو أضفه برابط Drive."}`);
  /* ملفّات Drive والسحابة تُقرأ مرّة واحدة على بعض اللوحيّات: نسخة في الذاكرة،
     وبلا نوع كي لا تُضاف ترويسة ليست في التوقيع */
  let body: Blob;
  try { body = new Blob([await light.arrayBuffer()]); } catch { throw new Error("لم نستطع قراءة الملفّ من جهازك. انقله إلى ذاكرة الجهاز ثمّ أعد المحاولة."); }
  const { id, url } = await api<{ id: string; url: string }>("start", { ...to, name, size: body.size });
  for (let i = 0; ; i++) {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    try { await put(url, body, signal, onPct); break; } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      if (i >= 3) throw new Error("انقطع الرفع. تحقّق من الإنترنت ثمّ أعد المحاولة.");
      await wait(1500 * (i + 1));
    }
  }
  await api("finish", { id });
  return { id, name };
}

/* ورقة التلميذ ومرفق التمرين يُكتبان في القاعدة `bz:<id>` لا رابطاً: الرابط
   مؤقّت، ويُطلب عند الفتح ممّن له الحقّ وحده */
export const uploadRef = (id: string) => `bz:${id}`;
export const uploadIdOf = (url: string) => /^bz:([\w-]+)$/.exec(url)?.[1] ?? null;

/** معرّف ملفّ من رابط Google Drive أو Docs */
export function driveIdOf(link: string): string | null {
  const m = /^https:\/\/(?:drive|docs)\.google\.com\/\S*?(?:\/d\/|[?&]id=)([\w-]{20,})/.exec(link.trim());
  return m ? m[1] : null;
}

/** هل يفتح ملفّ Drive هذا لأيّ شخص؟ تعثّر الفحص = `unknown`، ولا يمنع الإضافة */
export async function checkDriveLink(id: string): Promise<{ state: "ok" | "private" | "missing" | "unknown"; name?: string }> {
  try { return await api("drive", { id }); } catch { return { state: "unknown" }; }
}
