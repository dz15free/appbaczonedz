"use client";

import { onChildAdded, onChildChanged, onChildRemoved, onValue, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import type { RoomFile } from "@/features/rooms/rooms";
import { RecError, recApi } from "@/features/rooms/recording/client";
import { micStream } from "@/features/rooms/recording/mic-source";
import { packSegment, type RecEvent } from "@/features/rooms/recording/format";

/* ════════════════════════════════════════════════════════════
   مسجّل الحصّة، في جهاز الأستاذ وحده

   يُسجَّل: صوت ميكروفونه هو، وما يتغيّر على السبورة وفي الملفّ المعروض.
   لا يُسجَّل: صوت التلاميذ، الدردشة، الأسئلة، الأسماء، والفيديوهات.

   مقطع كلّ دقيقتين: يُحفظ في الجهاز أوّلاً ثمّ يُرفع، فإن انقطع الإنترنت أو
   أُغلقت الصفحة رُفع ما بقي عند العودة إلى القسم.
   ════════════════════════════════════════════════════════════ */

const SEG_MS = 120_000;
const BITS = 40_000;
/** تعديلات متلاحقة للشيء نفسه (سحب، مؤشّر): آخرها في هذه المدّة يكفي */
const SAME_MS = 200;
const DRAFT_MS = 15_000;
export const MAX_REC_MS = 4 * 3600_000;

export interface RecState { phase: "idle" | "starting" | "on" | "saving"; recId: string; roomId: string; since: number; before: number; waiting: number; error: string }
const IDLE: RecState = { phase: "idle", recId: "", roomId: "", since: 0, before: 0, waiting: 0, error: "" };
let state = IDLE;
const subs = new Set<() => void>();
const say = (p: Partial<RecState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const recState = () => state;
export const idleState = () => IDLE;
export const onRecState = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export function recMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  /* AAC أوّلاً: يعمل على كلّ هاتف، ومنه iPhone القديم */
  for (const m of ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

/* ── ما لم يُرفع بعد، في الجهاز ── */
interface Kept { id: string; uid: string; roomId: string; recId: string; i: number; ms: number; blob: Blob }
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise((ok, no) => {
  const q = indexedDB.open("bz-recordings", 1);
  q.onupgradeneeded = () => q.result.createObjectStore("seg", { keyPath: "id" });
  q.onsuccess = () => ok(q.result);
  q.onerror = () => { dbp = null; no(q.error); };
}));
async function idb<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const d = await db();
    return await new Promise<T>((ok, no) => { const q = f(d.transaction("seg", mode).objectStore("seg")); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  } catch { return null; }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** رفضٌ لا تنفع معه الإعادة */
const final = (e: unknown) => e instanceof RecError && [400, 403, 404, 410, 413, 507].includes(e.status);

async function send(k: Kept) {
  const { url } = await recApi<{ url?: string }>("part", { roomId: k.roomId, recId: k.recId, i: k.i, size: k.blob.size, ms: k.ms });
  if (url) {
    const r = await fetch(url, { method: "PUT", body: k.blob });
    if (!r.ok) throw new Error(`put ${r.status}`);
    await recApi("part-done", { roomId: k.roomId, recId: k.recId, i: k.i });
  }
}

const queue: Kept[] = [];
let pump: Promise<void> | null = null;
let lost = "";
function push(k: Kept) {
  queue.push(k); say({ waiting: queue.length });
  pump ??= (async () => {
    for (let n = 0; queue.length; ) {
      const k = queue[0];
      try { await send(k); n = 0; } catch (e) {
        if (!final(e)) { await wait(Math.min(20_000, 1500 * 2 ** n++)); continue; }
        lost = (e as Error).message;
        if ((e as RecError).status === 413 || (e as RecError).status === 507) void stopRecording(lost);
      }
      queue.shift();
      void idb("readwrite", (s) => s.delete(k.id));
      say({ waiting: queue.length });
    }
    pump = null;
  })();
}

/** عند العودة إلى القسم: ما بقي في الجهاز من حصّة سابقة */
export async function flushKept(uid: string, roomId: string) {
  const all = ((await idb("readonly", (s) => s.getAll() as IDBRequest<Kept[]>)) ?? []).filter((k) => k.uid === uid && k.roomId === roomId && !queue.some((q) => q.id === k.id));
  all.sort((a, b) => a.i - b.i).forEach(push);
  return all.length;
}

/* ── نسخة صغيرة ممّا على الجدار، ومنها أوّل كلّ مقطع ── */
type Tree = Record<string, unknown>;
class Wall {
  tree: Tree = {};
  onEvent: ((p: string, v: unknown) => void) | null = null;
  private offs: (() => void)[] = [];
  private pageOff: (() => void) | null = null;
  private fileOff: (() => void) | null = null;
  private inkOff: (() => void) | null = null;
  private file = "";

  constructor(private roomId: string) {
    const live = (p: string, f?: (v: unknown) => void) => this.offs.push(this.value(p, f));
    live("activeTool"); live("stage");
    live("whiteboard/meta", (v) => this.page(Number((v as { activePage?: number } | null)?.activePage) || 0));
    live("activeFile", (v) => this.showFile(typeof v === "string" ? v : ""));
  }

  private emit(path: string, v: unknown) {
    const p = path.split("/"), last = p.pop()!;
    let n = this.tree;
    for (const k of p) { if (typeof n[k] !== "object" || n[k] === null) n[k] = {}; n = n[k] as Tree; }
    if (v === null || v === undefined) { if (!(last in n)) return; delete n[last]; } else n[last] = v;
    this.onEvent?.(path, v ?? null);
  }
  private on(q: ReturnType<typeof onValue>): () => void { return () => { if (typeof q === "function") q(); }; }
  private value(path: string, f?: (v: unknown) => void) {
    return this.on(onValue(ref(rtdb, `roomLive/${this.roomId}/${path}`), (s) => { this.emit(path, s.val()); f?.(s.val()); }, () => {}));
  }
  /** أبناء عقدة واحداً واحداً: لا تُعاد السبورة كلّها مع كلّ خطّ */
  private kids(path: string) {
    const r = ref(rtdb, `roomLive/${this.roomId}/${path}`);
    /* من كتب ماذا لا يدخل التسجيل */
    const put = (s: { key: string | null; val(): unknown }) => { const v = s.val(); this.emit(`${path}/${s.key}`, v && typeof v === "object" && "uid" in v ? { ...v, uid: "" } : v); };
    const offs = [onChildAdded(r, put, () => {}), onChildChanged(r, put, () => {}), onChildRemoved(r, (s) => this.emit(`${path}/${s.key}`, null), () => {})].map((q) => this.on(q));
    return () => offs.forEach((f) => f());
  }
  private shown = -1;
  private page(n: number) {
    if (n === this.shown) return;
    this.pageOff?.();
    if (this.shown >= 0) this.emit(`whiteboard/pages/${this.shown}`, null);
    this.shown = n;
    this.pageOff = this.kids(`whiteboard/pages/${n}/strokes`);
  }
  private showFile(id: string) {
    if (id === this.file) return;
    this.fileOff?.(); this.inkOff?.(); this.fileOff = this.inkOff = null;
    if (this.file) this.emit(`pdfSync/${this.file}`, null);
    this.file = id;
    if (!id) { this.emit("recFile", null); return; }
    const base = `pdfSync/${id}`;
    let page = 0;
    const a = this.on(onValue(ref(rtdb, `rooms/${this.roomId}/files/${id}`), (s) => {
      const f = s.val() as Omit<RoomFile, "id"> | null;
      if (f) this.emit("recFile", { id, name: f.name, ...(f.r2 ? { r2: true } : {}), ...(f.driveId ? { driveId: f.driveId } : {}), ...(f.attachmentId ? { attachmentId: f.attachmentId } : {}) });
    }, () => {}));
    const b = this.value(`${base}/ptr`);
    const c = this.value(`${base}/v`, (v) => {
      const p = Number((v as { p?: number } | null)?.p) || 1;
      if (p === page) return;
      this.inkOff?.();
      if (page) this.emit(`${base}/ink/${page}`, null);
      page = p;
      this.inkOff = this.kids(`${base}/ink/${p}`);
    });
    this.fileOff = () => { a(); b(); c(); };
  }
  close() { this.onEvent = null; this.offs.forEach((f) => f()); this.pageOff?.(); this.fileOff?.(); this.inkOff?.(); }
}

/* ── التسجيل ── */
interface Seg { i: number; t0: number; key: string; ev: RecEvent[]; last: Map<string, number>; r: MediaRecorder; chunks: Blob[]; saved: number }

class Session {
  private cx: AudioContext;
  private out: MediaStreamAudioDestinationNode;
  private quiet: ConstantSourceNode;
  private src: { track: MediaStreamTrack; node: MediaStreamAudioSourceNode } | null = null;
  private wall: Wall;
  private seg: Seg | null = null;
  private tick: ReturnType<typeof setInterval>;
  private done = 0;
  private closing: Promise<void>[] = [];
  private wake = () => { if (this.cx.state !== "running") void this.cx.resume().catch(() => {}); };

  constructor(private uid: string, private roomId: string, readonly recId: string, private next: number, before: number, private mime: string) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.cx = new AC();
    this.out = this.cx.createMediaStreamDestination();
    this.out.channelCount = 1;
    /* الميكروفون المغلق صمت لا توقّف: الشريط يبقى متّصلاً */
    this.quiet = this.cx.createConstantSource();
    this.quiet.offset.value = 0;
    this.quiet.connect(this.out); this.quiet.start();
    this.done = before;
    this.wall = new Wall(roomId);
    this.wall.onEvent = (p, v) => this.event(p, v);
    document.addEventListener("pointerdown", this.wake, true);
    document.addEventListener("visibilitychange", this.wake);
    this.wake();
    this.tick = setInterval(() => this.beat(), 500);
  }

  private beat() {
    const track = micStream()?.getAudioTracks().find((t) => t.readyState === "live") ?? null;
    if (track !== (this.src?.track ?? null)) {
      this.src?.node.disconnect();
      this.src = null;
      if (track) { const node = this.cx.createMediaStreamSource(new MediaStream([track])); node.connect(this.out); this.src = { track, node }; }
    }
    if (this.cx.state !== "running") return;
    if (!this.seg) { this.open(); say({ phase: "on", since: Date.now(), before: this.done }); return; }
    const long = (this.cx.currentTime - this.seg.t0) * 1000;
    if (this.done + long > MAX_REC_MS) { void stopRecording("بلغ التسجيل أربع ساعات، وهي أقصى مدّة."); return; }
    if (long >= SEG_MS) { const old = this.seg; this.open(); this.shut(old); return; }
    if (long - this.seg.saved >= DRAFT_MS && this.seg.chunks.length) { this.seg.saved = long; void this.draft(this.seg, Math.round(long)); }
  }

  private pack(s: Seg, ms: number) { return packSegment({ v: 1, mime: s.r.mimeType || this.mime, ms, key: JSON.parse(s.key), ev: s.ev }, new Blob(s.chunks)); }
  private kept(s: Seg, ms: number, blob: Blob): Kept { return { id: `${this.recId}/${s.i}`, uid: this.uid, roomId: this.roomId, recId: this.recId, i: s.i, ms, blob }; }

  /** نسخة من المقطع الجاري في الجهاز: إن أُغلقت الصفحة فجأة لا يضيع إلّا آخر ثوانٍ. المقطع الكامل يحلّ محلّها */
  private async draft(s: Seg, ms: number) {
    const blob = await this.pack(s, ms).catch(() => null);
    if (blob && this.seg === s) await idb("readwrite", (st) => st.put(this.kept(s, ms, blob)));
  }

  private open() {
    const r = new MediaRecorder(this.out.stream, { mimeType: this.mime, audioBitsPerSecond: BITS });
    const seg: Seg = { i: this.next++, t0: this.cx.currentTime, key: JSON.stringify(this.wall.tree), ev: [], last: new Map(), r, chunks: [], saved: 0 };
    r.ondataavailable = (e) => { if (e.data.size) seg.chunks.push(e.data); };
    r.start(5000);
    this.seg = seg;
  }

  private event(p: string, v: unknown) {
    const s = this.seg;
    if (!s) return;
    const t = Math.max(0, Math.round((this.cx.currentTime - s.t0) * 1000)), had = s.last.get(p);
    /* آخر تغيير للمسار نفسه قبل لحظة: يحلّ محلّه، ما لم يقع بعده شيء في مسار يحتويه */
    if (had !== undefined && v !== null && s.ev[had][2] !== null && t - s.ev[had][0] < SAME_MS) { s.ev[had][2] = v; return; }
    s.last.set(p, s.ev.length);
    s.ev.push([t, p, v]);
    if (v === null) for (const k of s.last.keys()) if (k.startsWith(`${p}/`)) s.last.delete(k);
  }

  private shut(s: Seg) {
    const ms = Math.round((this.cx.currentTime - s.t0) * 1000);
    this.done += ms;
    this.closing.push(new Promise<void>((ok) => {
      const end = async () => {
        try {
          if (s.chunks.length && ms > 400) {
            const k = this.kept(s, ms, await this.pack(s, ms));
            await idb("readwrite", (st) => st.put(k));
            push(k);
          }
        } finally { ok(); }
      };
      s.r.onstop = () => void end();
      if (s.r.state === "inactive") void end(); else s.r.stop();
    }));
  }

  async stop() {
    clearInterval(this.tick);
    document.removeEventListener("pointerdown", this.wake, true);
    document.removeEventListener("visibilitychange", this.wake);
    if (this.seg) { this.shut(this.seg); this.seg = null; }
    this.wall.close();
    await Promise.all(this.closing);
    this.src?.node.disconnect();
    try { this.quiet.stop(); } catch { /* توقّف من قبل */ }
    void this.cx.close().catch(() => {});
    return this.done;
  }
}

let session: Session | null = null;
const KEY = (roomId: string) => `bz-rec-${roomId}`;
const keep = (roomId: string, id: string | null) => { try { if (id) localStorage.setItem(KEY(roomId), id); else localStorage.removeItem(KEY(roomId)); } catch { /* وضع خاصّ */ } };
const hold = (e: BeforeUnloadEvent) => { e.preventDefault(); };

/** يبدأ تسجيلاً، أو يكمل تسجيلاً قطعه تحديث الصفحة. يُنادى من ضغطة زرّ */
export async function startRecording(uid: string, roomId: string, again?: string): Promise<string> {
  if (state.phase !== "idle") return state.recId;
  const mime = recMime();
  if (!mime) throw new Error("هذا المتصفّح لا يدعم التسجيل. جرّب Chrome أو تطبيق BacZone بعد تحديثه.");
  lost = "";
  say({ ...IDLE, phase: "starting", roomId });
  try {
    const r = await recApi<{ recId: string; next: number; ms: number }>("begin", { roomId, ...(again ? { recId: again } : {}) });
    const kept = queue.filter((k) => k.recId === r.recId);
    session = new Session(uid, roomId, r.recId, Math.max(r.next, ...kept.map((k) => k.i + 1)), r.ms + kept.reduce((a, k) => a + k.ms, 0), mime);
    keep(roomId, r.recId);
    window.addEventListener("beforeunload", hold);
    say({ recId: r.recId, since: Date.now(), before: r.ms });
    return r.recId;
  } catch (e) { if (again) keep(roomId, null); say(IDLE); throw e; }
}

/** تسجيل كان جارياً في هذا الجهاز قبل تحديث الصفحة */
export function cutRecording(roomId: string): string | null { try { return state.phase === "idle" ? localStorage.getItem(KEY(roomId)) : null; } catch { return null; } }

let stopping: Promise<{ recId: string; ms: number; error: string }> | null = null;
export function stopRecording(why = ""): Promise<{ recId: string; ms: number; error: string }> {
  return (stopping ??= (async () => {
    const s = session, { roomId, recId } = state;
    session = null;
    if (!s) return { recId, ms: 0, error: why };
    say({ phase: "saving" });
    const ms = await s.stop();
    /* الرفع يُكمل وحده؛ ننتظره قليلاً ليظهر التسجيل كاملاً في القائمة */
    await Promise.race([pump ?? Promise.resolve(), wait(45_000)]);
    await recApi("end", { roomId, recId }).catch(() => {});
    keep(roomId, null);
    window.removeEventListener("beforeunload", hold);
    say({ ...IDLE, waiting: queue.length, error: why || lost });
    return { recId, ms, error: why || lost };
  })().finally(() => { stopping = null; }));
}
