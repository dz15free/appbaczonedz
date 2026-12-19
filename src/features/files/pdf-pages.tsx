"use client";

import { useEffect, useRef, useState } from "react";

/* يرسم PDF صفحاتٍ (canvas) بـ pdf.js — لمتصفّح تطبيق الهاتف (WebView
   أندرويد لا يعرض PDF بنفسه، وعارض Google يرفض ملفّات المسارات الديناميكية).
   pdf.js 3.x بنسخة UMD من CDN: تعمل في WebView القديم أيضاً، ولا تُضاف إلى
   حزمة الموقع. الملفّ من نطاقنا نفسه فلا مشكلة CORS. */

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build";

type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: string) => { promise: Promise<PdfDoc> };
};
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage> };
type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> };
};

let loader: Promise<PdfJs> | null = null;
function loadPdfJs(): Promise<PdfJs> {
  const w = window as unknown as { pdfjsLib?: PdfJs };
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  loader ??= new Promise<PdfJs>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${PDFJS}/pdf.min.js`;
    s.async = true;
    s.onload = () => {
      if (!w.pdfjsLib) return reject(new Error("pdfjs"));
      w.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.js`;
      resolve(w.pdfjsLib);
    };
    s.onerror = () => { loader = null; reject(new Error("pdfjs")); };
    document.head.appendChild(s);
  });
  return loader;
}

export function PdfPages({ src, fallbackHref }: { src: string; fallbackHref: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ done: number; total: number; failed: boolean }>({ done: 0, total: 0, failed: false });

  useEffect(() => {
    let alive = true;
    const host = box.current;
    if (!host) return;
    host.replaceChildren();
    (async () => {
      const lib = await loadPdfJs();
      const doc = await lib.getDocument(src).promise;
      if (!alive) return;
      setState({ done: 0, total: doc.numPages, failed: false });
      const width = Math.max(280, host.clientWidth);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (let n = 1; n <= doc.numPages && alive; n++) {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (width / base.width) * dpr });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        canvas.className = "block rounded-lg border border-border bg-white shadow-sm";
        canvas.setAttribute("aria-label", `صفحة ${n}`);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas");
        host.appendChild(canvas);
        await page.render({ canvasContext: ctx, viewport }).promise;
        if (alive) setState((s) => ({ ...s, done: n }));
      }
    })().catch(() => { if (alive) setState((s) => ({ ...s, failed: true })); });
    return () => { alive = false; };
  }, [src]);

  return (
    <div>
      <div ref={box} className="flex flex-col gap-3" />
      {state.failed ? (
        <div className="rounded-2xl border border-border bg-surface px-4 py-8 text-center text-sm text-text-muted">
          تعذّر عرض الملفّ هنا.{" "}
          <a href={fallbackHref} className="font-bold text-primary underline">افتحه مباشرة</a>
        </div>
      ) : state.total === 0 || state.done < state.total ? (
        <p className="py-6 text-center text-xs text-text-muted">
          {state.total ? `جارٍ عرض الصفحات… ${state.done}/${state.total}` : "جارٍ تحميل الملفّ…"}
        </p>
      ) : null}
    </div>
  );
}
