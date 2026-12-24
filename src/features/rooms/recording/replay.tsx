"use client";

import "@/features/rooms/qism/qism.css";
import "@/features/rooms/recording/recording.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { Tape, putTape } from "@/lib/firebase/live";
import { useMediaQuery } from "@/lib/use-media";
import { Glyph } from "@/features/rooms/qism/glyph";
import { Preview } from "@/features/rooms/room-files";
import type { RoomFile } from "@/features/rooms/rooms";
import { openRecording, type RecInfo, type RecSeg } from "@/features/rooms/recording/client";
import { clock, unpackSegment, type RecEvent } from "@/features/rooms/recording/format";

/* ════════════════════════════════════════════════════════════
   مشاهدة حصّة مسجّلة

   الصوت هو الساعة: كلّ ما على الجدار يُعاد في وقته من الشريط، فالكتابة
   واضحة على كلّ شاشة ولا يُنزَّل فيديو. القلب واحد مع الحصّة المباشرة:
   السبورة نفسها وعارض الملفّات نفسه (انظر lib/firebase/live.ts).
   ════════════════════════════════════════════════════════════ */

const Whiteboard = dynamic(() => import("@/features/whiteboard/whiteboard").then((m) => m.Whiteboard), { ssr: false });
const SPEEDS = [1, 1.25, 1.5, 2];
const AWAY: Record<string, [string, string]> = {
  video: ["هنا عُرض فيديو في الحصّة", "الفيديوهات لا تدخل التسجيل. الصوت مستمرّ."],
  screen: ["هنا عُرضت شاشة الحاسوب", "الشاشة لا تدخل التسجيل. الصوت مستمرّ."],
  notes: ["هنا عُرضت مطويّة الدرس", "تجدها في القسم: «أدواتي» ثمّ «مطويّة الدرس»."],
};

interface Loaded { url: string; key: Record<string, unknown>; ev: RecEvent[] }

