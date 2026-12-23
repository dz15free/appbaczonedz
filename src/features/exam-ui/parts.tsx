"use client";

import "./exam.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { PdfPages, lockedDown } from "@/features/files/pdf-pages";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faAtom, faBook, faBrain, faCalculator, faChartLine, faCheck, faClock, faDna, faFlask, faGears, faBolt, faBuilding,
  faLandmark, faLanguage, faMagnifyingGlassMinus, faMagnifyingGlassPlus, faMoon, faScaleBalanced, faSquareRootVariable,
  faUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";

/* ════════════════════════════════════════════════════════════
   أجزاء قاعة الامتحان — لمحاكاة الغرفة والمحاكاة الفردية معاً

   كان لكلّ واحدة شكلها. التلميذ الذي تعوّد على قاعة يدخل الأخرى
   فيجد الساعة والموضوع والتسليم في مكانها.
   ════════════════════════════════════════════════════════════ */

/** «4 ساعات و30 دقيقة» */
export function durationText(min?: number | null): string {
  const m = Math.max(0, Math.round(Number(min) || 0)), h = Math.floor(m / 60), r = m % 60;
  const H = h === 1 ? "ساعة" : h === 2 ? "ساعتان" : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const R = r === 1 ? "دقيقة" : r === 2 ? "دقيقتان" : r <= 10 ? `${r} دقائق` : `${r} دقيقة`;
  return !h ? R : r ? `${H} و${R}` : H;
}

