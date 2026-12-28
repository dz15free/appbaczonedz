"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpRightFromSquare, faPlay, faRotateRight } from "@fortawesome/free-solid-svg-icons";
import { PlayerChrome, fmtTime, html5Adapter, type MediaAdapter } from "@/components/player/bz-player";
import "./post-video.css";

/* ════════════════════════════════════════════════════════════
   فيديو المنشور: غلاف، ثمّ مشغّل BacZone في مكانه

   • الإطار ثابت قبل التشغيل وبعده فلا تقفز الصفحة، والفيديو الطوليّ يظهر
     كاملاً فوق غلافه المموّه بدل شريطين أسودين.
   • لا شيء من الفيديو يُحمَّل قبل الضغط: الغلاف وحده (نحو 40KB).
   • فيديو واحد يعمل في الصفحة، ويتوقّف حين يخرج من الشاشة.
   • YouTube وVimeo بمشغّلهما الرسميّ داخل الإطار نفسه.
   ════════════════════════════════════════════════════════════ */

export type VideoSource =
  | { type: "file"; src: string; poster?: string; ratio?: number }
  | { type: "iframe"; src: string; poster?: string; ratio: number };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function youtube(id: string | undefined | null, ratio = 16 / 9): VideoSource | null {
  if (!id || !YT_ID.test(id)) return null;
  return { type: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`, poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, ratio };
}

/** ما نعرف تشغيله من روابط الفيديو، أو null */
export function videoSource(url: string): VideoSource | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const h = u.hostname.replace(/^(www|m)\./, ""), seg = u.pathname.split("/").filter(Boolean);
    if (h === "youtube.com" || h === "youtube-nocookie.com") {
      if (seg[0] === "shorts") return youtube(seg[1], 9 / 16);
      return youtube(u.searchParams.get("v") ?? (["embed", "live"].includes(seg[0]) ? seg[1] : null));
    }
    if (h === "youtu.be") return youtube(seg[0]);
    if (h === "vimeo.com") return /^\d+$/.test(seg[0] ?? "") ? { type: "iframe", src: `https://player.vimeo.com/video/${seg[0]}?autoplay=1`, ratio: 16 / 9 } : null;
    if (!/\.(mp4|webm|ogg|mov)$/i.test(u.pathname)) return null;
    /* فيديوهات المنصّة: غلافها بالاسم نفسه بجانبها، وكلّها طوليّة */
    const ours = h === "baczone.app" && /^\/media\/v\/[\w-]+\.mp4$/.test(u.pathname);
    return ours ? { type: "file", src: url, poster: url.replace(/\.mp4$/, ".jpg"), ratio: 9 / 16 } : { type: "file", src: url };
  } catch { return null; }
}

/** إطار البطاقة: بين 4:5 و16:9 مهما كان الفيديو، فلا يبتلع الطوليّ الشاشة */
export const frameRatio = (r: number) => Math.min(16 / 9, Math.max(0.8, r));

/* فيديو واحد يعمل في الصفحة: التالي يوقف السابق */
let stopCurrent: (() => void) | null = null;

/** `film`: فيديو طوليّ في بطاقته (صفحة الدليل)، يأخذ شكله كاملاً ولا يُقصّ إلى 4:5 */
export function PostVideo({ url, title, film }: { url: string; title?: string; film?: boolean }) {
  const source = videoSource(url);
  const [on, setOn] = useState(false);
  const [ratio, setRatio] = useState(source?.ratio ?? 16 / 9);
  const [bad, setBad] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  if (!source) return null;
  const poster = bad ? undefined : source.poster;
  return (
    <div ref={box} className="pv bzp-root" data-embed={source.type === "iframe" || undefined} style={{ "--pv-r": film ? ratio : frameRatio(ratio) } as CSSProperties}>
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="pv-blur" src={poster} alt="" aria-hidden="true" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
      )}
      {on ? (
        source.type === "file"
          ? <FilePlayer source={source} box={box} poster={poster} onRatio={setRatio} />
          : <Embed src={source.src} box={box} onStop={() => setOn(false)} />
      ) : (
        <button type="button" className="pv-cover" onClick={() => setOn(true)} aria-label={title ? `تشغيل الفيديو: ${title}` : "تشغيل الفيديو"}>
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} />
          ) : source.type === "file" && <FirstFrame src={source.src} onRatio={setRatio} />}
          <span className="pv-play"><FontAwesomeIcon icon={faPlay} /></span>
        </button>
      )}
    </div>
  );
}

