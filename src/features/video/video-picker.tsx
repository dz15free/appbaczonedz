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

/* قنوات أساتذة البكالوريا الجزائرية المعروفة — تصفّحها يكلّف وحدتين فقط بدل 100 للبحث.
   المعرّفات من YouTube نفسه، وكلّها قنوات جزائرية (البلد المعلن في القناة أو وصفها)،
   القناة الرسمية الأكبر لكلّ أستاذ. */
type Channel = { id: string; name: string; subject: string };
const CHANNELS: Channel[] = [
  { id: "UCqNApt8CUzeR92CKm4nYuMg", name: "الأستاذ نورالدين", subject: "رياضيات" },
  { id: "UCeTOE3u-rzXJfKtIfRjVg3A", name: "الأستاذ جوفر", subject: "رياضيات" },
  { id: "UC3rfCuEoYPoQE0btxuntGWg", name: "الأستاذ دقيش علي", subject: "رياضيات" },
  { id: "UCKcdQO5d1C92riExgJYYprg", name: "الأستاذة شيماء", subject: "رياضيات" },
  { id: "UCvkm4MWRkAWbp34RU2kO_SA", name: "الأستاذ بوسيف", subject: "رياضيات" },
  { id: "UChwRLvVhjOMQKo8d7_iJ6tQ", name: "الأستاذ عبد اللطيف", subject: "فيزياء" },
  { id: "UCs-Tn4cl0Mo0b6jx8tYDuxQ", name: "الأستاذ عبد الله", subject: "فيزياء" },
  { id: "UCcJBohmdLpXnguXJteif1IA", name: "الأستاذ دقيش إبراهيم", subject: "فيزياء" },
  { id: "UCCc-xfB4sX9YoYy3oJ4vcEg", name: "الأستاذ حلفاوي فارس", subject: "فيزياء" },
  { id: "UC9HbDgq2CGZwnsXozedzbwg", name: "الأستاذ طيايبة", subject: "فيزياء" },
  { id: "UCuJqXbrblfKeO9fa82a7KHQ", name: "الأستاذة كتفي شريف زينة", subject: "علوم" },
  { id: "UC0BE1aNXDWxcJqIVCBqN3rg", name: "الأستاذ شاوش", subject: "علوم" },
  { id: "UCZ95AZy5FetaK1Y2JFcbm0Q", name: "Noureddine science", subject: "علوم" },
  { id: "UC86eaktFPyvirg2FmB2suEw", name: "الأستاذ بوبكر مبروك", subject: "عربية" },
  { id: "UCEpuRLQpVVre6nwaV6cRjrw", name: "الأستاذ شريفي", subject: "عربية" },
  { id: "UCCn4vb9YVBIvn7Qo33nU9kA", name: "الأستاذة سيلامي هبة", subject: "عربية" },
  { id: "UCf28Rovv5fEHdTliWmuGEXA", name: "الأستاذ شومان", subject: "عربية" },
  { id: "UCwy5nzYHV06XfP9iixv_BZA", name: "الأستاذ خليل سعيداني", subject: "فلسفة" },
  { id: "UC3jphI166GZc_fMhg6CKiyw", name: "الأستاذ هواري", subject: "فلسفة" },
  { id: "UCeyN7ipOQs6Ld4jEIMFAaKw", name: "الأستاذ بورنان", subject: "تاريخ وجغرافيا" },
  { id: "UC_4JcFVfzl5f5runRldZgtw", name: "الأستاذ قنشوبة", subject: "تاريخ وجغرافيا" },
  { id: "UCUMPr0RA7Dtxd9-NSUC7hBw", name: "الأستاذ محمد لعروق", subject: "تاريخ وجغرافيا" },
  { id: "UC1aEULeoYOKR4r3_4yangQw", name: "الأستاذة بوسعادي", subject: "علوم إسلامية" },
  { id: "UCo7e0-HkIPTaIbEDwPg7Eng", name: "الأستاذ موسلي", subject: "علوم إسلامية" },
  { id: "UC3vxMttKX9WoAYwdt6ZXmJA", name: "Prof Elnajahh", subject: "فرنسية" },
  { id: "UCE-8XGVGfNhks935Pg08t9A", name: "Sally Français", subject: "فرنسية" },
  { id: "UC2SW8pNexJOUf0HDEtFxdFA", name: "Reda Français", subject: "فرنسية" },
  { id: "UC1OxQheqDv1l0l7sj3HHqQQ", name: "Mr. Mansouri", subject: "فرنسية" },
  { id: "UCFQml7iXQiim65pRfOG3SKg", name: "Nasri English", subject: "إنجليزية" },
  { id: "UCZWnXQCYJIk9RyAm78r2L_w", name: "Amine English", subject: "إنجليزية" },
  { id: "UCwdGEFIzfux_v8KpHiM3O5Q", name: "English Yassmine", subject: "إنجليزية" },
  { id: "UCCAOxcqQwG1PzL3dYSkj8zg", name: "Mr Djiar", subject: "إنجليزية" },
  { id: "UCy7m7S-jwohn_xoQiLLBA6g", name: "Brahmi Allemand", subject: "ألمانية" },
  { id: "UC33cLXrA2DxIhY5Wk7-_dvg", name: "الأستاذ حريزي", subject: "ألمانية" },
  { id: "UCWqW11DHQQwng-502IyPkww", name: "Señor RiHi", subject: "إسبانية" },
  { id: "UCKXDmU2pApvNhIqMl36PE-Q", name: "الأستاذ عبد الفتاح", subject: "تسيير واقتصاد" },
  { id: "UCumht38AsuMAas18qLSDxiA", name: "الأستاذ عبد الكريم", subject: "تسيير واقتصاد" },
  { id: "UCJ3JtdhZIttdIBDDAtQsbWA", name: "الأستاذ يونس · كهربائية", subject: "تقني رياضي" },
  { id: "UCEodnxv5tYQrmJAeDgX6XzA", name: "الأستاذ رهواني · طرائق", subject: "تقني رياضي" },
  { id: "UCfKNwLYwNeCbv0D8SpKwxBw", name: "الأستاذ غالي · مدنية", subject: "تقني رياضي" },
  { id: "UCqoGCNw6BVVWAaxyZXHfTKw", name: "الأستاذ فيلالي · مدنية", subject: "تقني رياضي" },
  { id: "UC2YG4-LdC9zdgqT5VifqHFQ", name: "هندسة ميكانيكية", subject: "تقني رياضي" },
];
const SUBJECTS = ["الكل", ...Array.from(new Set(CHANNELS.map((c) => c.subject)))];

