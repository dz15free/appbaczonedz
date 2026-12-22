"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck, faFilePdf, faLightbulb, faStopwatch, faChevronDown, faArrowUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { faCircle } from "@fortawesome/free-regular-svg-icons";
import {
  loadCatalog, readSavedStream, saveStream, sessionLabel, usePapersDone, type Catalog, type Paper,
} from "@/features/annales/annales";

/* ════════════════════════════════════════════════════════════
   تصفّح الحوليات: الشعبة ← المادّة ← الدورات.
   لكلّ موضوع: فتحه، فتح حلّه، «أنجزته»، أو التدرّب عليه بالتوقيت.
════════════════════════════════════════════════════════════ */

function Bar({ value }: { value: number }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-[rgb(42_39_216/.1)]" aria-hidden>
      <span className="block h-full rounded-full bg-[#2A27D8] transition-[width]" style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  );
}

function PaperRow({ p, done, onToggle }: { p: Paper; done: boolean; onToggle: () => void }) {
  return (
    <li className={`flex flex-wrap items-center gap-2.5 rounded-2xl border px-3.5 py-3 transition sm:flex-nowrap ${
      done ? "border-[#2A27D8]/25 bg-[rgb(42_39_216/.04)]" : "border-[var(--bz-line,#E0E4EF)] bg-[var(--bz-surface,#fff)]"
    }`}>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={done}
        aria-label={done ? `إلغاء «أنجزته» — ${sessionLabel(p.session)}` : `أنجزته — ${sessionLabel(p.session)}`}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl transition active:scale-95"
      >
        <FontAwesomeIcon icon={done ? faCircleCheck : faCircle} className={`h-[22px] w-[22px] ${done ? "text-[#2A27D8]" : "text-[var(--bz-ink-3,#9aa0b8)]"}`} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-extrabold text-[var(--bz-ink,#14143a)]">بكالوريا {sessionLabel(p.session)}</p>
        <p className="text-[11.5px] text-[var(--bz-ink-2,#5b5f7a)]">
          {p.solution ? "الموضوع والحلّ في ملفّين" : p.solutionInPaper ? "الحلّ في آخر ملفّ الموضوع" : "الموضوع فقط — الحلّ غير متوفّر"}
          {done && <span className="ms-1.5 font-bold text-[#2A27D8]">· أنجزته</span>}
        </p>
      </div>
      <div className="flex w-full shrink-0 flex-wrap gap-1.5 sm:w-auto">
        <a href={p.links[0]} target="_blank" rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2A27D8] px-3.5 text-[12.5px] font-bold text-white transition hover:brightness-110">
          <FontAwesomeIcon icon={faFilePdf} className="h-3.5 w-3.5" /> الموضوع
        </a>
        {p.solution && (
          <a href={p.solution} target="_blank" rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2A27D8]/30 px-3.5 text-[12.5px] font-bold text-[#2A27D8] transition hover:bg-[rgb(42_39_216/.06)]">
            <FontAwesomeIcon icon={faLightbulb} className="h-3.5 w-3.5" /> الحلّ
          </a>
        )}
        {p.links.slice(1).map((l, i) => (
          <a key={l} href={l} target="_blank" rel="noopener noreferrer" title="نسخة بديلة لنفس الموضوع"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--bz-line,#E0E4EF)] px-3 text-[12px] font-bold text-[var(--bz-ink-2,#5b5f7a)] hover:bg-black/[.03]">
            <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="h-3 w-3" /> نسخة {i + 2}
          </a>
        ))}
      </div>
    </li>
  );
}

export function AnnalesBrowser() {
  const [cat, setCat] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [stream, setStream] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { done, toggle } = usePapersDone();

  useEffect(() => {
    loadCatalog().then((c) => {
      setCat(c);
      const saved = readSavedStream();
      setStream(saved && c.streams.includes(saved) ? saved : c.streams[0] ?? null);
    }).catch(() => setFailed(true));
  }, []);

  const papers = useMemo(() => (cat && stream ? cat.papers.filter((p) => p.stream === stream) : []), [cat, stream]);
  /* المواد بترتيب أوّل ظهورها في الجدول — الأساسية أوّلاً، كما في التطبيق */
  const subjects = useMemo(() => {
    const m = new Map<string, Paper[]>();
    for (const p of papers) m.set(p.subject, [...(m.get(p.subject) ?? []), p]);
    return [...m.entries()];
  }, [papers]);
  const doneCount = papers.filter((p) => done.has(p.id)).length;

  if (failed) return <p className="py-16 text-center text-sm text-[var(--bz-ink-2)]">تعذّر تحميل الحوليات. تحقّق من الاتصال وأعد المحاولة.</p>;
  if (!cat || !stream) return <p className="py-16 text-center text-sm text-[var(--bz-ink-2)]">جارٍ تحميل الحوليات…</p>;

  return (
    <div>
      {/* الشعبة */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="الشعبة">
        {cat.streams.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={s === stream}
            onClick={() => { setStream(s); saveStream(s); setOpen(null); }}
            className={`h-10 rounded-full border px-4 text-[13px] font-bold transition ${
              s === stream ? "border-[#2A27D8] bg-[#2A27D8] text-white" : "border-[var(--bz-line,#E0E4EF)] bg-[var(--bz-surface,#fff)] text-[var(--bz-ink,#14143a)] hover:border-[#2A27D8]/40"
            }`}>
            {s}
          </button>
        ))}
      </div>

      {/* التقدّم في الشعبة */}
      <div className="mt-5 rounded-2xl border border-[var(--bz-line,#E0E4EF)] bg-[var(--bz-surface,#fff)] p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[15px] font-extrabold text-[var(--bz-ink,#14143a)]">حوليات {stream}</p>
          <p className="text-[12.5px] font-bold text-[var(--bz-ink-2,#5b5f7a)]">أنجزت <b className="text-[#2A27D8]">{doneCount}</b> من {papers.length} موضوعاً</p>
        </div>
        <div className="mt-2.5"><Bar value={papers.length ? doneCount / papers.length : 0} /></div>
        <p className="mt-2 text-[11.5px] text-[var(--bz-ink-3,#8a90a8)]">علامة «أنجزته» تُحفظ في هذا المتصفّح.</p>
      </div>

      {/* المواد */}
      <div className="mt-4 space-y-2.5">
        {subjects.map(([subject, list]) => {
          const d = list.filter((p) => done.has(p.id)).length;
          const isOpen = open === subject;
          return (
            <section key={subject} className="overflow-hidden rounded-2xl border border-[var(--bz-line,#E0E4EF)] bg-[var(--bz-surface,#fff)]">
              <button type="button" onClick={() => setOpen(isOpen ? null : subject)} aria-expanded={isOpen}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-start transition hover:bg-black/[.015]">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-extrabold text-[var(--bz-ink,#14143a)]">{subject}</h2>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <div className="w-28 sm:w-40"><Bar value={list.length ? d / list.length : 0} /></div>
                    <span className="text-[11.5px] font-bold text-[var(--bz-ink-2,#5b5f7a)]">{d}/{list.length}</span>
                  </div>
                </div>
                <FontAwesomeIcon icon={faChevronDown} className={`h-3.5 w-3.5 text-[var(--bz-ink-3,#8a90a8)] transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && (
                <div className="border-t border-[var(--bz-line,#E0E4EF)] p-3">
                  <ul className="space-y-2">
                    {list.map((p) => <PaperRow key={p.id} p={p} done={done.has(p.id)} onToggle={() => toggle(p.id)} />)}
                  </ul>
                  <Link href="/tools/exam-simulator"
                    className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#2A27D8]/35 py-2.5 text-[12.5px] font-bold text-[#2A27D8] hover:bg-[rgb(42_39_216/.04)]">
                    <FontAwesomeIcon icon={faStopwatch} className="h-3.5 w-3.5" /> تدرّب على موضوع من {subject} بالتوقيت الرسمي
                  </Link>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
