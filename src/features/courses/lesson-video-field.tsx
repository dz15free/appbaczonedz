"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCloudArrowUp, faXmark, faCircleCheck, faTriangleExclamation, faTrash, faHardDrive,
} from "@fortawesome/free-solid-svg-icons";
import type { LessonContent, LessonVideo } from "./types";
import { driveIdFrom, providerOf } from "./types";
import {
  uploadVideoToR2, getQuota, checkDriveFile, fmtBytes, fmtEta, VIDEO_ACCEPT, MAX_VIDEO_BYTES,
  type Quota, type UploadProgress,
} from "./video-client";
import { HostedVideo } from "./hosted-video";

/* ════════════════════════════════════════════════════════════
   فيديو الدرس — ثلاث طرق، والأستاذ يختار

     ارفع إلى BacZone   أفضل حماية: روابط مشاهدة مؤقّتة. ضمن حصّته.
     من Drive           يرفعه بنفسه إلى حسابه (15 GB مجّاناً) ويلصق رابطه — لا يستهلك حصّته.
     الصق رابطاً        YouTube / Drive / MP4 كما كان.
   ════════════════════════════════════════════════════════════ */

type Tab = "r2" | "drive" | "link";

export function LessonVideoField({
  courseId, lessonId, content, onContent, onUploaded, ensureCourseId,
}: {
  courseId?: string;
  lessonId: string;
  content: LessonContent;
  onContent: (patch: Partial<LessonContent>) => void;
  /** يُستدعى بعد اكتمال الرفع — لحفظ المسوّدة فوراً فلا يضيع المرجع */
  onUploaded?: (v: LessonVideo) => void;
  /** دورة جديدة لم تُحفظ بعد: تُنشأ مسوّدتها تلقائياً عند أوّل رفع */
  ensureCourseId?: () => Promise<string | null>;
}) {
  const video = content.video;
  const [tab, setTab] = useState<Tab>(content.url && !video ? "link" : "r2");

  if (video) {
    return <UploadedCard video={video} courseId={courseId} lessonId={lessonId} onRemove={() => onContent({ video: undefined })} />;
  }

  return (
    <div className="space-y-2.5">
      <span className="block text-[11px] font-bold text-text-muted">فيديو الدرس</span>
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-xl bg-background p-1">
        {([
          ["r2", "ارفع إلى BacZone"],
          ["drive", "من Google Drive"],
          ["link", "من YouTube"],
        ] as [Tab, string][]).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`min-h-[40px] rounded-lg px-2 text-[11.5px] font-extrabold transition ${
              tab === id ? "bg-surface text-primary shadow-sm" : "text-text-muted hover:text-text-primary"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "r2" && (
        <R2Uploader courseId={courseId} lessonId={lessonId} ensureCourseId={ensureCourseId}
          onDone={(v) => { onContent({ video: v, url: undefined }); onUploaded?.(v); }} />
      )}
      {tab === "drive" && (
        <DriveLink courseId={courseId} ensureCourseId={ensureCourseId}
          onDone={(v) => { onContent({ video: v, url: undefined }); onUploaded?.(v); }} />
      )}
      {tab === "link" && (
        <label className="block">
          <input value={content.url ?? ""} onChange={(e) => onContent({ url: e.target.value })}
            dir="ltr" aria-label="رابط الفيديو" placeholder="https://youtu.be/…"
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 font-mono text-xs text-text-primary outline-none focus:border-primary" />
          {content.url && (
            <span className="mt-1 block text-[10.5px] font-bold text-text-muted">
              المزوّد المكتشَف:{" "}
              <span className="text-primary">
                {{ youtube: "YouTube", drive: "Google Drive", direct: "رابط مباشر" }[providerOf(content.url) as string] ?? "غير معروف"}
              </span>
            </span>
          )}
          {!content.url && (
            <span className="mt-1.5 block rounded-xl bg-background px-3 py-2 text-[11.5px] leading-relaxed text-text-muted">
              الأفضل للدروس الطويلة: ارفع الفيديو إلى YouTube واختر «غير مدرج»، ثمّ ألصق رابطه هنا. بلا حدّ للمساحة، وجودته تتكيّف مع اتّصال التلميذ.
            </span>
          )}
          {providerOf(content.url) === "drive" && (
            <span className="mt-1.5 block rounded-lg bg-primary/8 px-2.5 py-1.5 text-[10.5px] font-bold leading-relaxed text-primary">
              روابط Drive تُعرض بمشغّل Google (لا تحكّم فيه بالسرعة ولا بمتابعة المشاهدة).
              لتجربة أفضل ألصق الرابط في «من Google Drive».
            </span>
          )}
        </label>
      )}
    </div>
  );
}

/* ── الفيديو المحفوظ ── */
function UploadedCard({ video, courseId, lessonId, onRemove }: {
  video: LessonVideo; courseId?: string; lessonId: string; onRemove: () => void;
}) {
  return (
    <div className="space-y-2">
    {/* المعاينة في المحرّر نفسه: يرى الأستاذ فيديوه يعمل فور اكتمال الرفع */}
    {courseId && <HostedVideo courseId={courseId} lessonId={lessonId} title={video.name || "فيديو الدرس"} video={video} />}
    <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-2.5">
      <FontAwesomeIcon icon={video.source === "drive" ? faHardDrive : faCircleCheck} className="h-5 w-5 shrink-0 text-emerald-600" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-extrabold text-text-primary">{video.name || "فيديو الدرس"}</span>
        <span className="block text-[10.5px] text-text-muted">
          {video.source === "drive" ? "على Google Drive الخاص بك" : "على BacZone — روابط مشاهدة مؤقّتة"}
          {video.size ? ` · ${fmtBytes(video.size)}` : ""}
        </span>
      </span>
      <button type="button" onClick={onRemove}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border px-3 text-[11.5px] font-bold text-text-muted hover:text-danger"
        title="يُحذف الملفّ من BacZone عند حفظ الدورة">
        <FontAwesomeIcon icon={faTrash} className="h-3 w-3" /> إزالة
      </button>
    </div>
    </div>
  );
}

/* ── الرفع إلى BacZone (R2) ── */
function R2Uploader({ courseId, lessonId, onDone, ensureCourseId }: {
  courseId?: string; lessonId: string; onDone: (v: LessonVideo) => void; ensureCourseId?: () => Promise<string | null>;
}) {
  const [quota, setQuota] = useState<Quota | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  /* الحصّة للأستاذ لا للدورة — تُجلب مرّة. والإلغاء عند مغادرة الشاشة وحدها:
     إنشاء المسوّدة تلقائياً يغيّر `courseId` أثناء الرفع، ولا يجوز أن يُلغيه. */
  useEffect(() => {
    getQuota().then(setQuota).catch(() => {});
    return () => ctrl.current?.abort();
  }, []);

  async function pick(file?: File | null) {
    if (!file || progress) return;
    setError("");
    if (!/^video\/(mp4|webm)$/.test(file.type)) return setError("الصيغ المقبولة: MP4 أو WebM فقط.");
    if (file.size > MAX_VIDEO_BYTES) return setError("الحدّ الأقصى للملفّ الواحد 2 GB. اضغطه بجودة 720p، أو ارفعه إلى YouTube وألصق رابطه.");
    if (quota && quota.usedBytes + file.size > quota.limitBytes) {
      return setError(`لا تكفي مساحتك (المتبقّي ${fmtBytes(Math.max(0, quota.limitBytes - quota.usedBytes))}). ضع هذا الفيديو في YouTube أو Drive وألصق رابطه.`);
    }
    ctrl.current = new AbortController();
    setProgress({ loaded: 0, total: file.size, speed: 0, eta: null, state: "starting" });
    try {
      /* دورة جديدة لم تُحفظ: تُنشأ مسوّدتها الآن تلقائياً — لا «احفظ أوّلاً» */
      const id = courseId ?? (await ensureCourseId?.()) ?? null;
      if (!id) throw new Error("تعذّر إنشاء مسوّدة الدورة. تحقّق من الإنترنت ثمّ أعد المحاولة.");
      if (!quota) getQuota().then(setQuota).catch(() => {});
      const v = await uploadVideoToR2({ courseId: id, lessonId, file, signal: ctrl.current.signal, onProgress: setProgress });
      onDone(v);
      getQuota().then(setQuota).catch(() => {});
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message || "تعذّر الرفع.");
      getQuota().then(setQuota).catch(() => {});
    } finally {
      setProgress(null);
      ctrl.current = null;
      if (input.current) input.current.value = "";
    }
  }

  const pct = progress ? Math.floor((progress.loaded / Math.max(1, progress.total)) * 100) : 0;

  return (
    <div className="space-y-2">
      {quota && <QuotaBar q={quota} />}

      {progress ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3" aria-live="polite">
          <div className="flex items-center justify-between text-[12px] font-extrabold text-text-primary">
            <span>
              {progress.state === "starting" ? "جارٍ التحضير…"
                : progress.state === "finishing" ? "جارٍ الإنهاء…"
                : progress.state === "waiting-network" ? "انقطع الإنترنت — سيُستأنف تلقائياً"
                : `${pct}%`}
            </span>
            <button type="button" onClick={() => ctrl.current?.abort()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-[11.5px] font-bold text-text-muted hover:text-danger">
              <FontAwesomeIcon icon={faXmark} className="h-3 w-3" /> إلغاء
            </button>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] font-bold text-text-muted" dir="rtl">
            <span>{fmtBytes(progress.loaded)} من {fmtBytes(progress.total)}</span>
            <span>{progress.speed ? `${fmtBytes(progress.speed)}/ث · يتبقّى ${fmtEta(progress.eta)}` : "…"}</span>
          </div>
        </div>
      ) : (
        <button type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files?.[0]); }}
          className={`flex w-full flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
            drag ? "border-primary bg-primary/8" : "border-border bg-background hover:border-primary/50"}`}>
          <FontAwesomeIcon icon={faCloudArrowUp} className="h-6 w-6 text-primary" />
          <span className="text-[12.5px] font-extrabold text-text-primary">اسحب الفيديو هنا أو اضغط لاختياره</span>
          <span className="text-[10.5px] text-text-muted">MP4 أو WebM · حتّى 2 GB</span>
        </button>
      )}
      <input ref={input} type="file" accept={VIDEO_ACCEPT} hidden onChange={(e) => void pick(e.target.files?.[0])} />

      {error && <ErrorNote text={error} />}
      <Note>
        💡 صدّر الفيديو بجودة <b>720p</b>: ساعة درس ≈ 450–700 MB. التخزين لا يضغط الفيديو، والجودة الأعلى تُبطئ المشاهدة على هواتف التلاميذ.
        إن انقطع الرفع، اختر الملفّ نفسه فيُكمل من حيث توقّف.
      </Note>
    </div>
  );
}

function QuotaBar({ q }: { q: Quota }) {
  const pct = Math.min(100, Math.round((q.usedBytes / Math.max(1, q.limitBytes)) * 100));
  return (
    <div className="rounded-xl bg-background px-3 py-2">
      <div className="flex justify-between text-[10.5px] font-bold text-text-muted">
        <span>مساحتك على BacZone</span>
        <span dir="ltr">{fmtBytes(q.usedBytes)} / {fmtBytes(q.limitBytes)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border">
        <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : pct > 70 ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ── من Drive الأستاذ ── يرفعه هناك بنفسه ويلصق الرابط. الرفع من هنا كان
   يحتاج نافذة Google، وهي ممنوعة داخل التطبيق ومحجوبة على كثير من الأجهزة */
function DriveLink({ courseId, onDone, ensureCourseId }: {
  courseId?: string; onDone: (v: LessonVideo) => void; ensureCourseId?: () => Promise<string | null>;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add() {
    const fileId = driveIdFrom(link.trim());
    if (!fileId) return setError("هذا ليس رابط ملفّ من Google Drive. انسخه من زرّ «مشاركة» ثمّ «نسخ الرابط».");
    setError(""); setBusy(true);
    try {
      const id = courseId ?? (await ensureCourseId?.()) ?? null;
      if (!id) throw new Error("تعذّر إنشاء مسوّدة الدورة. تحقّق من الإنترنت ثمّ أعد المحاولة.");
      const check = await checkDriveFile(id, fileId);
      if (!check.ok) throw new Error(check.reason || "لم نستطع فتح الملفّ. تأكّد أنّه متاح لأيّ شخص لديه الرابط.");
      onDone({ source: "drive", fileId, name: "فيديو من Google Drive", ...(check.size ? { size: check.size } : {}), ...(check.mimeType ? { type: check.mimeType } : {}) });
    } catch (e) {
      setError((e as Error).message || "تعذّر التحقّق من الرابط.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-2">
      <ol className="list-decimal space-y-1 rounded-xl bg-background py-2.5 pe-3 ps-7 text-[12px] leading-relaxed text-text-muted">
        <li>ارفع الفيديو إلى <a className="font-bold text-primary underline" href="https://drive.google.com" target="_blank" rel="noopener noreferrer">Google Drive</a> في حسابك.</li>
        <li>اضغط «مشاركة»، واختر «أيّ شخص لديه الرابط»، ثمّ انسخ الرابط.</li>
        <li>ألصقه هنا واضغط «إضافة».</li>
      </ol>
      <div className="flex gap-2">
        <input value={link} onChange={(e) => { setLink(e.target.value); setError(""); }} dir="ltr" aria-label="رابط الفيديو في Google Drive" placeholder="https://drive.google.com/file/d/…"
          className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-border bg-background px-3 font-mono text-xs text-text-primary outline-none focus:border-primary" />
        <button type="button" disabled={busy || !link.trim()} onClick={() => void add()}
          className="min-h-[44px] shrink-0 rounded-xl bg-primary px-4 text-[13px] font-bold text-white disabled:opacity-50">{busy ? "نتحقّق…" : "إضافة"}</button>
      </div>
      {error && <ErrorNote text={error} />}
      <Note>لا يستهلك مساحتك على BacZone. لا تحذفه من Drive وإلّا توقّف الدرس.</Note>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-background px-3 py-2 text-[11px] leading-relaxed text-text-muted">{children}</p>;
}

function ErrorNote({ text }: { text: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-danger">
      <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5 h-3 w-3 shrink-0" /> {text}
    </p>
  );
}