export function Replay({ roomId, rec, subject, onClose }: { roomId: string; rec: RecInfo; subject?: string | null; onClose: () => void }) {
  const [segs, setSegs] = useState<RecSeg[] | null>(null);
  const [bad, setBad] = useState("");
  const [again, setAgain] = useState(0);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(true);
  const [pos, setPos] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [wall, setWall] = useState<{ tool: string; second: string | null; file: RoomFile | null }>({ tool: "whiteboard", second: null, file: null });
  const small = useMediaQuery("(max-width: 699px)");
  const flat = useMediaQuery("(max-height: 520px) and (orientation: landscape)");
  const tapeId = `rec~${rec.id}`;
  const [tape] = useState(() => new Tape());
  const [ready, setReady] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<number, Promise<Loaded>>());
  const cur = useRef<{ n: number; seg: Loaded | null; next: number; job: number }>({ n: -1, seg: null, next: 0, job: 0 });
  const want = useRef(false);
  const rate = useRef(1);
  const spot = `bz-rec-pos-${rec.id}`;

  const starts = useMemo(() => { let t = 0; return (segs ?? []).map((s) => { const a = t; t += s.ms; return a; }); }, [segs]);
  const total = segs?.reduce((a, s) => a + s.ms, 0) ?? rec.ms;

  useEffect(() => { const off = putTape(tapeId, tape); setReady(true); return off; }, [tape, tapeId]);
  useEffect(() => {
    let off = false;
    setBad("");
    openRecording(roomId, rec.id)
      .then((r) => { if (off) return; if (r.segs.length) setSegs(r.segs); else setBad("لم يصل من هذا التسجيل شيء بعد. أعد فتحه بعد قليل."); })
      .catch((e: Error) => { if (!off) setBad(e.message); });
    return () => { off = true; };
  }, [roomId, rec.id, again]);
  useEffect(() => { const c = cache.current; return () => { for (const p of c.values()) void p.then((s) => URL.revokeObjectURL(s.url)).catch(() => {}); c.clear(); }; }, []);

  const load = useCallback((n: number): Promise<Loaded> => {
    const had = cache.current.get(n);
    if (had) return had;
    const p = (async () => {
      for (let i = 0; ; i++) {
        try {
          const r = await fetch(segs![n].url);
          if (!r.ok) throw new Error(String(r.status));
          const { head, audio } = await unpackSegment(await r.arrayBuffer());
          return { url: URL.createObjectURL(audio), key: head.key, ev: head.ev };
        } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 800 * 2 ** i)); }
      }
    })();
    cache.current.set(n, p);
    p.catch(() => cache.current.delete(n));
    for (const [k, v] of cache.current) if (Math.abs(k - n) > 3) { cache.current.delete(k); void v.then((s) => URL.revokeObjectURL(s.url)).catch(() => {}); }
    return p;
  }, [segs]);

  /** ما على الجدار الآن: من الشريط إلى الشاشة */
  const show = useCallback(() => {
    const tool = String(tape.get("activeTool") ?? "whiteboard"), st = tape.get("stage") as { b?: string } | null, file = tape.get("recFile") as RoomFile | null;
    const main = tool === "welcome" ? "whiteboard" : tool, second = st?.b && st.b !== main ? st.b : null;
    setWall((w) => (w.tool === main && w.second === second && w.file?.id === file?.id ? w : { tool: main, second, file }));
  }, [tape]);

  /** يطبّق ما وقع إلى هذه اللحظة من المقطع */
  const roll = useCallback((ms: number) => {
    const c = cur.current;
    if (!c.seg) return;
    const out: [string, unknown][] = [];
    while (c.next < c.seg.ev.length && c.seg.ev[c.next][0] <= ms) { const [, p, v] = c.seg.ev[c.next++]; out.push([p, v]); }
    if (out.length) { tape.apply(out); show(); }
  }, [tape, show]);

  const go = useCallback(async (n: number, ms: number) => {
    const a = audio.current, c = cur.current, job = ++c.job;
    if (!a || !segs) return;
    setBusy(true);
    try {
      const s = await load(n);
      if (job !== c.job) return;
      const same = c.n === n && c.seg === s;
      if (!same) {
        a.src = s.url;
        await new Promise<void>((ok, no) => {
          const done = () => { a.removeEventListener("loadedmetadata", done); a.removeEventListener("error", fail); ok(); };
          const fail = () => { a.removeEventListener("loadedmetadata", done); a.removeEventListener("error", fail); no(new Error("audio")); };
          a.addEventListener("loadedmetadata", done); a.addEventListener("error", fail);
          a.load();
        });
        if (job !== c.job) return;
      }
      c.n = n; c.seg = s; c.next = 0;
      a.playbackRate = rate.current;
      if (ms > 0 || same) a.currentTime = ms / 1000;
      tape.reset(structuredClone(s.key)); show(); roll(ms);
      setPos(starts[n] + ms); setBusy(false);
      if (want.current) await a.play().catch(() => { want.current = false; setOn(false); });
      if (n + 1 < segs.length) void load(n + 1).catch(() => {});
    } catch (e) {
      if (job !== c.job) return;
      setBusy(false); want.current = false; setOn(false);
      setBad((e as Error).message === "old browser" || (e as Error).message === "audio" ? "هذا المتصفّح قديم ولا يشغّل التسجيل. حدّث الجهاز أو افتحه في Chrome." : "تعذّر تحميل التسجيل. تحقّق من الإنترنت ثمّ أعد المحاولة.");
    }
  }, [segs, load, roll, show, starts, tape]);

  const seek = useCallback((t: number) => {
    if (!segs) return;
    const x = Math.max(0, Math.min(t, total - 300));
    let n = 0;
    while (n + 1 < segs.length && starts[n + 1] <= x) n++;
    setPos(x);
    void go(n, x - starts[n]);
  }, [segs, starts, total, go]);

  /* أوّل فتح: من حيث توقّف */
  useEffect(() => {
    if (!segs || !ready) return;
    let at = 0;
    try { at = Number(localStorage.getItem(spot)) || 0; } catch { /* وضع خاصّ */ }
    seek(at > total - 15_000 ? 0 : at);
  }, [segs, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setInterval(() => {
      const a = audio.current, c = cur.current;
      if (!a || a.paused || !c.seg || c.n < 0) return;
      const ms = a.currentTime * 1000;
      roll(ms);
      setPos(starts[c.n] + ms);
      try { localStorage.setItem(spot, String(Math.round(starts[c.n] + ms))); } catch { /* لا بأس */ }
    }, 120);
    return () => window.clearInterval(t);
  }, [roll, starts, spot]);

  const ended = () => {
    const n = cur.current.n;
    if (segs && n + 1 < segs.length) { void go(n + 1, 0); return; }
    want.current = false; setOn(false); setPos(total);
    try { localStorage.removeItem(spot); } catch { /* لا بأس */ }
  };
  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a || !segs || bad) return;
    if (want.current) { want.current = false; setOn(false); a.pause(); return; }
    want.current = true; setOn(true);
    if (cur.current.n === segs.length - 1 && a.ended) { seek(0); return; }
    if (cur.current.seg) void a.play().catch(() => { want.current = false; setOn(false); });
  }, [segs, bad, seek]);
  const faster = () => { const s = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setSpeed(s); rate.current = s; if (audio.current) audio.current.playbackRate = s; };
  const jump = (d: number) => seek(pos + d);

  const keys = useRef({ toggle, jump, onClose });
  keys.current = { toggle, jump, onClose };
  useEffect(() => {
    box.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); keys.current.onClose(); }
      else if (e.key === " " && !(e.target as HTMLElement).closest("button, a, input")) { e.preventDefault(); keys.current.toggle(); }
    };
    window.addEventListener("keydown", k, true);
    /* زرّ الرجوع في التطبيق يغلق المشاهدة لا الغرفة */
    const w = window as unknown as { __bzBack?: () => boolean }, was = w.__bzBack;
    const mine = () => { keys.current.onClose(); return true; };
    w.__bzBack = mine;
    return () => { window.removeEventListener("keydown", k, true); if (w.__bzBack === mine) { if (was) w.__bzBack = was; else delete w.__bzBack; } };
  }, []);

  const pane = (t: string) => {
    if (t === "whiteboard") return ready && <Whiteboard roomId={tapeId} canDraw={false} subject={subject} look="night" />;
    if (t === "files") return wall.file ? <Preview key={wall.file.id} file={wall.file} roomId={wall.file.attachmentId ? roomId : tapeId} isOwner={false} /> : <Card t="قائمة الملفّات" d="لا ملفّ مفتوحاً في هذه اللحظة." />;
    const [a, b] = AWAY[t] ?? ["شاشة غير مسجّلة", "الصوت مستمرّ."];
    return <Card t={a} d={b} />;
  };

  return createPortal(
    <div ref={box} tabIndex={-1} className="q-room bz-rp" role="dialog" aria-modal="true" aria-label={`تسجيل: ${rec.title}`} data-kind="guest" data-small={small || undefined} data-flat={flat || undefined} data-wall={wall.tool} data-two={wall.second ? "" : undefined}>
      <header>
        <div><h1>{rec.title}</h1><p>{rec.by}، {new Date(rec.at).toLocaleDateString("ar-DZ", { weekday: "long", day: "numeric", month: "long" })}</p></div>
        <button type="button" className="q-btn" onClick={onClose}><Glyph name="x" size={18} />إغلاق</button>
      </header>
      <div className="q-wall">
        <div className="q-frame"><div className="q-stage bz-rp-stage" data-two={wall.second ? "" : undefined}>
          <section>{pane(wall.tool)}</section>
          {wall.second && <section>{pane(wall.second)}</section>}
          {bad && <div className="bz-rp-bad"><p role="alert">{bad}</p><button type="button" className="q-btn q-primary" onClick={() => { cache.current.clear(); cur.current.n = -1; cur.current.seg = null; setSegs(null); setAgain((n) => n + 1); }}>إعادة المحاولة</button></div>}
        </div></div>
      </div>
      <footer>
        <audio ref={audio} preload="auto" onEnded={ended} onPause={() => { if (want.current && !audio.current?.ended && !busy) { want.current = false; setOn(false); } }} />
        <button type="button" className="bz-rp-play" onClick={toggle} disabled={!segs || !!bad} aria-label={on ? "إيقاف مؤقّت" : "تشغيل"} data-busy={(busy && !bad) || undefined}><Glyph name={on ? "pause" : "play"} size={26} /></button>
        <div className="bz-rp-bar" dir="ltr">
          <time>{clock(pos)}</time>
          <input type="range" min={0} max={Math.max(1, Math.round(total / 1000))} value={Math.round(pos / 1000)} disabled={!segs} onChange={(e) => seek(Number(e.target.value) * 1000)} aria-label="موضع المشاهدة" aria-valuetext={clock(pos)} style={{ "--at": `${(pos / Math.max(1, total)) * 100}%` } as React.CSSProperties} />
          <time>{clock(total)}</time>
        </div>
        <div className="bz-rp-side">
          <button type="button" className="q-btn" onClick={() => jump(-10_000)} disabled={!segs}>10 ثوانٍ للخلف</button>
          <button type="button" className="q-btn" onClick={() => jump(30_000)} disabled={!segs}>30 ثانية للأمام</button>
          <button type="button" className="q-btn" onClick={faster} aria-label={`سرعة الصوت ${speed}`}>السرعة <b dir="ltr">{speed}×</b></button>
        </div>
      </footer>
    </div>, document.body);
}

function Card({ t, d }: { t: string; d: string }) { return <div className="bz-rp-card"><strong>{t}</strong><span>{d}</span></div>; }
