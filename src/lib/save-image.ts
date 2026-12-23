"use client";

import { isAppMode } from "@/lib/app-mode";

/* حفظ صورة أو PDF في الجهاز، ونسخ نصّ — على الموقع وداخل التطبيق */

type AppWindow = Window & { BzSave?: { postMessage: (m: string) => void } };

export type SaveResult = "saved" | "app" | "shared" | "cancelled" | "old-app" | "failed";

function toFile(dataUrl: string, name: string): File {
  const [head, b64] = dataUrl.split(",");
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: /data:([^;]+)/.exec(head)?.[1] ?? "image/jpeg" });
}

/**
 * داخل التطبيق: القناة `BzSave` تحفظها في «التنزيلات» (لا تنزيل في WebView).
 * iPhone وiPad: ورقة المشاركة، ففيها «حفظ الصورة» إلى الصور؛ والتنزيل
 * العاديّ يخفيها في «الملفّات». وغيرهما: تنزيل مباشر.
 */
export async function saveFile(dataUrl: string, name: string): Promise<SaveResult> {
  if (isAppMode()) {
    const ch = (window as AppWindow).BzSave;
    if (!ch) return "old-app";
    ch.postMessage(JSON.stringify({ name, data: dataUrl }));
    return "app";
  }
  try {
    const file = toFile(dataUrl, name);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return "shared"; }
      catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return "saved";
  } catch { return "failed"; }
}

/** نسخ نصّ. بعض المتصفّحات تمنع الحافظة الحديثة، فنحدّد النصّ وننسخه بالطريقة القديمة */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* الطريقة القديمة */ }
  const t = document.createElement("textarea");
  t.value = text; t.readOnly = true;
  t.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0";
  document.body.appendChild(t);
  t.select(); t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* لا حافظة */ }
  t.remove();
  return ok;
}
