"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCirclePlay, faRotateRight, faTrash } from "@fortawesome/free-solid-svg-icons";
import { bzConfirm } from "@/components/ui/confirm";
import { recApi, type RecInfo } from "@/features/rooms/recording/client";
import { lengthText } from "@/features/rooms/recording/format";
import { fmtBytes } from "@/features/courses/video-client";

/* كلّ تسجيلات الحصص في مكان واحد: حجم كلّ واحد، والحذف يمسح ملفّاته من
   التخزين (Cloudflare R2) ويحرّر مساحته، حتى إن حُذفت غرفته. */

interface Row extends RecInfo { roomId: string; room: string | null }
interface All { list: Row[]; usedBytes: number; capBytes: number }

const STATUS: Record<RecInfo["status"], string> = { published: "منشور", draft: "لم يُنشر", rec: "يُسجَّل الآن" };

export function AdminRecordings() {
  const [all, setAll] = useState<All | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [big, setBig] = useState(false);

  const load = useCallback(async () => {
    try { setAll(await recApi<All>("all", {})); setMsg(""); } catch (e) { setMsg((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const list = useMemo(() => (all ? [...all.list].sort((a, z) => (big ? z.size - a.size : z.at - a.at)) : []), [all, big]);

  async function drop(r: Row) {
    if (!(await bzConfirm({
      title: "حذف التسجيل نهائياً؟",
      body: `«${r.title}» لـ${r.by || "صاحبه"}، ${fmtBytes(r.size)}. يُحذف من المنصّة ومن التخزين معاً، ولا يمكن استرجاعه.${r.status === "published" ? " وهو منشور الآن: لن يستطيع التلاميذ مشاهدته بعدها." : ""}`,
      confirmLabel: "حذف نهائياً", danger: true,
    }))) return;
    setBusy(r.id);
    try {
      const { freedBytes } = await recApi<{ freedBytes: number }>("drop", { roomId: r.roomId, recId: r.id });
      await load();
      setMsg(`حُذف «${r.title}» وتحرّر ${fmtBytes(freedBytes)}.`);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(""); }
  }

  const pct = all ? Math.min(100, (all.usedBytes / Math.max(1, all.capBytes)) * 100) : 0;
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-extrabold">
          <FontAwesomeIcon icon={faCirclePlay} className="h-4 w-4 text-primary" />
          تسجيلات الحصص{all ? ` (${all.list.length})` : ""}
        </h3>
        <div className="flex gap-2">
          {list.length > 1 && (
            <button type="button" aria-pressed={big} onClick={() => setBig((v) => !v)} className="min-h-[36px] rounded-lg border border-border px-3 text-xs font-bold">
              {big ? "الأكبر أوّلاً" : "الأحدث أوّلاً"}
            </button>
          )}
          <button type="button" onClick={() => void load()} aria-label="تحديث القائمة" className="grid h-9 w-9 place-items-center rounded-lg border border-border">
            <FontAwesomeIcon icon={faRotateRight} className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {all && (
        <div className="mt-3">
          <div className="flex justify-between text-xs font-bold text-text-muted">
            <span>المساحة المستعملة</span><span dir="ltr">{fmtBytes(all.usedBytes)} / {fmtBytes(all.capBytes)}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-border">
            <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.max(pct, all.usedBytes ? 1 : 0)}%` }} />
          </div>
        </div>
      )}
      {msg && <p role="status" className="mt-3 rounded-lg bg-primary/10 px-3 py-2 text-xs font-bold">{msg}</p>}

      {!all ? !msg && <p className="mt-3 text-xs text-text-muted">جارٍ التحميل…</p>
        : !list.length ? <p className="mt-3 text-xs text-text-muted">لا تسجيلات محفوظة.</p>
        : (
          <ul className="mt-3 divide-y divide-border">
            {list.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold" dir="auto">{r.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-text-muted">
                    {[r.by, r.room ?? "غرفته محذوفة", new Date(r.at).toLocaleDateString("ar-DZ", { day: "numeric", month: "long" }), lengthText(r.ms), STATUS[r.status]].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span dir="ltr" className="shrink-0 text-xs font-extrabold tabular-nums">{fmtBytes(r.size)}</span>
                {r.room && r.status !== "rec" && (
                  <Link href={`/rooms/${r.roomId}?rec=${r.id}`} target="_blank" className="hidden shrink-0 rounded-lg border border-border px-3 py-2 text-xs font-bold sm:block">مشاهدة</Link>
                )}
                <button type="button" disabled={!!busy || r.status === "rec"} onClick={() => void drop(r)} aria-label={`حذف ${r.title}`} title="حذف نهائياً"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-danger/10 hover:text-danger disabled:opacity-40">
                  <FontAwesomeIcon icon={faTrash} className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
