"use client";
import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark, faSpinner, faGlobe, faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { auth } from "@/lib/firebase/config";

/* ════════════════════════════════════════════════════════════
   نشر مصدر من المكتبة صفحةً عامّة في محرّكات البحث — للأدمن وحده

   الحفظ عبر `/api/library/seo` (يتحقّق من الدور على الخادم). العدّادات
   إرشاد لا قيد: عنوان النتائج حتى ~60 حرفاً يظهر كاملاً في Google،
   والوصف 120–160. والخادم يرفض النشر إن كانت الصفحة فقيرة.
   ════════════════════════════════════════════════════════════ */

/** بعد إضافة مصدر مجّاني أو تعديله: تحديث صفحته العامّة وإبلاغ IndexNow.
    لا ينتظره أحد ولا يُظهر خطأً — الخريطة تلتقط الصفحة على كلّ حال. */
export function notifyLibrarySeo(id: string): void {
  void (async () => {
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) return;
      await fetch("/api/library/seo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, action: "notify", id }) });
    } catch { /* غير حرج */ }
  })();
}

type Seo = {
  slug: string; seoTitle: string; h1: string; description: string; body: string;
  contents: string; source: string; streams: string; keywords: string; published: boolean;
};

/* بلا سجلّ: الصفحة منشورة تلقائياً بنصّ مولَّد من بيانات المصدر */
const EMPTY: Seo = { slug: "", seoTitle: "", h1: "", description: "", body: "", contents: "", source: "", streams: "", keywords: "", published: true };

function Counter({ n, min, max }: { n: number; min: number; max: number }) {
  const ok = n >= min && n <= max;
  return <span className={`text-[11px] font-bold ${ok ? "text-emerald-600" : "text-amber-600"}`}>{n} / {min}–{max}</span>;
}

