"use client";

import { useEffect, useRef, useState } from "react";

/* يرسم PDF صفحاتٍ (canvas) بـ pdf.js — لمتصفّح تطبيق الهاتف (WebView
   أندرويد لا يعرض PDF بنفسه، وعارض Google يرفض ملفّات المسارات الديناميكية).
   pdf.js 3.x بنسخة UMD من CDN: تعمل في WebView القديم أيضاً، ولا تُضاف إلى
   حزمة الموقع. الملفّ من نطاقنا نفسه فلا مشكلة CORS. */

export const PDF_PKG = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174", PDFJS = `${PDF_PKG}/build`;

/** «نمط المنع» في iPhone (Lockdown Mode): يوقف WebAssembly وخطوط الويب */
export const lockedDown = () => typeof window !== "undefined" && (typeof WebAssembly === "undefined" || typeof FontFace === "undefined");

/** مهلة لا تُحسب إلّا والصفحة ظاهرة: المتصفّح يوقف الرسم في الخلفية */
export function within<T>(p: Promise<T>, sec: number): Promise<T> {
  return new Promise<T>((ok, no) => {
    let left = sec;
    const t = window.setInterval(() => { if (!document.hidden && --left <= 0) { window.clearInterval(t); no(new Error("slow")); } }, 1000);
    p.then((v) => { window.clearInterval(t); ok(v); }, (e) => { window.clearInterval(t); no(e); });
  });
}

export type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { url: string; isEvalSupported: false; disableFontFace: boolean; standardFontDataUrl: string; cMapUrl: string; cMapPacked: true }) => { promise: Promise<PdfDoc>; destroy?: () => void };
};
export type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage> };
export type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> };
};

let loader: Promise<PdfJs> | null = null;
export function loadPdfJs(): Promise<PdfJs> {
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

export function PdfPages({ src, fallbackHref, minWidth = 280, onFail, onOpen }: {
  src: string; fallbackHref: string;
  /** أقلّ عرض تُرسم به الصفحة، لمن يكبّرها بعد الرسم أو يرسمها وهي مخفيّة */
  minWidth?: number;
  /** بديل يعرضه المستدعي بدل رسالة التعذّر */
  onFail?: () => void;
  onOpen?: () => void;
}) {
  const fail = useRef(onFail);
  fail.current = onFail;
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ done: number; total: number; failed: boolean }>({ done: 0, total: 0, failed: false });

  useEffect(() => {
    let alive = true;
    const host = box.current;
    if (!host) return;
    host.replaceChildren();
    /* 🐛 على iPhone في «نمط المنع» لا تُحمَّل خطوط الملفّ أبداً، فكان الرسم ينتظرها
       بلا نهاية فوق صفحة بيضاء. `plain` يرسم الحروف أشكالاً بلا خطوط. */
    const show = async (plain: boolean) => {
      const lib = await within(loadPdfJs(), 25);
      const doc = await within(lib.getDocument({ url: src, isEvalSupported: false, disableFontFace: plain, standardFontDataUrl: `${PDF_PKG}/standard_fonts/`, cMapUrl: `${PDF_PKG}/cmaps/`, cMapPacked: true }).promise, 45);
      if (!alive) return;
      host.replaceChildren();
      setState({ done: 0, total: doc.numPages, failed: false });
      const px = Math.max(minWidth, Math.max(280, host.clientWidth) * Math.min(window.devicePixelRatio || 1, 2));
      for (let n = 1; n <= doc.numPages && alive; n++) {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: px / base.width });
        const canvas = document.createElement("canvas");
        /* 🐛 `fillText` يرث اتّجاه الصفحة: في صفحة عربية كانت حروف الورقة
           تنزاح عن أماكنها وتنكسر الكلمات والمعادلات. */
        canvas.dir = "ltr";
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        canvas.className = "block rounded-lg border border-border bg-white shadow-sm";
        canvas.setAttribute("aria-label", `صفحة ${n}`);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas");
        await within(page.render({ canvasContext: ctx, viewport }).promise, plain ? 60 : 12);
        if (!alive) return;
        /* لا تظهر صفحة إلّا مرسومة */
        host.appendChild(canvas);
        setState((s) => ({ ...s, done: n }));
      }
    };
    const plain = lockedDown();
    show(plain).catch((e) => { if (plain || !alive || (e as Error)?.message !== "slow") throw e; return show(true); }).catch(() => { if (alive) { setState((s) => ({ ...s, failed: true })); fail.current?.(); } });
    return () => { alive = false; };
  }, [src, minWidth]);

  return (
    <div>
      <div ref={box} className="flex flex-col gap-3" />
      {state.failed ? (
        <div className="rounded-2xl border border-border bg-surface px-4 py-8 text-center text-sm text-text-muted">
          تعذّر عرض الملفّ هنا.{" "}
          <a href={fallbackHref} target="_blank" rel="noopener noreferrer" onClick={onOpen} className="font-bold text-primary underline">افتحه في نافذة أخرى</a>
        </div>
      ) : state.total === 0 || state.done < state.total ? (
        <p className="py-6 text-center text-xs text-text-muted">
          {state.total ? `جارٍ عرض الصفحات… ${state.done}/${state.total}` : "جارٍ تحميل الملفّ…"}
        </p>
      ) : null}
    </div>
  );
}
