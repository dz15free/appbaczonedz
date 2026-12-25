"use client";

import "./doc-view.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { onValue, push, ref, remove, set, update } from "firebase/database";
import { bzConfirm } from "@/components/ui/confirm";
import { rtdb } from "@/lib/firebase/config";
import { onLive } from "@/lib/firebase/live";
import { getFullscreenHost } from "@/lib/fullscreen";
import { openDoc, type DocKind, type DocSource } from "@/features/rooms/doc-source";
import { COPY_EVENT, answersCopy } from "@/features/rooms/copy-page";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";
import { useBoss } from "@/features/rooms/use-room-roles";

/* ════════════════════════════════════════════════════════════
   عارض الورقة في القسم — صورة أو PDF أو Word

   الأستاذ يكبّر ويتحرّك ويؤشّر ويكتب فوق الورقة، والتلميذ يرى الجزء نفسه
   في اللحظة نفسها. ومن أراد أن يقرأ على مهله يتحرّك وحده، ثمّ يعود إلى
   الأستاذ بضغطة.

   ما يُرسل هو «الجزء الظاهر من الورقة» لا بكسلات: شاشة الأستاذ عريضة
   وهاتف التلميذ صغير، وكلاهما يرى التمرين نفسه.
   ════════════════════════════════════════════════════════════ */

type Tool = "move" | "point" | "pen" | "mark";
/** الجزء الظاهر، بنسبة من الورقة: صفحة، دوران، يسار، أعلى، يمين، أسفل */
interface Seen { p: number; r: number; x0: number; y0: number; x1: number; y1: number }
interface Ink { k: "pen" | "mark"; c: string; d: string }
interface Ptr { p: number; x: number; y: number }
interface Cam { s: number; x: number; y: number }

const INKS = [["#D92D3A", "أحمر"], ["#3044E0", "أزرق"], ["#12163A", "أسود"]] as const;
const MARK = "#FFC24B";
const PAD = 10;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function drawInk(cx: CanvasRenderingContext2D, k: Ink, w: number, h: number, rot: number) {
  const n = String(k.d).split(" ").map(Number);
  if (n.length < 2 || n.some(Number.isNaN)) return;
  cx.save();
  /* تُخزَّن بإحداثيات الورقة قبل الدوران، فتدور معها */
  const at = (i: number): [number, number] => {
    const x = n[i] / 1e4, y = n[i + 1] / 1e4;
    const [a, b] = rot === 90 ? [1 - y, x] : rot === 180 ? [1 - x, 1 - y] : rot === 270 ? [y, 1 - x] : [x, y];
    return [a * w, b * h];
  };
  const unit = rot % 180 ? h : w;
  cx.lineCap = "round"; cx.lineJoin = "round";
  cx.strokeStyle = /^#[0-9a-f]{6}$/i.test(k.c) ? k.c : "#D92D3A";
  cx.lineWidth = unit * (k.k === "mark" ? 0.024 : 0.0042);
  if (k.k === "mark") cx.globalAlpha = 0.42;
  cx.beginPath();
  cx.moveTo(...at(0));
  if (n.length === 2) { const [x, y] = at(0); cx.lineTo(x + 0.5, y + 0.5); }
  for (let i = 2; i + 1 < n.length; i += 2) cx.lineTo(...at(i));
  cx.stroke();
  cx.restore();
}

