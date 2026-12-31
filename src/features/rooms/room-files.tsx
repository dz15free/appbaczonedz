"use client";

import "./room-files.css";
import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { onValue, ref } from "firebase/database";
import { bzConfirm } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import { rtdb } from "@/lib/firebase/config";
import { ROOM_VIDEO_UPLOAD, isVideoFile, roomFileType, sizeText } from "@/lib/room-file-types";
import { useAuth } from "@/features/auth/auth-provider";
import { addRoomFile, deleteRoomFile, getAttachment, listenActiveFile, listenRoomFiles, setActiveFile, type RoomFile } from "@/features/rooms/rooms";
import { RefusedFile, fileLinks, uploadRoomFile } from "@/features/rooms/room-file-client";
import { DriveGuide, DriveMark } from "@/features/video/drive-guide";
import { CopyPage } from "@/features/rooms/copy-page";
import { DocView } from "@/features/rooms/doc-view";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";

/* ════════════════════════════════════════════════════════════
   ملفّات الغرفة

   ضغطة، اختيار، ثمّ يصل الملفّ إلى الجميع. كان يلزم ربط حساب Google في
   نافذة منبثقة، وهي ممنوعة داخل التطبيق ومحجوبة على كثير من اللوحيّات.
   ════════════════════════════════════════════════════════════ */

/* ── ما يُرفع الآن ── خارج المكوّن: إغلاق اللوحة لا يوقف الرفع، وفتحها
   من جديد يُظهر أين وصل */
interface Up { key: number; roomId: string; file: File; pct: number; state: "wait" | "up" | "bad"; why?: string; final?: boolean; stop: AbortController }
let ups: Up[] = [];
let seq = 0, busy = false;
const heard = new Set<() => void>();
const say = (next: Up[]) => { ups = next; heard.forEach((f) => f()); };
const patch = (key: number, p: Partial<Up>) => say(ups.map((u) => (u.key === key ? { ...u, ...p } : u)));
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const none: Up[] = [];

/** واحد بعد واحد: على اتّصال ضعيف يصل الأوّل كاملاً بدل أن يتعثّر الجميع */
async function run() {
  if (busy) return;
  busy = true;
  for (let u = ups.find((x) => x.state === "wait"); u; u = ups.find((x) => x.state === "wait")) {
    const { key, file, roomId, stop } = u;
    patch(key, { state: "up", pct: 0 });
    try {
      await uploadRoomFile(roomId, file, stop.signal, (pct) => patch(key, { pct }));
      say(ups.filter((x) => x.key !== key));
      /* اللوحة مفتوحة: الملفّ يظهر فيها. مغلقة: نخبره */
      if (!heard.size) toast.success(`أُضيف «${file.name}» إلى ملفّات القسم`);
    } catch (e) {
      if ((e as Error).name === "AbortError") say(ups.filter((x) => x.key !== key));
      else { const why = errorText(e, "لم يُرفع الملفّ. أعد المحاولة."); patch(key, { state: "bad", why, final: e instanceof RefusedFile }); if (!heard.size) toast.error(`${file.name}: ${why}`); }
    }
  }
  busy = false;
}
function enqueue(roomId: string, files: Iterable<File>) {
  say([...ups, ...[...files].map((file): Up => ({ key: ++seq, roomId, file, pct: 0, state: "wait", stop: new AbortController() }))]);
  void run();
}
const retry = (key: number) => { patch(key, { state: "wait", why: undefined, stop: new AbortController() }); void run(); };
const cancel = (u: Up) => { u.stop.abort(); if (u.state !== "up") say(ups.filter((x) => x.key !== u.key)); };

const ICON: Record<string, GlyphName> = { pdf: "file", image: "image", audio: "mic", video: "play", doc: "note" };
function kindOf(f: { name: string }): { view: string; tag: string; paper?: "pdf" | "image" | "docx" } {
  const t = roomFileType(f.name);
  if (!t) return { view: "doc", tag: "ملفّ" };
  const tag = t.view === "pdf" ? "PDF" : t.view === "image" ? "صورة" : t.view === "audio" ? "صوت" : t.view === "video" ? "فيديو"
    : /^doc|odt/.test(t.ext) ? "Word" : /^ppt|odp/.test(t.ext) ? "PowerPoint" : /^xls|csv/.test(t.ext) ? "Excel" : "نصّ";
  return { view: t.view, tag, paper: t.view === "pdf" || t.view === "image" ? t.view : t.ext === "docx" ? "docx" : undefined };
}