const SUGGEST = ["شرح الدوال الأسية بكالوريا", "الفيزياء بكالوريا 2026", "المتتاليات العددية", "علوم طبيعية بكالوريا", "منهجية المقالة الفلسفية"];

/* شعارات المصادر — رسوم بسيطة بألوان كلّ خدمة، لا صور خارجية */
function SourceMark({ kind }: { kind: Kind }) {
  if (kind === "youtube")
    return (
      <svg viewBox="0 0 28 20" className="h-7 w-10" aria-hidden="true">
        <rect width="28" height="20" rx="6" fill="#FF0033" />
        <path d="M11.3 6v8l7-4z" fill="#fff" />
      </svg>
    );
  if (kind === "gdrive")
    return (
      <svg viewBox="0 0 87.3 78" className="h-7 w-8" aria-hidden="true">
        <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
        <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5A9 9 0 0 0 0 53h27.5z" fill="#00ac47" />
        <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z" fill="#ea4335" />
        <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
        <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
        <path d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
      </svg>
    );
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="url(#bzmp4)" />
      <defs><linearGradient id="bzmp4" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#4F5FF2" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
      <path d="M8 9h12v10H8zM8 12h12M8 16h12M11 9v3M17 9v3M11 16v3M17 16v3" stroke="#fff" strokeWidth="1.4" fill="none" />
    </svg>
  );
}

const SOURCES: { id: Kind; label: string; sub: string }[] = [
  { id: "youtube", label: "YouTube", sub: "ابحث وشغّل" },
  { id: "gdrive", label: "Google Drive", sub: "رابط ملفّ" },
  { id: "direct", label: "رابط MP4", sub: "رابط مباشر" },
];