export function DocView({ roomId, fileId, name, view, src, isOwner, download, onBack, onCopy }: {
  roomId: string; fileId: string; name: string; view: DocKind; src: string; isOwner: boolean; download: ReactNode;
  /** بلا قائمة ملفّات خلفه (مشاهدة تسجيل): لا زرّ عودة */
  onBack?: () => void; onCopy?: (pages: { img: string }[]) => void;
}) {
  const base = `roomLive/${roomId}/pdfSync/${fileId}`;
  const boss = useBoss();
  const slot = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null), inkRef = useRef<HTMLCanvasElement>(null), dot = useRef<HTMLElement>(null);
  /* العقدة نفسها تنتقل إلى ملء الشاشة وتعود، فلا يُعاد تحميل الملفّ */
  const [host] = useState(() => { const d = document.createElement("div"); d.className = "bz-dv-host"; return d; });
  const [big, setBig] = useState(false);
  /* ملء الشاشة والخروج منه: الورقة تعود إلى عرض مكانها الجديد من نفس الموضع، لا مقصوصة */
  const refit = useRef(false);
  const [doc, setDoc] = useState<DocSource | null>(null);
  const [bad, setBad] = useState(false);
  const [again, setAgain] = useState(0);
  const [page, setPage] = useState(1);
  const [rot, setRot] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number; p: number } | null>(null);
  const [room, setRoom] = useState({ W: 0, H: 0 });
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>("move");
  const [ink, setInk] = useState<string>(INKS[0][0]);
  const [follow, setFollow] = useState(!isOwner);
  const [teacher, setTeacher] = useState<Seen | null>(null);
  const [inks, setInks] = useState<[string, Ink][]>([]);
  const [grid, setGrid] = useState(false);
  const [pct, setPct] = useState(100);
  const cam = useRef<Cam>({ s: 0, x: 0, y: 0 });
  const placed = useRef("");
  const drawn = useRef({ key: "", w: 0 });
  const live = useRef<Ink | null>(null);
  const wantEnd = useRef(false);

  const pages = doc?.pages ?? 0;
  const ratio = size ? (rot % 180 ? size.w / size.h : size.h / size.w) : 1;
  const compact = room.H > 0 && (room.H < 300 || (!isOwner && room.W < 520)) && !big;
  const now = useRef({ page, rot, ratio, room, pages, follow, w: 0 });
  now.current = { page, rot, ratio, room, pages, follow, w: size?.w ?? 0 };

  useLayoutEffect(() => {
    (big ? getFullscreenHost() : slot.current)?.appendChild(host);
    if (host.hasAttribute("data-big") !== big) refit.current = true;
    host.toggleAttribute("data-big", big);
  }, [big, host]);
  useEffect(() => () => host.remove(), [host]);
  useEffect(() => {
    if (!big) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setBig(false); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [big]);

  /* ── الملفّ ── */
  useEffect(() => {
    let off = false, got: DocSource | null = null;
    setDoc(null); setBad(false); setReady(false); setSize(null);
    openDoc(view, src).then((d) => { got = d; if (off) d.close(); else setDoc(d); }).catch(() => { if (!off) setBad(true); });
    return () => { off = true; got?.close(); };
  }, [view, src, again]);
  useEffect(() => {
    if (!doc) return;
    let off = false;
    const p = clamp(page, 1, doc.pages);
    doc.size(p).then((z) => { if (!off) setSize({ ...z, p }); }).catch(() => { if (!off) setBad(true); });
    return () => { off = true; };
  }, [doc, page]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setRoom({ W: el.clientWidth, H: el.clientHeight });
    const o = new ResizeObserver(read);
    o.observe(el); read();
    return () => o.disconnect();
  }, []);

  /* ── الرسم ── */
  const paint = useCallback(() => {
    const c = cam.current, el = sheet.current, { ratio: q } = now.current;
    if (!el || !c.s) return;
    el.style.width = `${c.s}px`; el.style.height = `${c.s * q}px`;
    el.style.transform = `translate(${c.x}px, ${c.y}px)`;
    if (now.current.w) el.style.setProperty("--k", String(c.s / now.current.w));
  }, []);
  /** يوضح الورقة بعد التكبير: يُعاد رسمها حين يهدأ */
  const sharpen = useRef<number | undefined>(undefined);
  const render = useCallback((wait: number) => {
    window.clearTimeout(sharpen.current);
    sharpen.current = window.setTimeout(async () => {
      const { page: p, rot: r } = now.current, el = paper.current;
      if (!doc || !el || !cam.current.s) return;
      const key = `${p}|${r}`, side = r % 180 ? cam.current.s * now.current.ratio : cam.current.s;
      const want = Math.round(clamp(side * Math.min(window.devicePixelRatio || 1, 2), 500, 2400));
      if (drawn.current.key === key && (doc.text || drawn.current.w >= want * 0.86)) return;
      try {
        const c = await doc.draw(p, want);
        if (now.current.page !== p || now.current.rot !== r) return;
        let out = c;
        if (r && c instanceof HTMLCanvasElement) {
          const o = (out = document.createElement("canvas"));
          o.width = r % 180 ? c.height : c.width; o.height = r % 180 ? c.width : c.height;
          const cx = o.getContext("2d")!;
          cx.translate(o.width / 2, o.height / 2); cx.rotate((r * Math.PI) / 180);
          cx.drawImage(c, -c.width / 2, -c.height / 2);
        }
        if (!doc.text) out.setAttribute("role", "img");
        out.setAttribute("aria-label", now.current.pages > 1 ? `${name}، صفحة ${p}` : name);
        el.replaceChildren(out);
        drawn.current = { key, w: want };
        setReady(true);
      } catch { if (!drawn.current.key) setBad(true); }
    }, wait);
  }, [doc, name]);
  useEffect(() => () => window.clearTimeout(sharpen.current), []);

  /* ── الإرسال: الأستاذ وحده ── */
  const sent = useRef<{ t: number; id?: number }>({ t: 0 });
  const tell = useCallback(() => {
    if (!isOwner) return;
    const go = () => {
      sent.current = { t: Date.now() };
      const { page: p, rot: r, ratio: q, room: { W, H } } = now.current, c = cam.current;
      if (!c.s || !W) return;
      const h = c.s * q;
      void update(ref(rtdb, base), { page: p, v: { p, r, x0: r4(clamp(-c.x / c.s, 0, 1)), y0: r4(clamp(-c.y / h, 0, 1)), x1: r4(clamp((W - c.x) / c.s, 0, 1)), y1: r4(clamp((H - c.y) / h, 0, 1)) } }).catch(() => {});
    };
    window.clearTimeout(sent.current.id);
    const left = 140 - (Date.now() - sent.current.t);
    if (left <= 0) go(); else sent.current.id = window.setTimeout(go, left);
  }, [base, isOwner]);

  /** يضع الورقة: لا تخرج من الشاشة، وما صغر عنها يتوسّط */
  const put = useCallback((c: Cam, byHand = true) => {
    const { room: { W, H }, ratio: q } = now.current;
    if (!W) return;
    const all = Math.min(W - PAD * 2, (H - PAD * 2) / q);
    const s = clamp(c.s, Math.min(all, W) * 0.98, Math.max(W * 6, 1600)), h = s * q;
    const x = s <= W ? (W - s) / 2 : clamp(c.x, W - s - PAD, PAD), y = h <= H ? (H - h) / 2 : clamp(c.y, H - h - PAD, PAD);
    cam.current = { s, x, y };
    paint(); render(byHand ? 180 : 60);
    setPct(Math.round((s / Math.min(W - PAD * 2, 1000)) * 100));
    if (byHand) { if (isOwner) tell(); else setFollow(false); }
  }, [isOwner, paint, render, tell]);

  const fitWidth = useCallback((end = false): Cam => {
    const { room: { W, H }, ratio: q } = now.current;
    const wide = Math.min(W - PAD * 2, 1000), tall = wide * q > H * 1.15;
    const s = tall ? wide : Math.min(W - PAD * 2, (H - PAD * 2) / q);
    return { s, x: (W - s) / 2, y: end ? -1e6 : PAD };
  }, []);

  /* موضع أوّل: عرض الورقة كاملاً، فالحرف مقروء. والتلميذ حيث الأستاذ */
  useLayoutEffect(() => {
    if (!size || !room.W || !room.H || size.p !== clamp(page, 1, Math.max(1, pages))) return;
    const key = `${page}|${rot}|${room.W}|${room.H}`;
    if (!isOwner && follow && teacher && teacher.p === page) {
      const w = Math.max(0.02, teacher.x1 - teacher.x0), h = Math.max(0.02, teacher.y1 - teacher.y0);
      const s = Math.min(room.W / w, room.H / (h * ratio));
      put({ s, x: room.W / 2 - ((teacher.x0 + teacher.x1) / 2) * s, y: teacher.y0 <= 0.001 ? PAD : room.H / 2 - ((teacher.y0 + teacher.y1) / 2) * s * ratio }, false);
      placed.current = key;
      return;
    }
    if (placed.current === key) return;
    const resized = placed.current.startsWith(`${page}|${rot}|`);
    placed.current = key;
    if (resized && cam.current.s && refit.current) {
      const c = cam.current, w = fitWidth(), top = Math.max(0, -c.y) / c.s;
      put({ ...w, y: top > 0.01 ? -top * w.s : w.y }, false);
    } else if (resized && cam.current.s) put(cam.current, false);
    else { put(fitWidth(wantEnd.current), false); wantEnd.current = false; }
    refit.current = false;
    tell();
  }, [size, room, page, pages, rot, ratio, follow, teacher, isOwner, put, fitWidth, tell]);

  /* ── الاستقبال ── */
  useEffect(() => {
    if (isOwner) {
      let off = false;
      /* الأستاذ أعاد فتح الملفّ: من حيث توقّف */
      const un = onValue(ref(rtdb, `${base}/v`), (s) => { const v = s.val() as Seen | null; if (!off && v) { setPage(v.p || 1); setRot(v.r || 0); } off = true; });
      return () => { off = true; un(); };
    }
    return onLive(`${base}/v`, (s) => {
      const v = s.val() as Seen | null;
      setTeacher(v);
      if (v && now.current.follow) { setPage(v.p || 1); setRot(v.r || 0); }
    });
  }, [base, isOwner]);
  useEffect(() => {
    if (!follow || !teacher) return;
    setPage(teacher.p || 1); setRot(teacher.r || 0);
  }, [follow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setInks([]);
    return onLive(`${base}/ink/${page}`, (s) => setInks(Object.entries((s.val() as Record<string, Ink> | null) ?? {})));
  }, [base, page]);
  useEffect(() => onLive(`${base}/ptr`, (s) => {
    const v = s.val() as Ptr | null, el = dot.current;
    if (!el) return;
    const on = !!v && v.p === now.current.page;
    el.toggleAttribute("data-on", on);
    if (on) {
      const r = now.current.rot, [x, y] = r === 90 ? [1 - v.y, v.x] : r === 180 ? [1 - v.x, 1 - v.y] : r === 270 ? [v.y, 1 - v.x] : [v.x, v.y];
      el.style.left = `${x * 100}%`; el.style.top = `${y * 100}%`;
    }
  }), [base]);
  /* المؤشّر لا يبقى معلّقاً عند التلاميذ إن أغلق الأستاذ أو بدّل الأداة */
  useEffect(() => { if (!isOwner || tool !== "point") return; return () => { void remove(ref(rtdb, `${base}/ptr`)).catch(() => {}); }; }, [base, isOwner, tool]);

  const redraw = useCallback(() => {
    const c = inkRef.current;
    if (!c) return;
    const w = Math.round(Math.min(1400, 6000 / now.current.ratio)), h = Math.round(w * now.current.ratio);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const cx = c.getContext("2d")!;
    cx.clearRect(0, 0, w, h);
    for (const [, k] of inks) drawInk(cx, k, w, h, now.current.rot);
    if (live.current) drawInk(cx, live.current, w, h, now.current.rot);
  }, [inks]);
  useEffect(redraw, [redraw, ratio, rot]);

  /* ── التنقّل ── */
  const go = useCallback((p: number, end = false) => {
    const to = clamp(p, 1, now.current.pages || 1);
    if (to === now.current.page) return;
    wantEnd.current = end;
    placed.current = "";
    if (!isOwner) setFollow(false);
    setPage(to);
  }, [isOwner]);
  const zoom = useCallback((k: number, cx?: number, cy?: number) => {
    const { room: { W, H } } = now.current, c = cam.current, px = cx ?? W / 2, py = cy ?? H / 2;
    put({ s: c.s * k, x: px - (px - c.x) * k, y: py - (py - c.y) * k });
  }, [put]);
  const fit = () => {
    const w = fitWidth(), c = cam.current;
    const { room: { H }, ratio: q } = now.current;
    /* ضغطة: عرض الورقة. وثانية: الورقة كاملة */
    put(Math.abs(c.s - w.s) < 2 ? { s: (H - PAD * 2) / q, x: 0, y: 0 } : w);
  };

  const over = useRef(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) { zoom(Math.exp(-clamp(e.deltaY, -60, 60) * 0.008), e.clientX - r.left, e.clientY - r.top); return; }
      const k = e.deltaMode === 1 ? 24 : 1, c = cam.current, y = c.y;
      put({ ...c, x: c.x - (e.shiftKey ? e.deltaY : e.deltaX) * k, y: e.shiftKey ? c.y : c.y - e.deltaY * k });
      /* بلغ آخر الورقة وما زال ينزل: الصفحة التالية */
      if (Math.abs(cam.current.y - y) < 0.5 && !e.shiftKey) { over.current += e.deltaY * k; if (Math.abs(over.current) > 220) { const d = Math.sign(over.current); over.current = 0; go(now.current.page + d, d < 0); } } else over.current = 0;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [put, zoom, go]);

  /* ── الأصابع والقلم والفأرة ── */
  const held = useRef(new Map<number, { x: number; y: number }>());
  const act = useRef<{ mode: "pan" | "ink" | "point"; at: number; x: number; y: number; far: number; pull: number; pts?: number[]; key?: string; last?: number } | null>(null);
  const tap = useRef(0);
  /** موضع الإصبع على الورقة قبل دورانها، بين 0 و1 */
  const spot = (e: { clientX: number; clientY: number }) => {
    const r = sheet.current!.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    return rot === 90 ? { x: y, y: 1 - x } : rot === 180 ? { x: 1 - x, y: 1 - y } : rot === 270 ? { x: 1 - y, y: x } : { x, y };
  };
  const shine = (e: { clientX: number; clientY: number }, force = false) => {
    const t = Date.now(), a = act.current;
    if (!force && a?.last && t - a.last < 70) return;
    if (a) a.last = t;
    const { x, y } = spot(e);
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    void set(ref(rtdb, `${base}/ptr`), { p: page, x: r4(x), y: r4(y) }).catch(() => {});
  };
  const hover = useRef(0);
  const down = (e: React.PointerEvent) => {
    if (!size || (e.pointerType === "mouse" && e.button > 1)) return;
    try { box.current?.setPointerCapture(e.pointerId); } catch { /* مؤشّر انتهى */ }
    held.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (held.current.size > 1) {
      /* إصبعان: تكبير وتحريك، ولو كان القلم مختاراً */
      if (act.current?.mode === "ink" && act.current.key) void remove(ref(rtdb, `${base}/ink/${page}/${act.current.key}`)).catch(() => {});
      live.current = null; act.current = null; redraw();
      return;
    }
    const mode = !isOwner || tool === "move" || e.button === 1 ? "pan" : tool === "point" ? "point" : "ink";
    act.current = { mode, at: Date.now(), x: e.clientX, y: e.clientY, far: 0, pull: 0 };
    if (mode === "point") shine(e, true);
    if (mode === "ink") {
      const p = spot(e);
      act.current.pts = [Math.round(p.x * 1e4), Math.round(p.y * 1e4)];
      act.current.key = push(ref(rtdb, `${base}/ink/${page}`)).key ?? undefined;
      live.current = { k: tool === "mark" ? "mark" : "pen", c: tool === "mark" ? MARK : ink, d: act.current.pts.join(" ") };
      redraw();
    }
  };
  const sendInk = (a: { key?: string }) => { if (a.key && live.current) void set(ref(rtdb, `${base}/ink/${page}/${a.key}`), live.current).catch(() => {}); };
  const move = (e: React.PointerEvent) => {
    const was = held.current.get(e.pointerId), a = act.current;
    if (!was) {
      /* الفأرة تؤشّر بالمرور وحده، بلا ضغط */
      if (isOwner && tool === "point" && e.pointerType !== "touch" && Date.now() - hover.current > 70) { hover.current = Date.now(); shine(e, true); }
      return;
    }
    if (held.current.size === 2) {
      const [other] = [...held.current].filter(([id]) => id !== e.pointerId).map(([, v]) => v), r = box.current!.getBoundingClientRect();
      const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const k = d0 > 8 ? d1 / d0 : 1, mx = (was.x + other.x) / 2 - r.left, my = (was.y + other.y) / 2 - r.top, nx = (e.clientX + other.x) / 2 - r.left, ny = (e.clientY + other.y) / 2 - r.top, c = cam.current;
      held.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      put({ s: c.s * k, x: nx - (mx - c.x) * k, y: ny - (my - c.y) * k });
      return;
    }
    held.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!a) return;
    a.far = Math.max(a.far, Math.hypot(e.clientX - a.x, e.clientY - a.y));
    if (a.mode === "point") shine(e);
    else if (a.mode === "ink") {
      const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const q of list.length ? list : [e.nativeEvent]) {
        const p = spot(q), x = Math.round(clamp(p.x, 0, 1) * 1e4), y = Math.round(clamp(p.y, 0, 1) * 1e4), n = a.pts!.length;
        if (Math.hypot(x - a.pts![n - 2], y - a.pts![n - 1]) > 14 && n < 6000) a.pts!.push(x, y);
      }
      if (live.current) live.current.d = a.pts!.join(" ");
      redraw();
      if (!a.last || Date.now() - a.last > 160) { a.last = Date.now(); sendInk(a); }
    } else if (a.far > 5) {
      const c = cam.current, dy = e.clientY - was.y;
      put({ ...c, x: c.x + e.clientX - was.x, y: c.y + dy });
      if (Math.abs(cam.current.y - c.y) < 0.5) a.pull += dy; else a.pull = 0;
    }
  };
  const up = (e: React.PointerEvent) => {
    if (!held.current.delete(e.pointerId)) return;
    const a = act.current;
    if (held.current.size || !a) return;
    act.current = null;
    if (a.mode === "ink") {
      sendInk(a);
      /* يبقى الخطّ ظاهراً حتّى يعود من القاعدة */
      if (a.key && live.current) { const mine: [string, Ink] = [a.key, live.current]; setInks((s) => (s.some(([id]) => id === mine[0]) ? s : [...s, mine])); }
      live.current = null;
    } else if (a.mode === "point") {
      if (e.pointerType === "touch") window.setTimeout(() => { if (!act.current) void remove(ref(rtdb, `${base}/ptr`)).catch(() => {}); }, 900);
    } else if (a.far < 8 && Date.now() - a.at < 300) {
      if (Date.now() - tap.current < 320) {
        tap.current = 0;
        const r = box.current!.getBoundingClientRect(), w = fitWidth().s;
        if (cam.current.s > w * 1.3) put({ ...fitWidth(), y: cam.current.y * (w / cam.current.s) }); else zoom(2.2, e.clientX - r.left, e.clientY - r.top);
      } else tap.current = Date.now();
    } else if (Math.abs(a.pull) > 70 && pages > 1) go(page + (a.pull < 0 ? 1 : -1), a.pull > 0);
  };

  const undo = () => { const last = inks[inks.length - 1]; if (last) { setInks((s) => s.slice(0, -1)); void remove(ref(rtdb, `${base}/ink/${page}/${last[0]}`)).catch(() => {}); } };
  const wipe = async () => {
    if (!(await bzConfirm({ title: "مسح ما كتبته فوق هذه الورقة؟", body: "الملفّ نفسه يبقى كما هو.", confirmLabel: "مسح", danger: true }))) return;
    void remove(ref(rtdb, `${base}/ink/${page}`)).catch(() => {});
  };
  const turn = () => { placed.current = ""; setRot((r) => (r + 90) % 360); };
  const copy = async () => {
    const k = inkRef.current, c = doc?.snap ? await doc.snap(page, 1280).catch(() => null) : paper.current?.querySelector("canvas");
    if (!c && doc?.snap) onCopy?.([]);
    if (!c || !onCopy) return;
    const w = Math.min(1280, c.width), h = Math.round((w * c.height) / c.width), o = document.createElement("canvas");
    o.width = w; o.height = h;
    const cx = o.getContext("2d")!;
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(c, 0, 0, w, h);
    if (k && inks.length) cx.drawImage(k, 0, 0, w, h);
    try { onCopy([{ img: o.toDataURL("image/jpeg", 0.82) }]); } catch { onCopy([]); }
  };

  /* زرّ «انسخ» تحت الجدار، خارج هذا المكوّن */
  const copyRef = useRef(copy);
  copyRef.current = copy;
  useEffect(() => {
    const f = (e: Event) => { if (answersCopy(e, box.current)) void copyRef.current(); };
    window.addEventListener(COPY_EVENT, f);
    return () => window.removeEventListener(COPY_EVENT, f);
  }, []);

  const T = ({ t, g, label }: { t: Tool; g: GlyphName; label: string }) => (
    <button type="button" aria-pressed={tool === t} title={label} aria-label={label} onClick={() => setTool(t)}><Glyph name={g} /></button>
  );
  const away = !isOwner && !follow && !!teacher;
  const body = (
    <div className="bz-dv" data-compact={compact || undefined} data-tool={isOwner ? tool : "move"}>
      {!compact && (
        <header>
          {onBack && <button type="button" className="bz-dv-ib" onClick={() => { setBig(false); onBack(); }} aria-label="كلّ الملفّات"><Glyph name="list" /></button>}
          <div><strong dir="auto">{name}</strong><small>{isOwner ? "يراه التلاميذ الآن" : !teacher ? `يعرضها ${boss}` : follow ? `تتابع ${boss}` : "تتصفّح وحدك"}</small></div>
          {onCopy && <button type="button" className="bz-dv-tb" onClick={() => void copy()} disabled={!ready}><Glyph name="book" size={18} /><span>إلى كرّاسي</span></button>}
          {download}
          <button type="button" className="bz-dv-ib" onClick={() => setBig(!big)} aria-label={big ? "إنهاء ملء الشاشة" : "ملء الشاشة"}><Glyph name={big ? "shrink" : "full"} /></button>
        </header>
      )}
      <div
        ref={box} className="bz-dv-box" tabIndex={0} aria-label="الورقة"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={(e) => {
          const k = e.key, c = cam.current;
          if (k === "PageDown") go(page + 1); else if (k === "PageUp") go(page - 1);
          else if (k === "+" || k === "=") zoom(1.25); else if (k === "-") zoom(0.8);
          else if (k === "ArrowDown") put({ ...c, y: c.y - 60 }); else if (k === "ArrowUp") put({ ...c, y: c.y + 60 });
          else if (k === "ArrowLeft") put({ ...c, x: c.x + 60 }); else if (k === "ArrowRight") put({ ...c, x: c.x - 60 });
          else return;
          e.preventDefault();
        }}
      >
        <div ref={sheet} className="bz-dv-sheet" dir="ltr" hidden={!size}>
          <div ref={paper} />
          <canvas ref={inkRef} aria-hidden="true" />
          <i ref={dot} className="bz-dv-dot" aria-hidden="true" />
        </div>
        {!ready && !bad && <div className="bz-dv-wait" role="status"><i /><span>نفتح الملفّ…</span></div>}
      </div>
      {bad && (
        <div className="bz-dv-wait" role="alert"><span>لم تُعرض الورقة هنا. تحقّق من الإنترنت، أو نزّل الملفّ.</span><button type="button" className="bz-dv-tb" onClick={() => { drawn.current = { key: "", w: 0 }; setAgain((n) => n + 1); }}>إعادة المحاولة</button></div>
      )}
      {away && ready && (
        <button type="button" className="bz-dv-back" onClick={() => { placed.current = ""; setFollow(true); }}>
          <Glyph name="eye" size={18} />{teacher.p !== page && pages > 1 ? `${boss} في الصفحة ${teacher.p}، اذهب إليها` : `تابع ${boss}`}
        </button>
      )}
      {isOwner && ready && (
        <div className="bz-dv-tools" role="toolbar" aria-label="أدوات الورقة">
          <T t="move" g="move" label="تحريك الورقة" />
          <T t="point" g="pointer" label="مؤشّر يراه التلاميذ" />
          <T t="pen" g="pen" label="قلم فوق الورقة" />
          <T t="mark" g="hilite" label="تظليل" />
          {tool === "pen" && INKS.map(([c, n]) => <button key={c} type="button" className="bz-dv-ink" aria-pressed={ink === c} aria-label={`لون ${n}`} onClick={() => setInk(c)}><i style={{ background: c }} /></button>)}
          {inks.length > 0 && <><hr /><button type="button" title="تراجع" aria-label="تراجع" onClick={undo}><Glyph name="undo" /></button><button type="button" title="مسح الكتابة عن الورقة" aria-label="مسح الكتابة عن الورقة" onClick={() => void wipe()}><Glyph name="broom" /></button></>}
        </div>
      )}
      {ready && (
        <div className="bz-dv-bar" role="toolbar" aria-label="التنقّل في الورقة">
          {compact && onBack && <button type="button" onClick={onBack} aria-label="كلّ الملفّات"><Glyph name="list" /></button>}
          {pages > 1 && <>
            <button type="button" disabled={page <= 1} onClick={() => go(page - 1)} aria-label="الصفحة السابقة"><Glyph name="chevR" /></button>
            <button type="button" className="bz-dv-n" onClick={() => setGrid(!grid)} aria-expanded={grid} aria-label={`الصفحة ${page} من ${pages}، اضغط لاختيار صفحة`}>{page} من {pages}</button>
            <button type="button" disabled={page >= pages} onClick={() => go(page + 1)} aria-label="الصفحة التالية"><Glyph name="chevL" /></button>
            <hr />
          </>}
          {!compact && <button type="button" onClick={() => zoom(0.8)} aria-label="تصغير"><Glyph name="minus" /></button>}
          {!compact && <button type="button" className="bz-dv-n" onClick={fit} title="عرض الورقة، ثمّ الورقة كاملة" aria-label={`التكبير ${pct}%، اضغط لملاءمة الشاشة`}>{pct}%</button>}
          {!compact && <button type="button" onClick={() => zoom(1.25)} aria-label="تكبير"><Glyph name="plus" /></button>}
          {view === "image" && isOwner && <button type="button" onClick={turn} title="تدوير الصورة" aria-label="تدوير الصورة"><Glyph name="turn" /></button>}
          {compact && <button type="button" onClick={() => setBig(true)} aria-label="ملء الشاشة"><Glyph name="full" /></button>}
        </div>
      )}
      {grid && doc && pages > 1 && <Pages doc={doc} page={page} onPick={(p) => { setGrid(false); go(p); }} onClose={() => setGrid(false)} />}
    </div>
  );
  return <div ref={slot} className="bz-dv-slot">{createPortal(body, host)}</div>;
}

