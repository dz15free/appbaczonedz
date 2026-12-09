"use client";

/* ════════════════════════════════════════════════════════════════
   منتقي الفيديو — ما يراه المالك على مسرح فارغ (أو عند «تغيير الفيديو»).

   المسرح نفسه هو المنتقي، بثلاث علامات:
   • YouTube: بحث داخل الغرفة كغرف المشاهدة الجماعية — نتائج بصورها
     ومدّتها، ضغطة واحدة تشغّل للجميع. ولصق رابط في خانة البحث يشغّله
     مباشرة. قبل البحث: «شوهدت مؤخّراً» واقتراحات للبكالوريا.
   • Google Drive / MP4: لصق الرابط يشغّله وحده، مع شرح قصير لما يلزم.
   إن لم يكن البحث مفعّلاً على الخادم يختفي بهدوء ويبقى اللصق.
   «شوهدت مؤخّراً» محفوظة في الجهاز وحده.
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from "react";

const KEY = "bz-recent-videos";
const MAX = 8;

type Kind = "youtube" | "gdrive" | "direct";
/** `id` لـYouTube (للصورة المصغّرة)، و`url` للرابط الذي يُعاد تشغيله. */
type Recent = { url: string; kind: Kind; id?: string; t: number };
type Result = { id: string; title: string; channel: string; thumb: string; duration: string };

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

const SUGGEST = ["شرح الدوال الأسية بكالوريا", "الفيزياء بكالوريا 2026", "المتتاليات العددية", "علوم طبيعية بكالوريا", "منهجية المقالة الفلسفية"];

const TABS: { id: Kind; label: string; icon: string }[] = [
  { id: "youtube", label: "YouTube", icon: "▶" },
  { id: "gdrive", label: "Drive", icon: "🔗" },
  { id: "direct", label: "MP4", icon: "🎬" },
];

async function authHeader(): Promise<Record<string, string>> {
  try {
    const { getAuth } = await import("firebase/auth");
    const t = await getAuth().currentUser?.getIdToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch { return {}; }
}

export function VideoPicker({ onPick, onCancel }: { onPick: (url: string) => void; onCancel?: () => void }) {
  const [tab, setTab] = useState<Kind>("youtube");
  const [recent, setRecent] = useState<Recent[]>([]);
  // البحث
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchOff, setSearchOff] = useState(false);
  const [searchErr, setSearchErr] = useState("");
  const lastQ = useRef("");
  // الروابط
  const [link, setLink] = useState("");
  const [clipFailed, setClipFailed] = useState(false);

  useEffect(() => { setRecent(readRecent()); }, []);

  async function search(term: string) {
    const t = term.trim();
    if (!t) return;
    if (looksLikeLink(t)) { onPick(t); return; }
    if (t === lastQ.current && results) return;
    lastQ.current = t;
    setLoading(true); setSearchErr("");
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(t)}`, { headers: await authHeader() });
      const d = (await res.json()) as { items?: Result[]; error?: string };
      if (res.status === 503 && d.error === "unavailable") { setSearchOff(true); return; }
      if (!res.ok) {
        setSearchErr(d.error === "quota" ? "انتهت حصّة البحث لليوم — الصق رابط الفيديو مباشرة." : "تعذّر البحث الآن. أعد المحاولة.");
        return;
      }
      setResults(d.items ?? []);
    } catch {
      setSearchErr("تعذّر البحث — تحقّق من الاتصال.");
    } finally { setLoading(false); }
  }

  async function pasteAndPlay() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (looksLikeLink(text)) { onPick(text); return; }
    } catch {}
    setClipFailed(true);
    document.getElementById("bz-video-url")?.focus();
  }

  const showSearch = tab === "youtube" && !searchOff;

  return (
    <div className="absolute inset-0 z-30 flex flex-col overflow-hidden bg-[#0b0d14] text-white">
      {/* الرأس: العلامات الثلاث + إلغاء */}
      <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3 py-2.5">
        <div className="flex flex-1 gap-1 rounded-full bg-white/[.07] p-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => { setTab(t.id); setClipFailed(false); }}
              className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition ${
                tab === t.id ? "bg-white text-[#0b0d14] shadow" : "text-white/70 hover:text-white"}`}
            >
              <span aria-hidden="true" className={t.id === "youtube" && tab === t.id ? "text-[#ff0033]" : ""}>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} className="h-9 shrink-0 rounded-full px-3 text-xs font-bold text-white/60 hover:bg-white/10 hover:text-white">
            إلغاء
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3">
        {showSearch ? (
          <>
            <form
              onSubmit={(e) => { e.preventDefault(); void search(q); }}
              className="sticky top-0 z-10 -mx-3 mb-3 bg-[#0b0d14] px-3 pb-2"
            >
              <div className="flex h-12 items-center gap-2 rounded-2xl border border-white/10 bg-white/[.08] pe-1.5 ps-4 focus-within:border-white/30">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-white/50" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <input
                  value={q}
                  onChange={(e) => {
                    const v = e.target.value;
                    // لصق رابط YouTube في خانة البحث يشغّله مباشرة
                    if (v.length - q.length > 8 && looksLikeLink(v)) { onPick(v.trim()); return; }
                    setQ(v);
                  }}
                  enterKeyHint="search"
                  placeholder="ابحث في YouTube أو الصق رابطاً"
                  className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder:text-white/40 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!q.trim() || loading}
                  className="h-9 shrink-0 rounded-xl bg-[#ff0033] px-4 text-[13px] font-extrabold text-white transition disabled:opacity-40"
                >
                  بحث
                </button>
              </div>
            </form>

            {loading && <ResultSkeleton />}
            {!loading && searchErr && <p className="py-6 text-center text-sm text-white/60">{searchErr}</p>}

            {!loading && !searchErr && results && (
              results.length === 0 ? (
                <p className="py-6 text-center text-sm text-white/60">لا نتائج — جرّب كلمات أخرى.</p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {results.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onPick(`https://www.youtube.com/watch?v=${r.id}`)}
                      className="group flex gap-3 rounded-2xl p-1.5 text-start transition hover:bg-white/[.06] active:scale-[.99] sm:flex-col sm:gap-2"
                      title="شغّل للجميع"
                    >
                      <span className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-xl bg-white/5 sm:w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={r.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                        {r.duration && (
                          <span className="absolute bottom-1 end-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums" dir="ltr">{r.duration}</span>
                        )}
                        <span className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition group-hover:opacity-100">
                          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-[#0b0d14]">▶</span>
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 py-0.5">
                        <span className="line-clamp-2 text-[13.5px] font-bold leading-snug">{r.title}</span>
                        <span className="mt-1 block truncate text-[11.5px] text-white/50">{r.channel}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )
            )}

            {!loading && !results && !searchErr && (
              <>
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {SUGGEST.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => { setQ(s); void search(s); }}
                      className="rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-[12px] font-semibold text-white/80 transition hover:bg-white/[.12]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <RecentRow recent={recent} onPick={onPick} />
              </>
            )}
          </>
        ) : (
          <LinkTab
            kind={tab}
            link={link}
            setLink={setLink}
            onPick={onPick}
            pasteAndPlay={pasteAndPlay}
            clipFailed={clipFailed}
            recent={recent.filter((r) => tab === "youtube" || r.kind === tab)}
          />
        )}
      </div>
    </div>
  );
}

