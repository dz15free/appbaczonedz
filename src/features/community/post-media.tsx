"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faXmark, faDownload, faChevronLeft, faChevronRight,
  faMagnifyingGlassPlus, faMagnifyingGlassMinus, faPlay, faSpinner,
} from "@fortawesome/free-solid-svg-icons";
import { getPostAttachment, type PostMedia } from "@/features/community/social";
import { downloadDataUrl } from "@/features/files/file-kind";

/* ════════════════════════════════════════════════════════════
   وسائط المنشور

   الشبكة تتكيّف مع عدد الصور (١ / ٢ / ٣ / ٤+) كما في الشبكات
   الاجتماعية، وتبقى متجاوبة على كل الأحجام.

   الأداء: القائمة تعرض النسخة المصغّرة فقط. النسخة الكاملة
   لا تُحمَّل إلا عند فتح العارض — فتصفّح عشرين منشوراً لا
   يستهلك إلا جزءاً يسيراً من حصّة التنزيل.
════════════════════════════════════════════════════════════ */

/* ─────────── جلب مرفق مع ذاكرة تمنع التكرار ─────────── */
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

async function loadAttachment(id: string): Promise<string | null> {
  if (cache.has(id)) return cache.get(id)!;
  const running = inflight.get(id);
  if (running) return running;
  const p = getPostAttachment(id)
    .then((d) => { if (d) cache.set(id, d); return d ?? null; })
    .catch(() => null)
    .finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

/** يفرّق بين «قيد التحميل» و«فشل» — بدونه تدور الأيقونة إلى الأبد */
function useAttachment(id?: string): { src: string | null; loading: boolean } {
  const cached = id && cache.has(id) ? cache.get(id)! : null;
  const [src, setSrc] = useState<string | null>(cached);
  const [loading, setLoading] = useState<boolean>(!!id && !cached);

  useEffect(() => {
    if (!id) { setSrc(null); setLoading(false); return; }
    if (cache.has(id)) { setSrc(cache.get(id)!); setLoading(false); return; }
    let alive = true;
    setLoading(true);
    loadAttachment(id).then((d) => {
      if (!alive) return;
      setSrc(d);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [id]);

  return { src, loading };
}

/* ─────────── روابط الفيديو ─────────── */
function videoEmbed(url: string): { type: "iframe" | "file"; src: string } | null {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, "");
    if (h === "youtube.com" || h === "m.youtube.com") {
      const v = u.searchParams.get("v");
      if (v) return { type: "iframe", src: `https://www.youtube-nocookie.com/embed/${v}` };
      if (u.pathname.startsWith("/shorts/")) {
        return { type: "iframe", src: `https://www.youtube-nocookie.com/embed/${u.pathname.split("/")[2]}` };
      }
    }
    if (h === "youtu.be") {
      return { type: "iframe", src: `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}` };
    }
    if (h === "vimeo.com") {
      return { type: "iframe", src: `https://player.vimeo.com/video/${u.pathname.split("/").filter(Boolean)[0]}` };
    }
    if (/\.(mp4|webm|ogg|mov)$/i.test(u.pathname)) return { type: "file", src: url };
    return null;
  } catch { return null; }
}

export function isSupportedVideoUrl(url: string) {
  return videoEmbed(url) !== null;
}

/* ─────────── مشغّل الفيديو ─────────── */
function VideoBlock({ url }: { url: string }) {
  const [playing, setPlaying] = useState(false);
  const embed = videoEmbed(url);
  if (!embed) return null;

  if (embed.type === "file") {
    return (
      <video
        src={embed.src}
        controls
        preload="metadata"
        playsInline
        className="max-h-[70vh] w-full rounded-xl bg-black"
      />
    );
  }

  // لا نُحمّل إطار يوتيوب إلا بعد الضغط — يوفّر الشبكة ويمنع التتبّع المسبق
  if (!playing) {
    return (
      <button
        onClick={() => setPlaying(true)}
        className="group relative grid aspect-video w-full place-items-center overflow-hidden rounded-xl bg-black/85"
        aria-label="تشغيل الفيديو"
      >
        <span className="grid h-14 w-14 place-items-center rounded-full bg-white/95 text-primary shadow-xl transition group-hover:scale-110">
          <FontAwesomeIcon icon={faPlay} className="ml-0.5 h-5 w-5" />
        </span>
        <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
          فيديو
        </span>
      </button>
    );
  }

  return (
    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
      <iframe
        src={`${embed.src}?autoplay=1`}
        title="فيديو"
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="h-full w-full border-0"
      />
    </div>
  );
}

/** يصير صحيحاً حين يقترب العنصر من الشاشة: الصور لا تُجلب قبل ذلك. */
function useNear<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: "500px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return { ref, near };
}

/* ─────────── صورة داخل الشبكة ─────────── */
function Tile({ m, onOpen, more = 0, label, sharp = false, onRatio }: {
  m: PostMedia; onOpen: () => void; more?: number; label: string;
  /** الصورة الوحيدة تملأ البطاقة: المصغّرة القديمة (400px) تظهر فيها مشوّشة */
  sharp?: boolean; onRatio?: (r: number, longest: number) => void;
}) {
  const { ref, near } = useNear<HTMLButtonElement>();
  const thumb = useAttachment(near ? m.thumbId : undefined);
  const full = useAttachment(near && sharp && thumb.src ? m.fullId : undefined);
  const src = full.src ?? thumb.src;
  return (
    <button ref={ref} type="button" onClick={onOpen} aria-label={label}
      className="group relative block h-full w-full overflow-hidden bg-background focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
      {src ? (
        // صور base64 محلّية — next/image لا يضيف هنا شيئاً
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={m.name ?? ""} decoding="async"
          onLoad={(e) => { const i = e.currentTarget; if (i.naturalHeight) onRatio?.(i.naturalWidth / i.naturalHeight, Math.max(i.naturalWidth, i.naturalHeight)); }}
          className="absolute inset-0 h-full w-full object-cover object-[50%_18%] transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none" />
      ) : !near || thumb.loading ? (
        <span className="absolute inset-0 animate-pulse bg-border motion-reduce:animate-none" />
      ) : (
        <span className="absolute inset-0 grid place-items-center px-2 text-center text-[11px] text-text-muted">تعذّر تحميل الصورة</span>
      )}
      {more > 0 && (
        <span dir="ltr" className="absolute inset-0 grid place-items-center bg-[rgb(12_14_40/.58)] text-2xl font-extrabold text-white">+{more}</span>
      )}
    </button>
  );
}

const ratioOf = (m: PostMedia) => (m.w && m.h ? m.w / m.h : null);

/* صورة واحدة: بنسبتها الحقيقية (بين 4:5 و1.91:1) فلا تُقصّ ورقة امتحان
   من نصفها، وبارتفاع لا يبتلع الشاشة على الحاسوب. */
function Single({ m, onOpen }: { m: PostMedia; onOpen: () => void }) {
  const [ratio, setRatio] = useState(ratioOf(m) ?? 4 / 3);
  const [sharp, setSharp] = useState(false);
  const r = Math.min(1.91, Math.max(0.8, ratio));
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-border" style={{ aspectRatio: String(r), width: `min(100%, ${Math.round(540 * r)}px)` }}>
      <Tile m={m} onOpen={onOpen} label="تكبير الصورة" sharp={sharp}
        onRatio={(x, longest) => { setRatio(x); if (longest < 700) setSharp(true); }} />
    </div>
  );
}