/* ── كلّ الصفحات مصغّرة، تُرسم حين تظهر ── */
function Pages({ doc, page, onPick, onClose }: { doc: DocSource; page: number; onPick: (p: number) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let off = false, line = Promise.resolve();
    const seen = new IntersectionObserver((list) => {
      for (const { isIntersecting, target } of list) {
        if (!isIntersecting) continue;
        seen.unobserve(target);
        const p = Number((target as HTMLElement).dataset.p);
        line = line.then(async () => { if (off) return; const c = await doc.draw(p, 220); if (!off) target.querySelector("span")?.replaceChildren(c); }).catch(() => {});
      }
    }, { root: el, rootMargin: "200px" });
    el.querySelectorAll("[data-p]").forEach((b) => seen.observe(b));
    el.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "center" });
    return () => { off = true; seen.disconnect(); };
  }, [doc]);
  return (
    <div className="bz-dv-pages">
      <div><strong>اختر صفحة</strong><button type="button" className="bz-dv-ib" onClick={onClose} aria-label="إغلاق"><Glyph name="x" /></button></div>
      <div ref={box}>
        {Array.from({ length: doc.pages }, (_, i) => i + 1).map((p) => (
          <button key={p} type="button" data-p={p} aria-current={p === page ? "page" : undefined} onClick={() => onPick(p)}><span />{p}</button>
        ))}
      </div>
    </div>
  );
}
