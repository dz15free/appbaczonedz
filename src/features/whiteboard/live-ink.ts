"use client";

import { onDisconnect, ref, remove, set, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { type InkPoint, inkDist, inkHead, inkLength, packInk, tidy, unpackInk } from "@/features/whiteboard/ink";

/* ════════════════════════════════════════════════════════════
   الكتابة وهي تُكتب، ومؤشّر الأستاذ

   كان التلميذ يرى الخطّ بعد أن يرفع الأستاذ قلمه. الآن تصل القطع كلّ عُشر
   ثانية ونيّف إلى `whiteboard/ink/<من يكتب>`، وتُعرض ملساء على طبقة فوق
   السبورة. وعند رفع القلم تُحفظ الرسمة كاملة وتُمحى قطعها في كتابة واحدة:
   لا يبقى في القاعدة شيء زائد، والتسجيل يحفظ الرسمة وحدها كما كان.
   المؤشّر يمرّ من الباب نفسه ولا يُحفظ أبداً.
   ════════════════════════════════════════════════════════════ */

const BEAT = 140;
const TRAIL = 1100;
const TAB = Math.random().toString(36).slice(2, 8);

export interface InkShape { id: string; uid: string; kind: string; color: string; size: number; points: InkPoint[]; f?: 1 }
interface Wire { t?: string; id?: string; p?: number; k?: string; c?: string; s?: number; a?: Record<string, string> | string[]; l?: 1; n?: number; q?: string }

/* ── من يكتب ── */
export class InkSender {
  private path: string;
  private wait: InkPoint[] = [];
  private part = 0;
  private sent = false;
  private at = 0;
  private timer = 0;
  private tail = 0;
  private armed = false;
  private seq = 0;
  private head: Wire | null = null;

  constructor(roomId: string, private uid: string) { this.path = `roomLive/${roomId}/whiteboard/ink/${uid}`; }

  private node(sub = "") { return ref(rtdb, this.path + sub); }
  private arm() {
    if (this.armed) return;
    this.armed = true;
    /* انقطع وهو يكتب: لا يبقى نصف خطّ معلّقاً عند التلاميذ */
    void onDisconnect(this.node()).remove().catch(() => { this.armed = false; });
  }

  begin(s: InkShape, page: number) {
    this.stop();
    this.head = { t: TAB, id: s.id, p: page, k: s.kind, c: s.color, s: s.size };
    this.wait = [...s.points]; this.part = 0; this.sent = false; this.at = Date.now();
  }
  laser(page: number, p: InkPoint) {
    if (!this.head?.l) { this.stop(); this.head = { t: TAB, l: 1, p: page }; this.wait = []; this.at = 0; }
    this.add(p);
  }
  add(p: InkPoint) {
    if (!this.head) return;
    this.wait.push(p);
    if (!this.timer) this.timer = window.setTimeout(() => this.flush(), Math.max(0, BEAT - (Date.now() - this.at)));
  }
  private flush() {
    this.timer = 0;
    const h = this.head;
    if (!h || !this.wait.length) return;
    const q = packInk(this.wait);
    this.wait = [];
    this.at = Date.now();
    this.arm();
    const w = h.l ? set(this.node(), { ...h, n: ++this.seq, q })
      : this.sent ? update(this.node("/a"), { [this.part++]: q })
        : set(this.node(), { ...h, a: { [this.part++]: q } });
    this.sent = true;
    void w.catch(() => {});
  }
  private stop() {
    if (this.timer) window.clearTimeout(this.timer);
    if (this.tail) window.clearTimeout(this.tail);
    this.timer = this.tail = 0;
    this.head = null;
  }
  /** انتهت الرسمة: ما يُمحى معها، في الكتابة نفسها */
  end(): Record<string, null> {
    const had = this.sent;
    this.stop();
    this.sent = false;
    return had ? { [`ink/${this.uid}`]: null } : {};
  }
  laserEnd() {
    if (!this.head?.l) return;
    this.flush();
    this.stop();
    this.tail = window.setTimeout(() => this.cancel(), TRAIL);
  }
  cancel() {
    const had = this.sent;
    this.stop();
    this.sent = false;
    if (had) void remove(this.node()).catch(() => {});
  }
}

/* ── من يشاهد ── */
interface Line { uid: string; shape: InkShape; page: number; parts: number; shown: number; total: number; rate: number; gone: number; last?: InkShape }
interface Ray { pts: { x: number; y: number; t: number }[]; n: number }

export class InkStage {
  private lines = new Map<string, Line>();
  private rays = new Map<string, Ray>();
  private raf = 0;
  private then = 0;
  private dirty = false;
  page = 0;
  muted = false;

  constructor(
    private canvas: () => HTMLCanvasElement | null,
    private draw: (s: InkShape, ctx: CanvasRenderingContext2D) => void,
    /** اكتمل ظهور رسمة: تنزل إلى السبورة نفسها */
    private done: (s: InkShape) => void,
  ) {}

  private wake() { if (!this.raf) { this.then = performance.now(); this.raf = requestAnimationFrame(this.tick); } }

  /** ما وصل من قطع الآخرين */
  feed(val: Record<string, Wire> | null) {
    const all = val ?? {};
    for (const [uid, w] of Object.entries(all)) {
      if (!w || w.t === TAB || w.p !== this.page) continue;
      if (w.l) {
        const r = this.rays.get(uid) ?? { pts: [], n: 0 };
        if (w.n === r.n || !w.q) continue;
        r.n = w.n ?? 0;
        const got = unpackInk(w.q), now = performance.now(), from = Math.max(now, r.pts[r.pts.length - 1]?.t ?? 0);
        got.forEach((p, i) => r.pts.push({ ...p, t: from + (BEAT * (i + 1)) / got.length }));
        this.rays.set(uid, r);
        this.wake();
        continue;
      }
      if (!w.id) continue;
      const parts = Array.isArray(w.a) ? w.a.map((v, i) => [i, v] as const) : Object.entries(w.a ?? {}).map(([k, v]) => [Number(k), v] as const);
      let l = this.lines.get(uid);
      if (!l || l.shape.id !== w.id) {
        if (l?.last) this.done(l.last);
        l = { uid, shape: { id: w.id, uid, kind: w.k ?? "pen", color: w.c ?? "#111827", size: w.s ?? 4, points: [], f: 1 }, page: this.page, parts: 0, shown: 0, total: 0, rate: 0, gone: 0 };
        this.lines.set(uid, l);
      }
      if (l.last) continue;
      const fresh = parts.filter(([k, v]) => k >= l!.parts && v).sort((a, b) => a[0] - b[0]);
      if (!fresh.length) continue;
      for (const [k, v] of fresh) { l.shape.points.push(...unpackInk(v)); l.parts = k + 1; }
      l.total = inkLength(l.shape.points);
      l.rate = (l.total - l.shown) / (BEAT * 1.15);
      this.wake();
    }
    for (const [uid, l] of this.lines) if (!all[uid] && !l.last && !l.gone) { l.gone = performance.now(); this.wake(); }
  }

  /** رسمة كاملة وصلت من غيري. صحيح = الطبقة تُكمل إظهارها ثمّ تسلّمها */
  settle(s: InkShape): boolean {
    const l = this.lines.get(s.uid);
    const same = l && l.shape.id === s.id;
    if (l && !same) { this.lines.delete(s.uid); if (l.last) this.done(l.last); this.dirty = true; this.wake(); }
    if (this.muted || document.hidden || !s.f || s.points.length < 2) { if (same) { this.lines.delete(s.uid); this.dirty = true; this.wake(); } return false; }
    const total = inkLength(s.points);
    const shown = same ? Math.min(l.shown, total) : 0;
    this.lines.set(s.uid, {
      uid: s.uid, shape: s, last: s, page: this.page, parts: 0, shown, total, gone: 0,
      rate: Math.max(0.01, (total - shown) / Math.min(320, 110 + (total - shown) * 0.5)),
    });
    this.wake();
    return true;
  }

  /** مؤشّري أنا: بلا انتظار */
  myRay(p: InkPoint) {
    const r = this.rays.get(TAB) ?? { pts: [], n: 0 };
    r.pts.push({ ...p, t: performance.now() });
    this.rays.set(TAB, r);
    this.wake();
  }

  clear() {
    this.lines.clear();
    this.rays.clear();
    this.dirty = true;
    this.wake();
  }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.lines.clear(); this.rays.clear(); }

  private tick = (now: number) => {
    this.raf = 0;
    const c = this.canvas(), ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dt = Math.min(200, Math.max(0, now - this.then));
    this.then = now;
    ctx.clearRect(0, 0, c.width, c.height);
    this.dirty = false;
    for (const [uid, l] of this.lines) {
      l.shown = Math.min(l.total, l.shown + l.rate * dt);
      if (l.last && l.shown >= l.total - 0.01) { this.lines.delete(uid); this.done(l.last); continue; }
      if (l.gone && now - l.gone > 500) { this.lines.delete(uid); continue; }
      if (this.muted || !l.shape.points.length) continue;
      const head = inkHead(l.shape.points, Math.max(0.6, l.shown));
      this.draw({ ...l.shape, points: l.last ? head : tidy(head) }, ctx);
    }
    for (const [k, r] of this.rays) {
      while (r.pts.length && now - r.pts[0].t > TRAIL) r.pts.shift();
      if (!r.pts.length) { this.rays.delete(k); continue; }
      if (!this.muted) this.ray(ctx, r.pts.filter((p) => p.t <= now), now);
    }
    if (this.lines.size || this.rays.size || this.dirty) this.raf = requestAnimationFrame(this.tick);
  };

  private ray(ctx: CanvasRenderingContext2D, pts: Ray["pts"], now: number) {
    if (!pts.length) return;
    const w = ctx.canvas.width, h = ctx.canvas.height, u = w / 1100;
    ctx.save();
    ctx.lineCap = "butt";
    for (const [col, th] of [["255,90,79", 11], ["255,236,232", 4]] as const) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], life = 1 - (now - b.t) / TRAIL;
        if (inkDist(a, b) > 260) continue;
        ctx.strokeStyle = `rgba(${col},${(life * life * 0.9).toFixed(3)})`;
        ctx.lineWidth = th * u * (0.35 + 0.65 * life);
        ctx.beginPath(); ctx.moveTo(a.x * w, a.y * h); ctx.lineTo(b.x * w, b.y * h); ctx.stroke();
      }
    }
    const e = pts[pts.length - 1], life = Math.max(0, 1 - Math.max(0, now - e.t - TRAIL * 0.35) / (TRAIL * 0.65));
    const g = ctx.createRadialGradient(e.x * w, e.y * h, 0, e.x * w, e.y * h, 24 * u);
    g.addColorStop(0, `rgba(255,110,96,${0.75 * life})`); g.addColorStop(1, "rgba(255,90,79,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(e.x * w, e.y * h, 24 * u, 0, 7); ctx.fill();
    ctx.fillStyle = `rgba(255,245,242,${life})`;
    ctx.beginPath(); ctx.arc(e.x * w, e.y * h, 6 * u, 0, 7); ctx.fill();
    ctx.restore();
  }
}
