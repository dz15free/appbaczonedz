import { loadPdfJs, lockedDown, PDF_PKG, within, type PdfDoc } from "@/features/files/pdf-pages";

/* مصدر واحد للصورة وPDF وWord: عدد الصفحات، وقياس الصفحة، ورسمها بعرض معلوم */

export type DocKind = "pdf" | "image" | "docx";

export interface DocSource {
  pages: number;
  size: (p: number) => Promise<{ w: number; h: number }>;
  /** لوح جديد فيه الصفحة كاملة. لا يظهر شيء حتّى يكتمل الرسم */
  draw: (p: number, width: number) => Promise<HTMLElement>;
  /** صفحة نصّ لا صورة: تكبر بالمتغيّر ‎--k‎ وتبقى حادّة، فلا يُعاد رسمها */
  text?: boolean;
  /** صورة عن صفحة النصّ، للكرّاس */
  snap?: (p: number, width: number) => Promise<HTMLCanvasElement>;
  close: () => void;
}

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.dir = "ltr"; c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};

async function openImage(src: string): Promise<DocSource> {
  const load = (cors: boolean) => new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    if (cors) i.crossOrigin = "anonymous";
    i.onload = () => ok(i); i.onerror = () => no(new Error("image"));
    i.src = src;
  });
  /* بلا إذن المصدر تُعرض الصورة ولا تُنسخ إلى الكرّاس */
  const img = await load(!src.startsWith("data:")).catch(() => load(false));
  const w = img.naturalWidth || 1200, h = img.naturalHeight || 900;
  return {
    pages: 1,
    size: async () => ({ w, h }),
    draw: async (_, width) => {
      const k = Math.min(1, width / w), c = canvasOf(w * k, h * k), cx = c.getContext("2d")!;
      cx.imageSmoothingQuality = "high";
      cx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    },
    close: () => { img.src = ""; },
  };
}

async function openPdf(src: string): Promise<DocSource> {
  const lib = await within(loadPdfJs(), 25);
  let plain = lockedDown();
  const get = () => within(lib.getDocument({ url: src, isEvalSupported: false, disableFontFace: plain, standardFontDataUrl: `${PDF_PKG}/standard_fonts/`, cMapUrl: `${PDF_PKG}/cmaps/`, cMapPacked: true }).promise, 60);
  let doc: PdfDoc = await get();
  const paint = async (p: number, width: number) => {
    const page = await doc.getPage(p), base = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: width / base.width });
    const c = canvasOf(viewport.width, viewport.height);
    await within(page.render({ canvasContext: c.getContext("2d")!, viewport }).promise, plain ? 60 : 15);
    return c;
  };
  return {
    pages: doc.numPages,
    size: async (p) => { const v = (await doc.getPage(p)).getViewport({ scale: 1 }); return { w: v.width, h: v.height }; },
    draw: async (p, width) => {
      try { return await paint(p, width); }
      catch (e) {
        /* خطوط الملفّ لا تصل (نمط المنع في iPhone): نرسم الحروف أشكالاً */
        if (plain) throw e;
        plain = true; doc = await get();
        return paint(p, width);
      }
    },
    close: () => { (doc as PdfDoc & { destroy?: () => void }).destroy?.(); },
  };
}

/* ══ Word ══
   docx-preview يرسم المستند صفحاتٍ بتنسيقها وجداولها ومعادلاتها (MathML).
   كلّ صفحة في Shadow DOM: لا يمسّ تنسيقُ المستند الموقعَ ولا العكس. */
type DocxLib = { renderAsync: (data: ArrayBuffer, body: HTMLElement, style: HTMLElement, o: Record<string, unknown>) => Promise<unknown> };
const CDN = "https://cdn.jsdelivr.net/npm/";
const script = (path: string, integrity: string) => new Promise<void>((ok, no) => {
  const s = document.createElement("script");
  s.src = CDN + path; s.integrity = integrity; s.crossOrigin = "anonymous";
  s.onload = () => ok(); s.onerror = () => { s.remove(); no(new Error("docx")); };
  document.head.appendChild(s);
});
let word: Promise<DocxLib> | null = null;
const loadWord = () => {
  word ??= (async () => {
    await script("jszip@3.10.1/dist/jszip.min.js", "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG");
    await script("docx-preview@0.3.7/dist/docx-preview.min.js", "sha384-Fw+ZM2MtvxCe867uRzZY5GtGP+gs0NLvrlJS768RZWuKhOHMN4Fln3i3gMt1NSyQ");
    return (window as unknown as { docx: DocxLib }).docx;
  })().catch((e) => { word = null; throw e; });
  return word;
};
const BASE = `:host{all:initial;display:block;text-align:initial}*{box-sizing:border-box}section{margin:0!important;box-shadow:none!important;background:#fff!important;overflow:hidden}img{max-width:100%}`;