/** ملفّ بلا غلاف: أوّل لقطة منه ومدّته، حين يقترب من الشاشة */
function FirstFrame({ src, onRatio }: { src: string; onRatio: (r: number) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [length, setLength] = useState(0);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: "200px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <video ref={ref} src={near ? `${src}#t=0.1` : undefined} preload={near ? "metadata" : "none"} muted playsInline tabIndex={-1}
        onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoHeight) onRatio(v.videoWidth / v.videoHeight); if (Number.isFinite(v.duration)) setLength(v.duration); }} />
      {length > 0 && <span className="pv-len" dir="ltr">{fmtTime(length)}</span>}
    </>
  );
}

function FilePlayer({ source, box, poster, onRatio }: {
  source: Extract<VideoSource, { type: "file" }>; box: React.RefObject<HTMLDivElement | null>; poster?: string; onRatio: (r: number) => void;
}) {
  const vid = useRef<HTMLVideoElement>(null);
  const [adapter, setAdapter] = useState<MediaAdapter | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const at = useRef(0);

  /* مرجع ثابت لكلّ مشغّل: به نعرف من الذي يعمل الآن */
  const halt = useRef(() => { vid.current?.pause(); });
  const claim = () => { if (stopCurrent !== halt.current) { stopCurrent?.(); stopCurrent = halt.current; } };

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    setAdapter(html5Adapter(v));
    if (at.current > 0) v.currentTime = at.current;
    void v.play().catch(() => { /* منعه المتصفّح: زرّ التشغيل ظاهر */ });
  }, [round]);

  useEffect(() => {
    const el = box.current, mine = halt.current;
    /* عند الخروج من ملء الشاشة يُقاس لحظةً كأنّه خارج الصفحة: نتأكّد قبل أن نوقفه */
    let gone = false, wait = 0;
    const io = el && typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((es) => {
        gone = es[es.length - 1].intersectionRatio < 0.2;
        window.clearTimeout(wait);
        if (gone) wait = window.setTimeout(() => {
          if (gone && !document.fullscreenElement && !document.pictureInPictureElement && !el.classList.contains("bzp-pseudo-fs")) mine();
        }, 350);
      }, { threshold: [0, 0.2] })
      : null;
    if (el) io?.observe(el);
    return () => { window.clearTimeout(wait); io?.disconnect(); if (stopCurrent === mine) stopCurrent = null; };
  }, [box]);

  return (
    <>
      <video key={round} ref={vid} className="pv-film" src={source.src} poster={poster} playsInline preload="auto" controlsList="nodownload"
        onPlay={claim}
        onTimeUpdate={(e) => { at.current = e.currentTarget.currentTime; }}
        onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoHeight) onRatio(v.videoWidth / v.videoHeight); }}
        onError={() => setFailed(true)} />
      {failed ? (
        <div className="pv-fail" role="alert">
          <p>تعذّر تشغيل الفيديو. تحقّق من الإنترنت.</p>
          <div>
            <button type="button" onClick={() => { setFailed(false); setRound((n) => n + 1); }}><FontAwesomeIcon icon={faRotateRight} /> أعد المحاولة</button>
            <a href={source.src} target="_blank" rel="noopener noreferrer"><FontAwesomeIcon icon={faArrowUpRightFromSquare} /> افتحه وحده</a>
          </div>
        </div>
      ) : <PlayerChrome adapter={adapter} containerRef={box} compact header={false} />}
    </>
  );
}

function Embed({ src, box, onStop }: { src: string; box: React.RefObject<HTMLDivElement | null>; onStop: () => void }) {
  const stop = useRef(onStop);
  stop.current = onStop;
  const halt = useRef(() => stop.current());
  useEffect(() => {
    const mine = halt.current, el = box.current;
    if (stopCurrent !== mine) { stopCurrent?.(); stopCurrent = mine; }
    /* لا نملك زرّ إيقافه: خارج الشاشة تماماً يعود غلافاً */
    const io = el && typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((es) => { if (!es[es.length - 1].isIntersecting && !document.fullscreenElement) mine(); })
      : null;
    if (el) io?.observe(el);
    return () => { io?.disconnect(); if (stopCurrent === mine) stopCurrent = null; };
  }, [box]);
  return <iframe className="pv-film" src={src} title="فيديو" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
}