function LinkTab({ kind, link, setLink, onPick, pasteAndPlay, clipFailed, recent }: {
  kind: Kind; link: string; setLink: (s: string) => void; onPick: (u: string) => void;
  pasteAndPlay: () => void; clipFailed: boolean; recent: Recent[];
}) {
  const hint =
    kind === "gdrive"
      ? "شارك الملفّ في Drive بخيار «أيّ شخص لديه الرابط» ثمّ انسخ الرابط."
      : kind === "direct"
        ? "رابط مباشر ينتهي بـ ‎.mp4‎ — قد يكون أبطأ من YouTube حسب الاستضافة."
        : "الصق رابط فيديو YouTube.";
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-2.5 pt-4">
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
          value={link}
          dir="ltr"
          onChange={(e) => {
            const v = e.target.value;
            if (v.length - link.length > 8 && looksLikeLink(v)) { onPick(v.trim()); return; }
            setLink(v);
          }}
          onKeyDown={(e) => e.key === "Enter" && link.trim() && onPick(link.trim())}
          placeholder={kind === "gdrive" ? "https://drive.google.com/…" : kind === "direct" ? "https://…/video.mp4" : "https://youtube.com/…"}
          className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
        />
        <button
          type="button"
          disabled={!link.trim()}
          onClick={() => onPick(link.trim())}
          className="h-11 shrink-0 rounded-xl bg-white/15 px-4 text-sm font-bold disabled:opacity-40"
        >
          تشغيل
        </button>
      </div>
      <p className="text-center text-[11.5px] leading-relaxed text-white/55">
        {clipFailed ? "الصق الرابط في الحقل (ضغطة مطوّلة ← لصق) ويبدأ وحده." : hint}
      </p>
      <div className="pt-3"><RecentRow recent={recent} onPick={onPick} /></div>
    </div>
  );
}

function RecentRow({ recent, onPick }: { recent: Recent[]; onPick: (u: string) => void }) {
  if (!recent.length) return null;
  return (
    <div>
      <div className="mb-2 text-xs font-bold text-white/55">شوهدت مؤخّراً</div>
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
  );
}

function ResultSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3" aria-label="جارٍ البحث">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex gap-3 p-1.5 sm:flex-col sm:gap-2">
          <div className="aspect-video w-40 shrink-0 animate-pulse rounded-xl bg-white/[.07] sm:w-full" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3 w-11/12 animate-pulse rounded bg-white/[.07]" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-white/[.07]" />
          </div>
        </div>
      ))}
    </div>
  );
}
