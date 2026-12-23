"use client";

import { bzConfirm } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFileArrowUp, faFile, faEye, faSpinner, faTrash, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { listenGroupFiles, deleteGroupFile, type GroupFile } from "@/features/groups/groups";
import { uploadFile } from "@/features/rooms/room-file-client";
import { sizeText } from "@/lib/room-file-types";
import { DrivePreview } from "@/features/files/drive-preview";

const FilePreview = dynamic(() => import("@/features/files/file-preview").then((m) => m.FilePreview), { ssr: false });

interface Props {
  groupId: string;
  isOwner: boolean;
  isMember: boolean;
}

/* الملفّ يُرفع من الجهاز مباشرة. القديم على Google Drive يبقى يُفتح كما كان */
export function GroupFiles({ groupId, isOwner, isMember }: Props) {
  const { user } = useAuth();
  const [files, setFiles] = useState<GroupFile[]>([]);
  const [up, setUp] = useState<{ name: string; pct: number } | null>(null);
  const [viewer, setViewer] = useState<GroupFile | null>(null);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    const unsub = listenGroupFiles(groupId, setFiles);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [groupId]);
  useEffect(() => () => stop.current?.abort(), []);

  async function add(file?: File) {
    if (!file || !user || up) return;
    stop.current = new AbortController();
    setUp({ name: file.name, pct: 0 });
    try {
      await uploadFile({ groupId }, file, stop.current.signal, (pct) => setUp({ name: file.name, pct }));
      toast.success("أُضيف الملفّ إلى المجموعة");
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error(errorText(err, "لم يُرفع الملفّ. أعد المحاولة."));
    } finally { setUp(null); }
  }

  async function del(f: GroupFile) {
    if (!(await bzConfirm({ title: "حذف الملفّ؟", body: `«${f.name}» يختفي عند كلّ أعضاء المجموعة.`, confirmLabel: "حذف", danger: true }))) return;
    try { await deleteGroupFile(groupId, f); } catch (e) { toast.error(errorText(e, "لم يُحذف الملفّ. أعد المحاولة.")); }
  }

  return (
    <div className="flex h-full flex-col p-4">
      {isMember && (up ? (
        <div className="mb-3 flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
          <FontAwesomeIcon icon={faSpinner} className="h-4 w-4 shrink-0 animate-spin text-primary" />
          <div className="min-w-0 flex-1">
            <span dir="auto" className="block truncate text-sm font-semibold">{up.name}</span>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label={`رفع ${up.name}`} aria-valuenow={up.pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${up.pct}%` }} />
            </div>
          </div>
          <button onClick={() => stop.current?.abort()} aria-label="إلغاء الرفع" className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-text-muted hover:text-danger"><FontAwesomeIcon icon={faXmark} className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-text-muted">PDF أو صورة أو Word، حتّى 10 ميغابايت.</p>
          <label className="relative flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-white focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#FFC24B]">
            <FontAwesomeIcon icon={faFileArrowUp} className="h-4 w-4" /> إضافة ملفّ
            <input type="file" aria-label="إضافة ملفّ من جهازك" className="absolute inset-0 h-full w-full cursor-pointer text-[0] opacity-0"
              onChange={(e) => { const f = e.target.files?.[0]; e.currentTarget.value = ""; void add(f); }} />
          </label>
        </div>
      ))}

      <div className="flex-1 space-y-2 overflow-y-auto">
        {files.length === 0 ? (
          <p className="py-10 text-center text-sm text-text-muted">لا ملفّات بعد. {isMember ? "أضف أوّل ملفّ للمجموعة." : "انضمّ إلى المجموعة لتضيف الملفّات."}</p>
        ) : files.map((f) => {
          const canDelete = isOwner || f.uploaderId === user?.uid;
          return (
            <div key={f.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface p-3">
              <button onClick={() => (f.driveId || f.r2) && setViewer(f)} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-right">
                <FontAwesomeIcon icon={faFile} className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-right text-sm font-semibold">{f.name}</span>
                  <span className="text-xs text-text-muted">{[f.uploaderName, f.size && sizeText(f.size)].filter(Boolean).join("، ")}</span>
                </div>
                <FontAwesomeIcon icon={faEye} className="h-4 w-4 text-text-muted" />
              </button>
              {canDelete && (
                <button onClick={() => void del(f)} aria-label={`حذف ${f.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger">
                  <FontAwesomeIcon icon={faTrash} className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {viewer?.r2 ? <FilePreview id={viewer.id} name={viewer.name} onClose={() => setViewer(null)} />
        : viewer?.driveId ? <DrivePreview fileId={viewer.driveId} name={viewer.name} onClose={() => setViewer(null)} /> : null}
    </div>
  );
}
