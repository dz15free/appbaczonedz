export function fileExt(name: string): string {
  const m = /\.([A-Za-z0-9]{1,5})\s*$/.exec(name);
  return m ? m[1].toLowerCase() : "";
}

/** حجم الملفّ الحقيقيّ من data URL (base64 يزيده الثلث). */
export function dataUrlSize(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.max(0, Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0));
}

export function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} م.ب` : `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(",");
  const meta = dataUrl.slice(0, comma);
  const mime = /^data:([^;,]+)/.exec(meta)?.[1] || "application/octet-stream";
  const body = dataUrl.slice(comma + 1);
  const bin = meta.includes(";base64") ? atob(body) : decodeURIComponent(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/** عبر blob: متصفّحات الهاتف ترفض تنزيل data URL الكبيرة. */
export function downloadDataUrl(dataUrl: string, name: string) {
  const url = URL.createObjectURL(dataUrlToBlob(dataUrl));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
