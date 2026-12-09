"use client";

/* ════════════════════════════════════════════════════════════════
   منتقي الفيديو — ما يراه المالك على مسرح فارغ.

   كان هنا حقل رابط وزرّ «تشغيل للجميع» فوق مسرح أسود يقول «الصق
   رابط…»: خطوتان وقراءة نصّ. صار كغرف المشاهدة الجماعية: المسرح
   نفسه هو المنتقي —
   • «الصق وشغّل»: يقرأ الحافظة ويشغّل في ضغطة (إن سمح المتصفّح).
   • لصق رابط صالح في الحقل يشغّله فوراً، بلا زرّ.
   • «شوهدت مؤخّراً»: آخر الفيديوهات التي شُغّلت من هذا الجهاز — YouTube
     بصورته، وDrive وMP4 ببطاقة — ضغطة واحدة تعيد تشغيلها (في الجهاز وحده).
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useState } from "react";

const KEY = "bz-recent-videos";
const MAX = 8;

type Kind = "youtube" | "gdrive" | "direct";
/** `id` لـYouTube (للصورة المصغّرة)، و`url` للرابط الذي يُعاد تشغيله. */
type Recent = { url: string; kind: Kind; id?: string; t: number };

function readRecent(): Recent[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as Partial<Recent>[];
    return raw
      .map((r) => (r.url ? r : r.id ? { ...r, kind: "youtube" as const, url: `https://www.youtube.com/watch?v=${r.id}` } : null))
      .filter(Boolean) as Recent[];
  } catch { return []; }
}

export function rememberVideo(url: string, kind: Kind, id?: string) {
  try {
    const next = [{ url, kind, id, t: Date.now() }, ...readRecent().filter((r) => r.url !== url && (!id || r.id !== id))].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}

function shortName(r: Recent) {
  try {
    const u = new URL(r.url);
    const file = decodeURIComponent(u.pathname.split("/").pop() || "");
    return r.kind === "gdrive" ? "فيديو Drive" : file || u.hostname;
  } catch { return r.url; }
}

const looksLikeLink = (s: string) => /^(https?:\/\/|www\.|youtu)/i.test(s.trim());

export function VideoPicker({ onPick, onCancel }: { onPick: (url: string) => void; onCancel?: () => void }) {
  const [url, setUrl] = useState("");
  const [recent, setRecent] = useState<Recent[]>([]);
  const [clipFailed, setClipFailed] = useState(false);

  useEffect(() => {
    setRecent(readRecent());
  }, []);

  async function pasteAndPlay() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (looksLikeLink(text)) { onPick(text); return; }
    } catch {}
    // المتصفّح لم يسمح بقراءة الحافظة (أو ليس فيها رابط): نعود إلى الحقل.
    setClipFailed(true);
    document.getElementById("bz-video-url")?.focus();
  }

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-black p-4 text-white">
      <div className="text-center">
        <div className="text-base font-extrabold">ماذا ستشاهدون معاً؟</div>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-[11px] font-bold">
          <span className="rounded-full bg-white/10 px-2.5 py-1">▶ YouTube</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1">🔗 Google Drive</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1">🎬 رابط MP4</span>
        </div>
        <div className="mt-1.5 text-xs text-white/60">يبدأ عند الجميع في اللحظة نفسها</div>
      </div>

      <div className="flex w-full max-w-md flex-col gap-2">
        <button
          type="button"
          onClick={pasteAndPlay}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--bz-blue,#2563eb)] text-sm font-extrabold text-white shadow-lg transition active:scale-[.98]"
        >
          📋 الصق الرابط وشغّل
        </button>
        <div className="flex gap-2">
          <input
            id="bz-video-url"
            value={url}
            dir="ltr"
            onChange={(e) => {
              const v = e.target.value;
              setUrl(v);
              // لصق رابط كامل يشغّله مباشرة — لا حاجة لزرّ ثانٍ
              if (v.length - url.length > 8 && looksLikeLink(v)) onPick(v.trim());
            }}
            onKeyDown={(e) => e.key === "Enter" && url.trim() && onPick(url.trim())}
            placeholder="رابط YouTube أو Drive أو MP4"
            className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
          />
          <button
            type="button"
            disabled={!url.trim()}
            onClick={() => onPick(url.trim())}
            className="h-11 shrink-0 rounded-xl bg-white/15 px-4 text-sm font-bold disabled:opacity-40"
          >
            تشغيل
          </button>
        </div>
        {clipFailed && (
          <div className="text-center text-[11px] text-white/60">الصق الرابط في الحقل (ضغطة مطوّلة ← لصق) ويبدأ وحده.</div>
        )}
        <a
          href="https://www.youtube.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-center text-xs font-bold text-white/70 underline-offset-4 hover:underline"
        >
          ابحث عن فيديو في YouTube ثمّ انسخ رابطه ↗
        </a>
        {onCancel && (
          <button type="button" onClick={onCancel} className="text-xs font-bold text-white/50 hover:text-white">
            إلغاء — متابعة الفيديو الحالي
          </button>
        )}
      </div>

      {recent.length > 0 && (
        <div className="w-full max-w-2xl">
          <div className="mb-2 text-xs font-bold text-white/60">شوهدت مؤخّراً</div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recent.map((r) => (
              <button
                key={r.url}
                type="button"
                onClick={() => onPick(r.url)}
                className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10 transition active:scale-95"
                title="شغّل للجميع"
              >
                {r.kind === "youtube" && r.id ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`https://i.ytimg.com/vi/${r.id}/mqdefault.jpg`} alt="" className="h-full w-full object-cover" loading="lazy" />
                    <span className="absolute inset-0 grid place-items-center bg-black/25 text-2xl">▶</span>
                  </>
                ) : (
                  <span className="flex h-full w-full flex-col items-center justify-center gap-1 bg-white/10 p-2 text-center">
                    <span className="text-2xl">{r.kind === "gdrive" ? "🔗" : "🎬"}</span>
                    <span dir="ltr" className="w-full truncate text-[10px] text-white/70">{shortName(r)}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