/** الاسم كما سمّاه صاحبه، بلا ‎.jpg‎ تنقلب وسط العربية. النوع مكتوب بجانبه */
const titleOf = (name: string) => {
  const t = name.replace(/\.[A-Za-z0-9]{2,5}$/, "") || name;
  /* اسم صنعه الهاتف (4a5facd0-e686-…، IMG_2044): لا يقول شيئاً للتلميذ */
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(t) || /^[0-9a-f]{20,}$/i.test(t) || /^(IMG|PXL|DSC|Screenshot|WhatsApp Image|FB_IMG)[-_ ]?[\d-]/i.test(t))
    return /\.pdf$/i.test(name) ? "ملفّ PDF" : /\.docx?$/i.test(name) ? "ملفّ Word" : "صورة";
  return t;
};

/** زرّ يفتح منتقي الجهاز. الحقل نفسه هو ما يُضغط: بعض المتصفّحات على
    اللوحيّ تتجاهل ‎click()‎ على حقل مخفيّ */
function Pick({ onFiles, className, children }: { onFiles: (f: File[]) => void; className: string; children: ReactNode }) {
  return (
    <label className={className}>
      <input type="file" multiple aria-label="إضافة ملفّات من جهازك" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onFiles(f); }} />
      {children}
    </label>
  );
}

/* ── عرض ملفّ ── */
export function Preview({ file, roomId, isOwner, onClose }: { file: RoomFile; roomId: string; isOwner: boolean; onClose?: () => void }) {
  const [src, setSrc] = useState<{ url: string; download: string } | null>(null);
  const [bad, setBad] = useState("");
  const [again, setAgain] = useState(0);
  const { view, tag, paper } = kindOf(file);
  const copy = useContext(CopyPage);
  const { id, r2, attachmentId, driveId } = file;

  useEffect(() => {
    let off = false;
    setSrc(null); setBad("");
    const get: Promise<{ url: string; download: string } | null> = r2 ? fileLinks(id)
      : driveId ? Promise.resolve({ url: `https://drive.google.com/file/d/${driveId}/preview`, download: `https://drive.google.com/uc?export=download&id=${driveId}` })
      : attachmentId ? getAttachment(roomId, attachmentId).then((d) => (d ? { url: d, download: d } : null)) : Promise.resolve(null);
    get.then((s) => { if (!off) { if (s) setSrc(s); else setBad("الملفّ غير موجود. ربّما حُذف."); } })
      .catch((e) => { if (!off) setBad(errorText(e, "لم يُفتح الملفّ.")); });
    return () => { off = true; };
  }, [id, r2, driveId, attachmentId, roomId, again]);

  /* PDF وصورة وWord: عارض واحد فيه المؤشّر والقلم ومتابعة الأستاذ */
  if (paper && src && !driveId) return (
    <DocView
      roomId={roomId} fileId={id} name={titleOf(file.name)} view={paper} src={src.url} isOwner={isOwner} onBack={onClose} onCopy={isOwner ? undefined : copy}
      download={<a className="bz-dv-tb" href={src.download} download={file.name} target={src.download.startsWith("data:") ? undefined : "_blank"} rel="noopener noreferrer" aria-label="تنزيل الملفّ"><Glyph name="save" size={18} /><span>تنزيل</span></a>}
    />
  );
  return (
    <div className="bz-rf-view">
      <header>
        {onClose && <button type="button" className="bz-rf-x" onClick={onClose} aria-label="العودة إلى قائمة الملفّات"><Glyph name="chevR" /></button>}
        <div><strong dir="auto">{titleOf(file.name)}</strong>{isOwner && <small>يراه التلاميذ معك ما دام مفتوحاً</small>}</div>
        {src && <a className="bz-rf-btn" href={src.download} download={driveId ? undefined : file.name} target={src.download.startsWith("data:") ? undefined : "_blank"} rel="noopener noreferrer"><Glyph name="save" size={18} />تنزيل</a>}
      </header>
      <div className="bz-rf-body" data-v={driveId ? "drive" : view}>
        {bad ? <div className="bz-rf-msg"><p role="alert">{bad}</p><button type="button" className="bz-rf-btn" onClick={() => setAgain((n) => n + 1)}>إعادة المحاولة</button></div>
          : !src ? <div className="bz-rf-msg"><i className="bz-rf-spin" /><p>نفتح الملفّ…</p></div>
          : driveId ? <iframe src={src.url} allow="autoplay" title={file.name} />
          : view === "video" ? <video src={src.url} controls playsInline preload="metadata" />
          : view === "audio" ? <audio src={src.url} controls preload="metadata" />
          : <div className="bz-rf-msg"><span className="bz-rf-ic" data-v={view}><Glyph name={ICON[view]} size={30} /></span><p>{tag === "ملفّ" || tag === "نصّ" ? "نزّل الملفّ لتفتحه في جهازك." : `ملفّ ${tag}: نزّله ليُفتح في جهازك. ليظهر داخل القسم مباشرة، احفظه ${tag === "Word" ? "docx أو PDF" : "PDF"} ثمّ ارفعه.`}</p></div>}
      </div>
    </div>
  );
}

