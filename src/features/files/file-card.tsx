"use client";

import { useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faDownload, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { FileViewer } from "@/features/files/file-viewer";
import { dataUrlSize, downloadDataUrl, fileExt, formatSize } from "@/features/files/file-kind";

/* بطاقة ملفّ مرفق: الاسم والنوع، ضغطة تفتحه في مكانه وزرّ يحمّله.
   الملفّ (حتى 5 م.ب) لا يُجلب إلّا عند الضغط — كان يُجلب مع كلّ منشور
   في القائمة ولو لم يفتحه أحد. */

const TONE: Record<string, string> = {
  pdf: "#D93A3A", doc: "#2F6BFF", docx: "#2F6BFF", ppt: "#D9681D", pptx: "#D9681D",
  mp4: "#7A4DFF", mov: "#7A4DFF", webm: "#7A4DFF", mp3: "#B0338F", m4a: "#B0338F",
};

export function FileCard({ name, load, className = "" }: {
  name: string; load: () => Promise<string | null>; className?: string;
}) {
  const data = useRef<string | null>(null);
  const [busy, setBusy] = useState<"open" | "save" | null>(null);
  const [failed, setFailed] = useState(false);
  const [viewer, setViewer] = useState(false);
  const [size, setSize] = useState<number | null>(null);
  const ext = fileExt(name);

  async function run(what: "open" | "save") {
    if (busy) return;
    setFailed(false);
    if (!data.current) {
      setBusy(what);
      data.current = await load().catch(() => null);
      setBusy(null);
    }
    if (!data.current) { setFailed(true); return; }
    setSize(dataUrlSize(data.current));
    if (what === "open") setViewer(true);
    else downloadDataUrl(data.current, name);
  }

  const hint = failed ? "تعذّر التحميل — اضغط لإعادة المحاولة"
    : busy ? "جارٍ التحميل…"
    : [size ? formatSize(size) : null, "اضغط للفتح"].filter(Boolean).join(" · ");

  return (
    <>
      <div className={`flex w-full max-w-md items-center gap-1 rounded-2xl border border-border bg-background p-2 transition hover:border-primary/50 ${className}`}>
        <button type="button" onClick={() => run("open")} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-start">
          <span aria-hidden="true" dir="ltr"
            className="grid h-12 w-11 shrink-0 place-items-center rounded-lg rounded-tr-2xl text-[10.5px] font-extrabold uppercase tracking-wide text-white"
            style={{ background: TONE[ext] ?? "#4B5070" }}>
            {busy === "open" ? <FontAwesomeIcon icon={faSpinner} className="h-4 w-4 animate-spin" /> : (ext || "file").slice(0, 4)}
          </span>
          <span className="min-w-0 flex-1">
            <span dir="auto" className="line-clamp-2 break-words text-[13.5px] font-bold leading-snug">{name}</span>
            <span className={`mt-0.5 block text-[11.5px] ${failed ? "text-danger" : "text-text-muted"}`} aria-live="polite">{hint}</span>
          </span>
        </button>
        <button type="button" onClick={() => run("save")} aria-label={`تحميل ${name}`} title="تحميل"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-primary transition hover:bg-primary/10">
          <FontAwesomeIcon icon={busy === "save" ? faSpinner : faDownload} className={`h-4 w-4 ${busy === "save" ? "animate-spin" : ""}`} />
        </button>
      </div>
      {viewer && data.current && <FileViewer dataUrl={data.current} name={name} onClose={() => setViewer(false)} />}
    </>
  );
}