export function LibrarySeoEditor({ entryId, entryTitle, onClose }: { entryId: string; entryTitle: string; onClose: () => void }) {
  const [seo, setSeo] = useState<Seo>({ ...EMPTY, h1: entryTitle });
  const [loading, setLoading] = useState(true);
  const [hasRecord, setHasRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; url?: string } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        const res = await fetch("/api/library/seo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, action: "get", id: entryId }) });
        const data = await res.json();
        if (!alive) return;
        if (!data.ok) { setMsg({ ok: false, text: data.error || "تعذّر التحميل." }); return; }
        const s = data.seo;
        setHasRecord(!!s);
        if (s) setSeo({
          slug: s.slug ?? "", seoTitle: s.seoTitle ?? "", h1: s.h1 ?? entryTitle, description: s.description ?? "", body: s.body ?? "",
          contents: (s.contents ?? []).join("\n"), source: s.source ?? "", streams: (s.streams ?? []).join("، "),
          keywords: (s.keywords ?? []).join("، "), published: !!s.published,
        });
      } catch { if (alive) setMsg({ ok: false, text: "تعذّر الاتصال بالخادم." }); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [entryId, entryTitle]);

  async function save(published: boolean) {
    setSaving(true); setMsg(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const split = (v: string, re: RegExp) => v.split(re).map((x) => x.trim()).filter(Boolean);
      const item = {
        id: entryId, slug: seo.slug, seoTitle: seo.seoTitle, h1: seo.h1, description: seo.description, body: seo.body,
        contents: split(seo.contents, /\n/), source: seo.source, streams: split(seo.streams, /[،,]/), keywords: split(seo.keywords, /[،,]/), published,
      };
      const res = await fetch("/api/library/seo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, action: "save", items: [item] }) });
      const data = await res.json();
      const r = data.results?.[0];
      if (r?.ok) {
        setSeo((s) => ({ ...s, published }));
        setHasRecord(true);
        setMsg({ ok: true, text: published ? "نُشرت الصفحة وأُبلغت محرّكات البحث." : "حُفظ — الصفحة غير منشورة.", url: published ? r.url : undefined });
      } else setMsg({ ok: false, text: r?.error || data.error || "تعذّر الحفظ." });
    } catch { setMsg({ ok: false, text: "تعذّر الاتصال بالخادم." }); }
    finally { setSaving(false); }
  }

  const field = "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";
  const set = (k: keyof Seo) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setSeo((s) => ({ ...s, [k]: e.target.value }));

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-surface p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-bold"><FontAwesomeIcon icon={faGlobe} className="h-4 w-4 text-primary" /> صفحة عامّة في Google</h3>
          <button onClick={onClose} className="text-text-muted hover:text-danger" aria-label="إغلاق"><FontAwesomeIcon icon={faXmark} className="h-5 w-5" /></button>
        </div>
        {loading ? (
          <div className="py-10 text-center text-text-muted"><FontAwesomeIcon icon={faSpinner} className="h-5 w-5 animate-spin" /></div>
        ) : (
          <div className="space-y-3">
            {!hasRecord && (
              <p className="rounded-xl bg-primary/10 px-3 py-2 text-xs leading-6 text-primary">
                هذا المصدر منشور تلقائياً بصفحة مولَّدة من عنوانه ووصفه. اكتب هنا عنواناً ونصّاً أفضل ليحلّ محلّها، أو أخفِ الصفحة.
              </p>
            )}
            <label className="block text-xs font-bold">الرابط: baczone.app/resources/<span dir="ltr">{seo.slug || "…"}</span>
              <input dir="ltr" value={seo.slug} onChange={(e) => setSeo((s) => ({ ...s, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-{2,}/g, "-") }))} placeholder="math-sequences-summary-bac-2027" className={`${field} mt-1`} />
            </label>
            <label className="block text-xs font-bold"><span className="flex justify-between">عنوان نتائج البحث <Counter n={seo.seoTitle.length} min={30} max={65} /></span>
              <input value={seo.seoTitle} onChange={set("seoTitle")} placeholder="ملخص المتتاليات العددية بكالوريا 2027 PDF | BacZone" className={`${field} mt-1`} />
            </label>
            <label className="block text-xs font-bold">العنوان داخل الصفحة (H1)
              <input value={seo.h1} onChange={set("h1")} className={`${field} mt-1`} />
            </label>
            <label className="block text-xs font-bold"><span className="flex justify-between">الوصف <Counter n={seo.description.length} min={120} max={160} /></span>
              <textarea value={seo.description} onChange={set("description")} rows={2} className={`${field} mt-1`} />
            </label>
            <label className="block text-xs font-bold"><span className="flex justify-between">نصّ الصفحة (فقرات يفصلها سطر فارغ، «- » لقائمة، «## » لعنوان) <Counter n={seo.body.length} min={400} max={6000} /></span>
              <textarea value={seo.body} onChange={set("body")} rows={8} className={`${field} mt-1`} />
            </label>
            <label className="block text-xs font-bold">محتوى الملفّ/المجلّد (سطر لكلّ ملفّ)
              <textarea value={seo.contents} onChange={set("contents")} rows={3} className={`${field} mt-1`} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold">المصدر / الإعداد
                <input value={seo.source} onChange={set("source")} placeholder="الأستاذ … / سلسلة …" className={`${field} mt-1`} />
              </label>
              <label className="block text-xs font-bold">الشعب (مفصولة بفاصلة)
                <input value={seo.streams} onChange={set("streams")} placeholder="علوم تجريبية، رياضيات" className={`${field} mt-1`} />
              </label>
            </div>
            <label className="block text-xs font-bold">كلمات مفتاحية (مفصولة بفاصلة)
              <input value={seo.keywords} onChange={set("keywords")} className={`${field} mt-1`} />
            </label>
            {msg && (
              <p className={`rounded-xl px-3 py-2 text-xs font-bold ${msg.ok ? "bg-emerald-500/10 text-emerald-700" : "bg-danger/10 text-danger"}`}>
                {msg.text}{" "}
                {msg.url && <a href={msg.url} target="_blank" rel="noopener" className="underline">فتح الصفحة <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="h-2.5 w-2.5" /></a>}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <button disabled={saving} onClick={() => save(true)} className="flex-1 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {saving ? <FontAwesomeIcon icon={faSpinner} className="h-4 w-4 animate-spin" /> : hasRecord && seo.published ? "حفظ وتحديث الصفحة" : hasRecord ? "إعادة النشر" : "نشر بهذا النصّ"}
              </button>
              {seo.published && (
                <button disabled={saving} onClick={() => save(false)} title="إخراج الصفحة من الموقع ومن خريطة محرّكات البحث" className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-text-muted hover:border-danger hover:text-danger disabled:opacity-50">إخفاء الصفحة</button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
