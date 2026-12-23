/* ملفّ PDF من صفحات JPEG، بلا مكتبة: كلّ صفحة صورة تملأ ورقة A4 */

export interface PdfPage { jpeg: Uint8Array; w: number; h: number }

export function pdfOf(pages: PdfPage[], title: string): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [], at: number[] = [];
  let size = 0;
  const put = (b: Uint8Array | string) => { const x = typeof b === "string" ? enc.encode(b) : b; parts.push(x); size += x.length; };
  const obj = (n: number, body: () => void) => { at[n] = size; put(`${n} 0 obj\n`); body(); put("\nendobj\n"); };
  /* العنوان العربيّ في PDF: UTF-16BE بالستّ عشريّ */
  const hex = "FEFF" + Array.from(title, (_, i) => title.charCodeAt(i).toString(16).padStart(4, "0")).join("");

  put("%PDF-1.4\n");
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, () => put("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true /Direction /R2L >> >>"));
  obj(2, () => put(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`));
  obj(3, () => put(`<< /Title <${hex}> /Producer (BacZone) >>`));
  pages.forEach((p, i) => {
    const n = 4 + i * 3, draw = "q 595 0 0 842 0 0 cm /I Do Q";
    obj(n, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`));
    obj(n + 1, () => {
      put(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      put(p.jpeg); put("\nendstream");
    });
    obj(n + 2, () => put(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });
  const xref = size;
  put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  put(`trailer\n<< /Size ${at.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
