"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark, faDownload, faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { drivePreviewUrl, driveDownloadUrl } from "@/lib/gdrive";
import { DEFAULT_LOGO } from "@/lib/brand-assets";

export function DrivePreview({
  fileId,
  name,
  onClose,
}: {
  fileId: string;
  name: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black/90">
      <div
        className="flex items-center justify-between gap-2 p-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {/* شعارنا على العارض: الملف من Drive لكنّ التجربة تجربة BacZone */}
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white p-1 shadow-[0_0_0_3px_rgba(48,68,224,0.35)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEFAULT_LOGO} alt="BacZone" width={28} height={28} className="h-7 w-7 object-contain" />
          </span>
          <span className="truncate text-sm font-semibold text-white/90">{name}</span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={driveDownloadUrl(fileId)}
            target="_blank"
            rel="noopener noreferrer"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
            aria-label="تحميل"
          >
            <FontAwesomeIcon icon={faDownload} className="h-5 w-5" />
          </a>
          <a
            href={`https://drive.google.com/file/d/${fileId}/view`}
            target="_blank"
            rel="noopener noreferrer"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
            aria-label="فتح في Drive"
          >
            <FontAwesomeIcon icon={faUpRightFromSquare} className="h-5 w-5" />
          </a>
          <button
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white"
            aria-label="إغلاق"
          >
            <FontAwesomeIcon icon={faXmark} className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* عارض Google الأصلي — يقرأ PDF / Word / Excel / PowerPoint / الصور مع زوم */}
      <div className="flex-1 overflow-hidden bg-white">
        <iframe
          src={drivePreviewUrl(fileId)}
          title={name}
          className="h-full w-full"
          allow="autoplay"
        />
      </div>
    </div>
  );
}