export function RoomFiles({ roomId, isOwner = false }: { roomId: string; isOwner?: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [files, setFiles] = useState<RoomFile[] | null>(null);
  const [mod, setMod] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  /* شرح Drive مفتوح: من زرّه، أو لأنّه اختار فيديو من جهازه */
  const [guide, setGuide] = useState<{ name?: string; note?: string } | null>(null);
  const mine = useSyncExternalStore(listen, () => ups, () => none).filter((u) => u.roomId === roomId);
  const canAdd = isOwner || mod;

  useEffect(() => listenRoomFiles(roomId, setFiles), [roomId]);
  useEffect(() => {
    if (!uid || isOwner) return;
    return onValue(ref(rtdb, `roomLive/${roomId}/mods/${uid}`), (s) => setMod(s.val() === true));
  }, [roomId, uid, isOwner]);
  /* الملفّ الذي يفتحه صاحب الغرفة يظهر عند الجميع، وإغلاقه يعيدهم إلى القائمة */
  useEffect(() => listenActiveFile(roomId, (id) => {
    setShown(id);
    /* صاحب الغرفة يجد ملفّه مفتوحاً كما تركه بعد تحديث الصفحة */
    if (!isOwner) setSel(id); else setSel((s) => s ?? id);
  }), [roomId, isOwner]);

  const open = (id: string | null) => {
    setSel(id);
    if (isOwner) void setActiveFile(roomId, id).catch(() => toast.error("لم يصل الملفّ إلى التلاميذ. تحقّق من الإنترنت."));
  };
  const add = (f: File[]) => {
    const videos = ROOM_VIDEO_UPLOAD ? [] : f.filter((x) => isVideoFile(x.name, x.type));
    const rest = f.filter((x) => !videos.includes(x));
    if (videos.length) setGuide({
      name: videos.length === 1 ? titleOf(videos[0].name).replace(/^(VID|video|MOV)[-_ ]?[\d-_ ]*$/i, "") : "",
      note: `الفيديو لا يُرفع هنا مباشرة. ارفعه في Drive بهذه الخطوات ثمّ ألصق رابطه.${rest.length ? " وباقي ملفّاتك تُرفع الآن." : ""}`,
    });
    if (rest.length) enqueue(roomId, rest);
  };
  const addDrive = async (d: { driveId: string; name: string }) => {
    if (!user) return;
    try { await addRoomFile(roomId, { uploaderId: user.uid, uploaderName: user.displayName || "أستاذ", name: d.name, driveId: d.driveId }); }
    catch (e) { throw new Error(errorText(e, "لم يُضف الفيديو. أعد المحاولة.")); }
    setGuide(null);
    toast.success(isOwner ? "أُضيف الفيديو. اضغط عليه ليظهر أمام القسم." : "أُضيف الفيديو إلى ملفّات القسم.");
  };
  const del = async (f: RoomFile) => {
    if (!(await bzConfirm({ title: "حذف الملفّ؟", body: `«${f.name}» يختفي عند الجميع.`, confirmLabel: "حذف", danger: true }))) return;
    try { await deleteRoomFile(roomId, f); if (sel === f.id) open(null); } catch (e) { toast.error(errorText(e, "لم يُحذف الملفّ. أعد المحاولة.")); }
  };

  /* رفع ملفّاً واحداً والقائمة مفتوحة: يظهر أمامه وأمام القسم مباشرة */
  const alone = useRef<{ name: string; had: Set<string> } | null>(null);
  const pick = (f: File[]) => {
    alone.current = isOwner && f.length === 1 && !sel && !mine.length ? { name: f[0].name, had: new Set(files?.map((k) => k.id)) } : null;
    add(f);
  };
  useEffect(() => {
    const a = alone.current;
    const fresh = a && files?.find((f) => !a.had.has(f.id) && f.uploaderId === uid);
    if (!fresh) return;
    alone.current = null;
    if (!sel && kindOf(fresh).view !== "doc") open(fresh.id);
  }, [files]); // eslint-disable-line react-hooks/exhaustive-deps

  const file = files?.find((f) => f.id === sel) ?? null;
  const onWall = !isOwner && !file && shown ? files?.find((f) => f.id === shown) : undefined;
  const empty = files?.length === 0 && !mine.length;

  return (
    <div
      className="bz-rf" data-open={file || guide ? "" : undefined} data-drag={drag || undefined}
      onDragOver={canAdd ? (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } } : undefined}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false); }}
      onDrop={canAdd ? (e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) pick([...e.dataTransfer.files]); } : undefined}
    >
      <div className="bz-rf-in">
        <section className="bz-rf-list" aria-label="ملفّات القسم">
          {canAdd && (empty ? (
            <Pick onFiles={pick} className="bz-rf-drop">
              <span className="bz-rf-ic"><Glyph name="plus" size={30} /></span>
              <strong>اختر ملفّات من جهازك</strong>
              <span>PDF، صور، Word، PowerPoint أو صوت. حتّى 50 ميغابايت للملفّ.</span>
            </Pick>
          ) : <Pick onFiles={pick} className="bz-rf-btn bz-rf-add"><Glyph name="plus" />إضافة ملفّات</Pick>)}

          {onWall && <button type="button" className="bz-rf-now" onClick={() => setSel(onWall.id)}><Glyph name="eye" /><span><small>الأستاذ يعرض الآن</small><strong dir="auto">{titleOf(onWall.name)}</strong></span></button>}
          {isOwner && !empty && files !== null && <p className="bz-rf-tip">اضغط على ملفّ ليظهر أمام القسم كلّه، وتؤشّر وتكتب فوقه.</p>}

          {mine.map((u) => (
            <div key={u.key} className="bz-rf-row" data-s={u.state}>
              <span className="bz-rf-ic" data-v={kindOf(u.file).view}><Glyph name={ICON[kindOf(u.file).view]} /></span>
              <div>
                <strong dir="auto">{u.file.name}</strong>
                {u.state === "bad" ? <small role="alert">{u.why}</small> : <>
                  <small>{u.state === "wait" ? "ينتظر دوره" : u.pct >= 100 ? "نكمل الإضافة…" : `${u.pct}% من ${sizeText(u.file.size)}`}</small>
                  <i className="bz-rf-bar" role="progressbar" aria-label={`رفع ${u.file.name}`} aria-valuenow={u.pct} aria-valuemin={0} aria-valuemax={100}><b style={{ width: `${u.pct}%` }} /></i>
                </>}
              </div>
              <button type="button" className="bz-rf-x" onClick={() => cancel(u)} aria-label={`إلغاء رفع ${u.file.name}`}><Glyph name="x" size={18} /></button>
              {u.state === "bad" && !u.final && <button type="button" className="bz-rf-btn" onClick={() => retry(u.key)}>إعادة</button>}
            </div>
          ))}

          {files === null ? <div className="bz-rf-msg"><i className="bz-rf-spin" /></div> : files.map((f) => {
            const k = kindOf(f);
            return (
              <div key={f.id} className="bz-rf-row" data-on={f.id === sel || undefined}>
                <button type="button" className="bz-rf-open" onClick={() => open(f.id)}>
                  <span className="bz-rf-ic" data-v={k.view}><Glyph name={ICON[k.view]} /></span>
                  <span><strong dir="auto">{titleOf(f.name)}</strong><small>{[f.driveId ? "Drive" : k.tag, f.size && sizeText(f.size), f.uploaderName].filter(Boolean).join("، ")}</small></span>
                </button>
                {(isOwner || (canAdd && f.uploaderId === uid)) && <button type="button" className="bz-rf-x" onClick={() => void del(f)} aria-label={`حذف ${f.name}`}><Glyph name="trash" size={19} /></button>}
              </div>
            );
          })}
          {empty && !canAdd && <div className="bz-rf-msg"><span className="bz-rf-ic"><Glyph name="file" size={30} /></span><p>لا ملفّات بعد. حين يضيف الأستاذ درساً أو تمارين تجدها هنا.</p></div>}
          {canAdd && <button type="button" className="bz-rf-video" onClick={() => setGuide({})}><DriveMark className="bz-rf-drive" /><span><strong>عندك فيديو؟</strong><small>أضفه من Google Drive برابط</small></span></button>}
        </section>
        {guide && !file && <section className="bz-rf-side bz-rf-guide"><DriveGuide {...guide} askName cta="أضفه إلى القسم" busyText="نفحص الرابط…" onAdd={addDrive} onClose={() => setGuide(null)} /></section>}
        {file && <section className="bz-rf-side"><Preview key={file.id} file={file} roomId={roomId} isOwner={isOwner} onClose={() => open(null)} /></section>}
      </div>
      {drag && <div className="bz-rf-dropping" aria-hidden="true">أفلت الملفّات هنا</div>}
    </div>
  );
}