/* صورتان متجاورتان؛ ثلاث: كبيرة واثنتان؛ أربع: مربّعات؛ خمس فأكثر:
   اثنتان فوق ثلاث، و«+n» على الأخيرة. */
const LAYOUT: Record<number, { cols: string; rows: string; ratio: string; spans: string[] }> = {
  2: { cols: "1fr 1fr", rows: "1fr", ratio: "1.5", spans: ["", ""] },
  3: { cols: "1.55fr 1fr", rows: "1fr 1fr", ratio: "1.4", spans: ["row-span-2", "", ""] },
  4: { cols: "1fr 1fr", rows: "1fr 1fr", ratio: "1.25", spans: ["", "", "", ""] },
  5: { cols: "repeat(6, 1fr)", rows: "3fr 2fr", ratio: "1.2", spans: ["col-span-3", "col-span-3", "col-span-2", "col-span-2", "col-span-2"] },
};

/* ─────────── الشبكة ─────────── */
export function PostMediaGrid({ media }: { media: PostMedia[] }) {
  const [viewer, setViewer] = useState<number | null>(null);
  if (!media?.length) return null;

  const videos = media.filter((m) => m.kind === "video");
  // فهارس الصور داخل المصفوفة الأصلية ليعمل التنقّل في العارض
  const imgIdx = media.map((m, i) => (m.kind === "image" ? i : -1)).filter((i) => i >= 0);
  const shown = imgIdx.slice(0, 5);
  const grid = LAYOUT[shown.length];

  return (
    <>
      {videos.map((v, i) => (
        <div key={`v${i}`} className="mt-3">
          <VideoBlock url={v.url!} />
        </div>
      ))}

      {shown.length === 1 && <Single m={media[shown[0]]} onOpen={() => setViewer(shown[0])} />}

      {grid && (
        <div className="mt-3 grid gap-[2px] overflow-hidden rounded-2xl border border-border bg-border"
          style={{ gridTemplateColumns: grid.cols, gridTemplateRows: grid.rows, aspectRatio: grid.ratio, maxWidth: 640 }}>
          {shown.map((mi, i) => (
            <div key={mi} className={`min-h-0 min-w-0 ${grid.spans[i]}`}>
              <Tile m={media[mi]} onOpen={() => setViewer(mi)}
                label={`الصورة ${i + 1} من ${imgIdx.length}`}
                more={i === shown.length - 1 ? imgIdx.length - shown.length : 0} />
            </div>
          ))}
        </div>
      )}

      {viewer !== null && (
        <Lightbox
          media={media}
          startIndex={viewer}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}

/* ─────────── العارض: تكبير، سحب، تنقّل، تحميل ─────────── */
function Lightbox({ media, startIndex, onClose }: {
  media: PostMedia[]; startIndex: number; onClose: () => void;
}) {
  const imgIndexes = media.map((m, i) => (m.kind === "image" ? i : -1)).filter((i) => i >= 0);
  const [pos, setPos] = useState(Math.max(0, imgIndexes.indexOf(startIndex)));
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const touchStart = useRef<number | null>(null);

  const current = media[imgIndexes[pos]];
  const { src: fullSrc, loading: srcLoading } = useAttachment(current?.fullId);
  // المصغّرة محمَّلة غالباً: تظهر فوراً حتى تصل الكاملة
  const src = fullSrc ?? (current?.thumbId ? cache.get(current.thumbId) ?? null : null);

  const go = useCallback((d: number) => {
    setPos((p) => (p + d + imgIndexes.length) % imgIndexes.length);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [imgIndexes.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(-1);   // من اليمين إلى اليسار: يميناً = السابق
      else if (e.key === "ArrowLeft") go(1);
      else if (e.key === "+") setZoom((z) => Math.min(z + 0.5, 4));
      else if (e.key === "-") setZoom((z) => Math.max(z - 0.5, 1));
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [go, onClose]);

  function download() {
    if (fullSrc) downloadDataUrl(fullSrc, current?.name || `baczone-${Date.now()}.jpg`);
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[10080] flex flex-col bg-black/95" role="dialog" aria-modal="true">
      {/* الشريط العلوي */}
      <div className="flex shrink-0 items-center gap-2 p-3" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <button onClick={onClose} aria-label="إغلاق"
          className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20">
          <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
        </button>
        <span className="text-xs font-bold text-white/70">{pos + 1} / {imgIndexes.length}</span>
        <div className="mr-auto flex items-center gap-2">
          <button onClick={() => setZoom((z) => Math.max(z - 0.5, 1))} disabled={zoom <= 1} aria-label="تصغير"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-40">
            <FontAwesomeIcon icon={faMagnifyingGlassMinus} className="h-4 w-4" />
          </button>
          <button onClick={() => setZoom((z) => Math.min(z + 0.5, 4))} disabled={zoom >= 4} aria-label="تكبير"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-40">
            <FontAwesomeIcon icon={faMagnifyingGlassPlus} className="h-4 w-4" />
          </button>
          <button onClick={download} disabled={!fullSrc} aria-label="تحميل"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-40">
            <FontAwesomeIcon icon={faDownload} className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* الصورة */}
      <div
        className="relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={(e) => { if (zoom > 1) drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; }}
        onPointerMove={(e) => { if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }); }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}
        onTouchStart={(e) => { if (zoom === 1) touchStart.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (zoom !== 1 || touchStart.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStart.current;
          if (Math.abs(dx) > 60) go(dx > 0 ? -1 : 1); // اتجاه عربي: السحب يميناً = السابق
          touchStart.current = null;
        }}
        onDoubleClick={() => { setZoom((z) => (z > 1 ? 1 : 2)); setPan({ x: 0, y: 0 }); }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={current?.name ?? ""}
            draggable={false}
            className="absolute left-1/2 top-1/2 max-h-full max-w-full select-none object-contain"
            style={{
              transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              cursor: zoom > 1 ? "grab" : "zoom-in",
              transition: drag.current ? "none" : "transform .18s ease-out",
            }}
          />
        ) : srcLoading ? (
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/70">
            <FontAwesomeIcon icon={faSpinner} className="h-6 w-6 animate-spin" />
          </span>
        ) : (
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-sm text-white/70">
            تعذّر تحميل الصورة
          </span>
        )}

        {imgIndexes.length > 1 && (
          <>
            <NavBtn side="right" onClick={() => go(-1)} icon={faChevronRight} />
            <NavBtn side="left" onClick={() => go(1)} icon={faChevronLeft} />
          </>
        )}
      </div>

      <p className="shrink-0 pb-3 text-center text-[11px] text-white/40">
        نقرتان للتكبير · اسحب للتنقّل
      </p>
    </div>,
    document.body
  );
}

function NavBtn({ side, onClick, icon }: {
  side: "left" | "right"; onClick: () => void; icon: typeof faChevronLeft;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={side === "right" ? "السابق" : "التالي"}
      className={`absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/25 ${
        side === "right" ? "right-3" : "left-3"
      }`}
    >
      <FontAwesomeIcon icon={icon} className="h-4 w-4" />
    </button>
  );
}