/** الجداول العربية (bidiVisual) تبدأ من اليمين. المكتبة تتجاهلها فتنقلب الأعمدة */
async function rtlTables(data: ArrayBuffer, body: HTMLElement) {
  try {
    const Zip = (window as unknown as { JSZip: { loadAsync: (d: ArrayBuffer) => Promise<{ file: (n: string) => { async: (t: "string") => Promise<string> } | null }> } }).JSZip;
    const xml = await (await Zip.loadAsync(data)).file("word/document.xml")?.async("string");
    if (!xml) return;
    const src = [...new DOMParser().parseFromString(xml, "text/xml").getElementsByTagName("w:tbl")];
    const out = [...body.querySelectorAll("table")].filter((t) => !t.closest("header, footer"));
    if (src.length !== out.length) return;
    src.forEach((t, i) => {
      const pr = [...t.children].find((c) => c.nodeName === "w:tblPr"), on = pr && [...pr.children].find((c) => c.nodeName === "w:bidiVisual");
      if (on && !/^(0|false|off)$/.test(on.getAttribute("w:val") ?? "")) out[i].style.direction = "rtl";
    });
  } catch { /* يبقى الجدول كما رُسم */ }
}

/** نصّ ملفّ Word وحده، سطراً لكلّ فقرة (والمعادلات بحروفها) */
export async function wordText(data: ArrayBuffer): Promise<string> {
  await within(loadWord(), 40);
  const Zip = (window as unknown as { JSZip: { loadAsync: (d: ArrayBuffer) => Promise<{ file: (n: string) => { async: (t: "string") => Promise<string> } | null }> } }).JSZip;
  const xml = await (await Zip.loadAsync(data)).file("word/document.xml")?.async("string");
  if (!xml) throw new Error("docx");
  return [...new DOMParser().parseFromString(xml, "text/xml").getElementsByTagName("w:p")]
    .map((p) => [...p.getElementsByTagName("*")].map((e) => (e.nodeName === "w:t" || e.nodeName === "m:t" ? e.textContent : e.nodeName === "w:tab" ? " " : "")).join("").trim())
    .filter(Boolean).join("\n");
}

async function openWord(src: string): Promise<DocSource> {
  const [lib, data] = await Promise.all([within(loadWord(), 40), fetch(src).then((r) => { if (!r.ok) throw new Error("docx"); return r.arrayBuffer(); })]);
  const stage = document.createElement("div");
  stage.style.cssText = "position:fixed;left:-20000px;top:0;visibility:hidden;contain:layout style";
  const root = stage.attachShadow({ mode: "open" }), css = document.createElement("div"), body = document.createElement("div");
  const own = document.createElement("style");
  own.textContent = BASE;
  root.append(own, css, body);
  document.body.appendChild(stage);
  try {
    await within(lib.renderAsync(data, body, css, { inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, renderAltChunks: false, renderChanges: false, renderComments: false, experimental: true }), 60);
    /* الملفّ من شخص آخر: لا روابط تُنفَّذ، ولا شيء تفاعليّ */
    body.querySelectorAll("script,iframe,object,embed,form").forEach((e) => e.remove());
    body.querySelectorAll("*").forEach((e) => { for (const a of [...e.attributes]) if (/^on/i.test(a.name) || (/^(href|xlink:href|src)$/i.test(a.name) && !/^(https?:|data:image\/|#)/i.test(a.value.trim()))) e.removeAttribute(a.name); });
    body.querySelectorAll("a[href]").forEach((a) => { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); });
    await Promise.all([...body.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
    await rtlTables(data, body);
    const list = [...body.querySelectorAll<HTMLElement>("section")];
    if (!list.length) throw new Error("docx");
    const sizes = list.map((s) => ({ w: s.offsetWidth || 794, h: s.offsetHeight || 1123 }));
    return {
      pages: list.length, text: true,
      size: async (p) => sizes[p - 1],
      draw: async (p, width) => {
        const { w, h } = sizes[p - 1], o = document.createElement("div"), sh = o.attachShadow({ mode: "open" });
        o.className = "bz-dv-text";
        o.style.cssText = `width:${w}px;height:${h}px;--k0:${width / w}`;
        sh.append(own.cloneNode(true), css.cloneNode(true), list[p - 1].cloneNode(true));
        return o;
      },
      snap: async (p, width) => {
        const { w, h } = sizes[p - 1], k = width / w, box = document.createElement("div");
        box.append(own.cloneNode(true), css.cloneNode(true), list[p - 1].cloneNode(true));
        const xml = new XMLSerializer().serializeToString(box);
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`)}`;
        await img.decode();
        const c = canvasOf(w * k, h * k), cx = c.getContext("2d")!;
        cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(img, 0, 0, c.width, c.height);
        return c;
      },
      close: () => {},
    };
  } finally { stage.remove(); }
}

export const openDoc = (kind: DocKind, src: string) => (kind === "pdf" ? openPdf(src) : kind === "docx" ? openWord(src) : openImage(src));