export function clockText(sec: number): string {
  const s = Math.max(0, Math.floor(sec)), two = (v: number) => String(v).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

const ICONS: [RegExp, IconDefinition][] = [
  [/كهربائية/, faBolt], [/مدنية/, faBuilding], [/ميكانيكية/, faGears], [/طرائق/, faFlask],
  [/رياضيات/, faSquareRootVariable], [/فيزيائية/, faAtom], [/طبيعية/, faDna], [/عربية/, faBook], [/إسلامية/, faMoon],
  [/اللغة/, faLanguage], [/تاريخ/, faLandmark], [/فلسفة/, faBrain], [/محاسبي/, faCalculator], [/اقتصاد/, faChartLine], [/قانون/, faScaleBalanced],
];
export const subjectIcon = (name: string): IconDefinition => ICONS.find(([r]) => r.test(name))?.[1] ?? faBook;

/** الساعة وتحتها ما مضى من الوقت */
export function Clock({ left, timeUp, paused }: { left: number; timeUp?: boolean; paused?: boolean }) {
  const s = timeUp ? "end" : paused ? "pause" : left <= 300 ? "last" : left <= 1800 ? "soon" : undefined;
  return (
    <div className="ex-clock" data-s={s} role="timer" aria-label={timeUp ? "انتهى الوقت" : `الوقت الباقي ${clockText(left)}`}>
      <small>{timeUp ? "انتهى الوقت" : paused ? "الوقت موقوف" : "الوقت الباقي"}</small>
      <strong dir="ltr">{clockText(timeUp ? 0 : left)}</strong>
    </div>
  );
}
export function TimeLine({ left, total }: { left: number; total: number }) {
  const p = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  return <div className="ex-line" data-last={left <= 300 || undefined} aria-hidden="true"><i style={{ width: `${p * 100}%` }} /></div>;
}

/** يقرؤها قارئ الشاشة مرّة في مواعيدها، لا كلّ ثانية */
export function TimeCalls({ left }: { left: number }) {
  const [say, setSay] = useState("");
  const was = useRef(left);
  useEffect(() => {
    for (const [s, t] of [[3600, "بقيت ساعة"], [1800, "بقيت نصف ساعة"], [300, "بقيت خمس دقائق"]] as const) if (was.current > s && left <= s) setSay(t);
    was.current = left;
  }, [left]);
  return <span className="ex-sr" role="status">{say}</span>;
}

export function Switch({ icon, label, hint, on, onChange }: { icon: IconDefinition; label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="ex-switch" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="ex-ico"><FontAwesomeIcon icon={icon} /></span>
      <span className="ex-switch-t"><b>{label}</b><small>{hint}</small></span>
      <i aria-hidden="true" />
    </button>
  );
}

export function Check({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" className="ex-check" role="checkbox" aria-checked={on} onClick={() => onChange(!on)}>
      <i aria-hidden="true">{on && <FontAwesomeIcon icon={faCheck} />}</i><span>{children}</span>
    </button>
  );
}

/** بطاقة الدخول: ما سيُمتحن فيه، قبل أن يبدأ الوقت */
export function Ticket({ subject, stream, topic, note, minutes, children }: { subject: string; stream: string; topic: string; note?: string; minutes: number; children?: ReactNode }) {
  return (
    <section className="ex-ticket" aria-label="بطاقة الدخول">
      <header><span className="ex-ico"><FontAwesomeIcon icon={subjectIcon(subject)} /></span><div><h3>{subject}</h3><p>{stream}</p></div></header>
      <dl>
        <div><dt>الموضوع</dt><dd>{topic}{note && <small>{note}</small>}</dd></div>
        <div><dt>المدّة</dt><dd>{durationText(minutes)}</dd></div>
      </dl>
      {children}
    </section>
  );
}

export function ExDialog({ icon, title, children, actions, onClose }: { icon: IconDefinition; title: string; children?: ReactNode; actions: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="ex-dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div>
        <span className="ex-ico"><FontAwesomeIcon icon={icon} /></span>
        <h3>{title}</h3>
        {children}
        <div data-foot>{actions}</div>
      </div>
    </div>
  );
}

/** ورقة الموضوع. ملفّ Drive لا يقول إن فشل، فالفتح في نافذة أخرى دائماً في المتناول */
export function PaperView({ url: main, label, solution, onOpen, cover, off }: {
  url: string; label: string; onOpen?: () => void; cover?: ReactNode; off?: boolean;
  /** للأستاذ وحده: ملفّ التصحيح، يبدّل إليه وهو يصحّح الأوراق */
  solution?: string | null;
}) {
  const [onSol, setOnSol] = useState(false);
  const two = !!solution && solution !== main;
  const url = two && onSol ? solution : main;
  const [zoom, setZoom] = useState(1);
  const [ready, setReady] = useState(false);
  /* PDF مباشر: نرسم صفحاته نحن. متصفّح أندرويد لا يعرضه داخل إطار، ومواقع كثيرة تمنع الإطار */
  const [raw, setRaw] = useState(true);
  useEffect(() => { setReady(false); setRaw(true); }, [url]);
  const pages = raw && /\.pdf($|\?)/i.test(url);
  const [locked, setLocked] = useState(false);
  useEffect(() => { setLocked(lockedDown()); }, []);
  const step = (d: number) => setZoom((z) => Math.min(2, Math.max(1, Math.round((z + d) * 10) / 10)));
  return (
    <div className="ex-paper" data-off={off || undefined}>
      <div className="ex-paper-bar">
        {two ? (
          <div className="ex-paper-tabs" role="group" aria-label="ما يُعرض هنا">
            <button type="button" aria-pressed={!onSol} onClick={() => setOnSol(false)}>الموضوع</button>
            <button type="button" aria-pressed={onSol} onClick={() => setOnSol(true)} title="يظهر عندك وحدك">التصحيح</button>
          </div>
        ) : <b>{label}</b>}
        <button type="button" onClick={() => step(-0.2)} disabled={zoom <= 1} aria-label="تصغير الموضوع"><FontAwesomeIcon icon={faMagnifyingGlassMinus} /></button>
        <button type="button" onClick={() => step(0.2)} disabled={zoom >= 2} aria-label="تكبير الموضوع"><FontAwesomeIcon icon={faMagnifyingGlassPlus} /></button>
        {!cover && <a href={url} target="_blank" rel="noopener noreferrer" onClick={onOpen}><FontAwesomeIcon icon={faUpRightFromSquare} /><span>نافذة أخرى</span></a>}
      </div>
      <div className="ex-paper-view" data-drive={!pages || undefined}>
        {pages ? (
          <div className="ex-pdf" tabIndex={0} aria-label={label}><div style={{ width: `${zoom * 100}%` }}><PdfPages key={url} src={url} fallbackHref={url} minWidth={1240} onOpen={onOpen} onFail={window.matchMedia("(pointer: coarse)").matches ? undefined : () => setRaw(false)} /></div></div>
        ) : <>
        {locked && <p className="ex-paper-lock">هاتفك في «نمط المنع» (Lockdown Mode) وقد لا يظهر الموضوع هنا. <a href={url.replace(/\/preview$/, "/view")} target="_blank" rel="noopener noreferrer" onClick={onOpen}>افتحه في نافذة أخرى</a></p>}
        {!ready && <p className="ex-paper-wait"><FontAwesomeIcon icon={faClock} />يُفتح الموضوع…</p>}
        <iframe key={url} src={url} title={label} allow="autoplay" onLoad={() => setReady(true)} style={{ transform: `scale(${zoom})`, height: `${100 / zoom}%` }} />
        </>}
        {cover}
      </div>
    </div>
  );
}

export function Steps({ at, names, onGo }: { at: number; names: string[]; onGo: (i: number) => void }) {
  return (
    <ol className="ex-steps" aria-label="مراحل الإعداد">
      {names.map((n, i) => (
        <li key={n} data-s={i < at ? "done" : i === at ? "now" : undefined}>
          <button type="button" disabled={i >= at} onClick={() => onGo(i)} aria-current={i === at ? "step" : undefined}>
            <i>{i < at ? <FontAwesomeIcon icon={faCheck} /> : i + 1}</i><span>{n}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
