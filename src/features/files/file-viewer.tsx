"use client";

import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faXmark,
  faDownload,
  faMagnifyingGlassPlus,
  faMagnifyingGlassMinus,
  faFile,
} from "@fortawesome/free-solid-svg-icons";
import { PdfPages } from "@/features/files/pdf-pages";
import { dataUrlToBlob, downloadDataUrl, fileExt } from "@/features/files/file-kind";

const IMG = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"];

const VIDEO = ["mp4", "webm", "mov", "ogv"];
const AUDIO = ["mp3", "m4a", "wav", "ogg", "aac"];

export function FileViewer({
  dataUrl,
  name,
  onClose,
}: {
  dataUrl: string;
  name: string;
  onClose: () => void;
}) {
  const e = fileExt(name);
  const isImage = IMG.includes(e) || dataUrl.startsWith("data:image");
  const isPdf = e === "pdf" || dataUrl.startsWith("data:application/pdf");
  const [scale, setScale] = useState(1);

  const isVideo = VIDEO.includes(e) || dataUrl.startsWith("data:video/");
  const isAudio = AUDIO.includes(e) || dataUrl.startsWith("data:audio/");
  // متصفّح الهاتف لا يعرض PDF داخل إطار: نرسم صفحاته بـ pdf.js
  const [nativePdf] = useState(() => typeof navigator !== "undefined" && navigator.pdfViewerEnabled === true);

  // blob URL أكثر موثوقية من data URL
  const needsBlob = isPdf || isVideo || isAudio;
  // يُنشأ ويُلغى في التأثير نفسه: لو أُنشئ بـ useMemo لبقي المكوّن يستعمل رابطًا أُلغي
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!needsBlob) return;
    const url = URL.createObjectURL(dataUrlToBlob(dataUrl));
    setBlobUrl(url);
    return () => { setBlobUrl(null); URL.revokeObjectURL(url); };
  }, [dataUrl, needsBlob]);
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => { if (k.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black/90">
      {/* الشريط العلوي */}
      <div className="flex items-center justify-between gap-2 p-3" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <span className="truncate text-sm text-white/90">{name}</span>
        <div className="flex items-center gap-2">
          {isImage && (
            <>
              <button
                onClick={() => setScale((s) => Math.max(1, +(s - 0.5).toFixed(1)))}
                className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
                aria-label="تصغير"
              >
                <FontAwesomeIcon icon={faMagnifyingGlassMinus} className="h-5 w-5" />
              </button>
              <button
                onClick={() => setScale((s) => Math.min(4, +(s + 0.5).toFixed(1)))}
                className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
                aria-label="تكبير"
              >
                <FontAwesomeIcon icon={faMagnifyingGlassPlus} className="h-5 w-5" />
              </button>
            </>
          )}
          <button
            onClick={() => downloadDataUrl(dataUrl, name)}
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
            aria-label="تحميل"
          >
            <FontAwesomeIcon icon={faDownload} className="h-5 w-5" />
          </button>
          <button
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
            aria-label="إغلاق"
          >
            <FontAwesomeIcon icon={faXmark} className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* المحتوى */}
      <div className="flex-1 overflow-auto">
        {isImage ? (
          <div className="flex min-h-full items-center justify-center p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={dataUrl}
              alt={name}
              style={{ transform: `scale(${scale})`, transformOrigin: "center" }}
              className="max-h-full max-w-full object-contain transition-transform"
            />
          </div>
        ) : needsBlob && !blobUrl ? null : isPdf && blobUrl ? (
          nativePdf ? (
            <iframe src={blobUrl} title={name} className="h-full w-full bg-white" />
          ) : (
            <div className="mx-auto w-full max-w-3xl p-2"><PdfPages src={blobUrl} fallbackHref={blobUrl} /></div>
          )
        ) : isVideo && blobUrl ? (
          <div className="flex h-full items-center justify-center p-2">
            <video src={blobUrl} controls playsInline autoPlay className="max-h-full max-w-full rounded-xl" />
          </div>
        ) : isAudio && blobUrl ? (
          <div className="flex h-full items-center justify-center p-6"><audio src={blobUrl} controls className="w-full max-w-md" /></div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-white/80">
            <FontAwesomeIcon icon={faFile} className="h-12 w-12" />
            <p className="text-sm">
              لا يمكن عرض هذا النوع داخل المتصفح مباشرة.
              <br />
              حمّله لفتحه ببرنامجه (Word / Excel / PowerPoint).
            </p>
            <button onClick={() => downloadDataUrl(dataUrl, name)} className="rounded-xl bg-gradient-primary px-5 py-3 text-sm font-bold text-white">
              تحميل الملفّ
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