async function authHeader(): Promise<Record<string, string>> {
  try {
    const { getAuth } = await import("firebase/auth");
    const t = await getAuth().currentUser?.getIdToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch { return {}; }
}

export function VideoPicker({ onPick, onCancel }: { onPick: (url: string, title?: string) => void; onCancel?: () => void }) {
  const [tab, setTab] = useState<Kind>("youtube");
  const [recent, setRecent] = useState<Recent[]>([]);
  // البحث
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchOff, setSearchOff] = useState(false);
  const [searchErr, setSearchErr] = useState("");
  const lastQ = useRef("");
  const [channel, setChannel] = useState<Channel | null>(null);
  const [subj, setSubj] = useState("الكل");
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  // الروابط
  const [link, setLink] = useState("");
  const [clipFailed, setClipFailed] = useState(false);

  useEffect(() => { setRecent(readRecent()); }, []);

  // صور القنوات: طلب واحد للقائمة كلّها، مخزّن أسبوعاً على الخادم
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const res = await fetch(`/api/youtube/search?avatars=${CHANNELS.map((c) => c.id).join(",")}`, { headers: await authHeader() });
        const d = (await res.json()) as { avatars?: Record<string, string>; error?: string };
        if (off) return;
        if (res.status === 503 && d.error === "unavailable") setSearchOff(true);
        else if (d.avatars) setAvatars(d.avatars);
      } catch {}
    })();
    return () => { off = true; };
  }, []);

  async function load(url: string, failMsg: string) {
    setLoading(true); setSearchErr("");
    try {
      const res = await fetch(url, { headers: await authHeader() });
      const d = (await res.json()) as { items?: Result[]; error?: string };
      if (res.status === 503 && d.error === "unavailable") { setSearchOff(true); return; }
      if (!res.ok) {
        setSearchErr(d.error === "quota" ? "انتهت حصّة البحث لليوم — الصق رابط الفيديو مباشرة." : failMsg);
        return;
      }
      setResults(d.items ?? []);
    } catch {
      setSearchErr("تعذّر الاتصال — تحقّق من الإنترنت.");
    } finally { setLoading(false); }
  }

  function openChannel(c: Channel) {
    setChannel(c); setResults(null); lastQ.current = "";
    void load(`/api/youtube/search?channel=${c.id}`, "تعذّر جلب فيديوهات القناة. أعد المحاولة.");
  }

  function backHome() {
    setChannel(null); setResults(null); setSearchErr(""); setQ(""); lastQ.current = "";
  }

  async function search(term: string) {
    const t = term.trim();
    if (!t) return;
    if (looksLikeLink(t)) { onPick(t); return; }
    if (t === lastQ.current && results && !channel) return;
    lastQ.current = t;
    setChannel(null);
    await load(`/api/youtube/search?q=${encodeURIComponent(t)}`, "تعذّر البحث الآن. أعد المحاولة.");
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
    /* يتبع مظهر الغرفة (فاتح/داكن) بدل صندوق أسود ثابت */
    <div className="absolute inset-0 z-30 overflow-y-auto bg-background text-text-primary">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-6 pt-5 xl:max-w-4xl 2xl:max-w-5xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold leading-tight">ماذا ستشاهدون معاً؟</h2>
            <p className="mt-0.5 text-xs text-text-muted">يبدأ عند الجميع في اللحظة نفسها</p>
          </div>
          {onCancel && (
            <button type="button" onClick={onCancel} className="shrink-0 rounded-full border border-border px-3.5 py-1.5 text-xs font-bold text-text-muted transition hover:text-text-primary">
              إلغاء
            </button>
          )}
        </div>

        {/* المصادر: بطاقات كبيرة بألوان كلّ خدمة */}
        <div className="grid grid-cols-3 gap-2" role="tablist">
          {SOURCES.map((src) => {
            const on = tab === src.id;
            return (
              <button
                key={src.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => { setTab(src.id); setClipFailed(false); }}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 transition active:scale-[.98] ${
                  on ? "border-primary bg-primary/[.07] shadow-sm ring-1 ring-primary" : "border-border bg-surface hover:border-primary/40"}`}
              >
                <SourceMark kind={src.id} />
                <span className="text-[13px] font-extrabold leading-none">{src.label}</span>
                <span className="text-[10.5px] text-text-muted">{src.sub}</span>
              </button>
            );
          })}
        </div>

        {showSearch ? (
          <>
            <form onSubmit={(e) => { e.preventDefault(); void search(q); }} className="sticky top-0 z-10 -mx-4 bg-background px-4 py-1">
              <div className="flex h-12 items-center gap-2 rounded-full border border-border bg-surface pe-1.5 ps-4 shadow-sm focus-within:border-primary">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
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
                  className="h-full min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-text-muted focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="بحث"
                  disabled={!q.trim() || loading}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FF0033] text-white transition disabled:opacity-35"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 rotate-180" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>
              </div>
            </form>

            {(channel || results) && (
              <div className="-mt-1 flex items-center gap-2">
                <button type="button" onClick={backHome} className="flex h-8 items-center gap-1 rounded-full border border-border px-3 text-xs font-bold text-text-muted transition hover:text-text-primary">
                  <span aria-hidden="true">→</span> الرجوع
                </button>
                {channel && (
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar c={channel} src={avatars[channel.id]} size={28} />
                    <span className="truncate text-sm font-extrabold">{channel.name}</span>
                    <span className="shrink-0 text-[11px] text-text-muted">· أحدث الفيديوهات</span>
                  </span>
                )}
              </div>
            )}

            {loading && <ResultSkeleton />}
            {!loading && searchErr && <p className="py-6 text-center text-sm text-text-muted">{searchErr}</p>}

            {!loading && !searchErr && results && (
              results.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">{channel ? "لا فيديوهات طويلة حديثة في هذه القناة." : "لا نتائج — جرّب كلمات أخرى."}</p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onPick(`https://www.youtube.com/watch?v=${r.id}`, r.title)}
                      className="group text-start"
                      title="شغّل للجميع"
                    >
                      <span className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-surface shadow-sm">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={r.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                        {r.duration && (
                          <span className="absolute bottom-2 end-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white" dir="ltr">{r.duration}</span>
                        )}
                        <span className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/25 group-active:bg-black/25">
                          <span className="grid h-12 w-12 scale-90 place-items-center rounded-full bg-white/95 text-[#0b0d14] opacity-0 shadow-lg transition group-hover:scale-100 group-hover:opacity-100">▶</span>
                        </span>
                      </span>
                      <span className="mt-2 line-clamp-2 block text-[14px] font-bold leading-snug">{r.title}</span>
                      <span className="mt-0.5 block truncate text-[12px] text-text-muted">{r.channel}</span>
                    </button>
                  ))}
                </div>
              )
            )}

            {!loading && !results && !searchErr && !channel && (
              <>
                <div>
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="text-xs font-bold text-text-muted">قنوات الأساتذة</span>
                    <span className="text-[10.5px] text-text-muted">اضغط لترى أحدث الفيديوهات</span>
                  </div>
                  <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {SUBJECTS.map((x) => (
                      <button
                        key={x}
                        type="button"
                        onClick={() => setSubj(x)}
                        className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-bold transition ${
                          subj === x ? "bg-text-primary text-background" : "bg-surface text-text-muted ring-1 ring-border hover:text-text-primary"}`}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                  <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {CHANNELS.filter((c) => subj === "الكل" || c.subject === subj).map((c) => (
                      <button key={c.id} type="button" onClick={() => openChannel(c)} className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5 text-center">
                        <Avatar c={c} src={avatars[c.id]} size={60} />
                        <span className="line-clamp-2 text-[11px] font-bold leading-tight">{c.name.replace(/^الأستاذة? /, "")}</span>
                        <span className="-mt-1 rounded-full bg-surface px-1.5 text-[9.5px] font-semibold text-text-muted ring-1 ring-border">{c.subject}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs font-bold text-text-muted">اقتراحات</div>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGEST.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { setQ(s); void search(s); }}
                        className="rounded-full border border-border bg-surface px-3 py-1.5 text-[12.5px] font-semibold transition hover:border-primary hover:text-primary"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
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
      ? "في Drive: مشاركة ← «أيّ شخص لديه الرابط» ← نسخ الرابط."
      : kind === "direct"
        ? "رابط مباشر ينتهي بـ ‎.mp4‎ — قد يكون أبطأ من YouTube حسب الاستضافة."
        : "الصق رابط فيديو YouTube.";
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-border bg-surface p-3">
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
            className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm placeholder:text-text-muted focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            disabled={!link.trim()}
            onClick={() => onPick(link.trim())}
            className="h-12 shrink-0 rounded-xl bg-primary px-5 text-sm font-extrabold text-white disabled:opacity-40"
          >
            تشغيل
          </button>
        </div>
        <button
          type="button"
          onClick={pasteAndPlay}
          className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-[13px] font-bold text-text-muted transition hover:border-primary hover:text-primary"
        >
          📋 الصق من الحافظة وشغّل
        </button>
        <p className="mt-2 text-center text-[11.5px] leading-relaxed text-text-muted">
          {clipFailed ? "الصق الرابط في الحقل (ضغطة مطوّلة ← لصق) ويبدأ وحده." : hint}
        </p>
      </div>
      <RecentRow recent={recent} onPick={onPick} />
    </div>
  );
}

function RecentRow({ recent, onPick }: { recent: Recent[]; onPick: (u: string) => void }) {
  if (!recent.length) return null;
  return (
    <div>
      <div className="mb-2 text-xs font-bold text-text-muted">شوهدت مؤخّراً</div>
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {recent.map((r) => (
          <button
            key={r.url}
            type="button"
            onClick={() => onPick(r.url)}
            className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-xl border border-border bg-surface transition active:scale-95"
            title="شغّل للجميع"
          >
            {r.kind === "youtube" && r.id ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${r.id}/mqdefault.jpg`} alt="" className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute inset-0 grid place-items-center bg-black/20 text-xl text-white">▶</span>
              </>
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-2 text-center">
                <SourceMark kind={r.kind} />
                <span dir="ltr" className="w-full truncate text-[10px] text-text-muted">{shortName(r)}</span>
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
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="جارٍ البحث">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i}>
          <div className="aspect-video w-full animate-pulse rounded-2xl bg-surface" />
          <div className="mt-2 h-3 w-11/12 animate-pulse rounded bg-surface" />
          <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-surface" />
        </div>
      ))}
    </div>
  );
}

function Avatar({ c, src, size }: { c: Channel; src?: string; size: number }) {
  const letter = c.name.replace(/^الأستاذة? /, "").trim().charAt(0);
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-[#7C3AED] font-extrabold text-white ring-2 ring-border transition group-hover:ring-primary group-active:scale-95"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
      ) : letter}
    </span>
  );
}
