"use client";

import "@/features/exam-ui/exam.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRightFromBracket, faCheck, faEye, faExpand, faHourglassHalf, faLightbulb, faPaperPlane, faPlay, faRotate, faVolumeHigh,
} from "@fortawesome/free-solid-svg-icons";
import { specialty, subjectsOf, type SimExam, type SimSubject } from "@/features/rooms/exam-sim/exam-data";
import { bellEnd, bellStart, integrityReport, primeAudio, useExamGuard } from "@/features/rooms/exam-sim/exam-guard";
import { PickSubject, PickTopic, lastSpec, randomFrom, solutionNote, usePool } from "@/features/exam-ui/pick";
import { Check, ExDialog, PaperView, Steps, Switch, Ticket, durationText } from "@/features/exam-ui/parts";
import { Hall } from "@/features/exam-ui/hall";

/* ════════════════════════════════════════════════════════════
   المحاكاة الفردية: مادّة ← موضوع ← استعداد ← قاعة ← مراجعة

   الامتحان الجاري محفوظ في الجهاز بلحظة نهايته: أربع ساعات ونصف مدّة
   يُغلق فيها الهاتف التبويب من نفسه، فكان التلميذ يعود إلى أوّل خطوة.
   ════════════════════════════════════════════════════════════ */

interface Run { spec: string; subject: string; exam: SimExam; startedAt: number; endsAt: number; opts: { fs: boolean; ac: boolean; sfx: boolean } }
const KEY = "bz-ex-run";
const keep = (r: Run | null) => { try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* وضع خاصّ */ } };
function kept(): Run | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Run | null;
    return r && r.endsAt > Date.now() && r.exam?.examUrl && r.opts && specialty(r.spec) ? r : null;
  } catch { return null; }
}

export function SoloSimulator() {
  const [phase, setPhase] = useState<"setup" | "running" | "done">("setup");
  const [step, setStep] = useState(0);
  const [spec, setSpec] = useState("");
  const [subject, setSubject] = useState<SimSubject | null>(null);
  const [exam, setExam] = useState<SimExam | null>(null);
  const [blind, setBlind] = useState(false);
  const [opts, setOpts] = useState({ fs: true, ac: true, sfx: true });
  const [desk, setDesk] = useState(false);
  const [calm, setCalm] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [old, setOld] = useState<Run | null>(null);
  const [left, setLeft] = useState(0);
  const [end, setEnd] = useState<{ how: "sent" | "time" | "left"; used: number }>({ how: "sent", used: 0 });
  const [ask, setAsk] = useState<"send" | "leave" | null>(null);
  const [solution, setSolution] = useState(false);
  const card = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pool = usePool(spec, subject);
  const running = phase === "running";
  const guard = useExamGuard({ active: running, opts, secondsLeft: left, stageRef: stage });

  useEffect(() => { setSpec(lastSpec()); setOld(kept()); }, []);

  const finish = useCallback((how: "sent" | "time" | "left") => {
    setAsk(null); setSolution(false); keep(null);
    setEnd({ how, used: run ? Math.max(1, Math.round((Math.min(Date.now(), run.endsAt) - run.startedAt) / 60_000)) : 0 });
    setPhase("done");
    window.scrollTo({ top: 0 });
  }, [run]);

  useEffect(() => {
    if (!running || !run) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((run.endsAt - Date.now()) / 1000));
      setLeft(s);
      if (s > 0) return;
      if (run.opts.sfx) bellEnd();
      finish("time");
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [running, run, finish]);

  useEffect(() => {
    document.documentElement.classList.toggle("bz-exam-mode", running);
    return () => document.documentElement.classList.remove("bz-exam-mode");
  }, [running]);

  const go = (n: number) => {
    setStep(n);
    requestAnimationFrame(() => { if ((card.current?.getBoundingClientRect().top ?? 0) < 0) card.current?.scrollIntoView({ block: "start" }); });
  };
  const enter = (r: Run) => {
    primeAudio();
    if (r.opts.sfx) bellStart();
    keep(r); setOld(null); setRun(r); setLeft(Math.ceil((r.endsAt - Date.now()) / 1000)); setPhase("running");
  };
  const start = () => {
    if (!exam || !subject || !desk || !calm) return;
    const now = Date.now();
    enter({ spec, subject: subject.name, exam, startedAt: now, endsAt: now + (exam.duration || subject.duration) * 60_000, opts });
  };
  const resume = (r: Run) => {
    setSpec(r.spec); setSubject(subjectsOf(r.spec).find((s) => s.name === r.subject) ?? null); setExam(r.exam); setOpts(r.opts); enter(r);
  };
  const again = () => { setPhase("setup"); setRun(null); setExam(null); setDesk(false); setCalm(false); setStep(subject ? 1 : 0); };

  if (running && run) {
    const stream = specialty(run.spec)?.label ?? "";
    const send = <button type="button" className="ex-btn ex-primary" onClick={() => setAsk("send")}><FontAwesomeIcon icon={faPaperPlane} />أنهيت الحلّ</button>;
    return createPortal(
      <Hall stageRef={stage} solo title={run.subject} sub={`${run.exam.label}، ${stream}`} left={left} total={(run.endsAt - run.startedAt) / 1000}
        strip={left <= 300 ? "آخر خمس دقائق. راجع اسمك وترقيم الأوراق." : undefined}
        buttons={<button type="button" className="ex-sq" aria-label="مغادرة الامتحان" onClick={() => setAsk("leave")}><FontAwesomeIcon icon={faArrowRightFromBracket} /><span>مغادرة</span></button>}
        foot={<><p className="ex-hint" style={{ flex: 1 }}>حلّ على ورقك</p>{send}</>}
        over={<>
          {guard.alarmOpen && <div className="ex-back" role="status"><p>غبت عن الورقة {guard.lastReason}. أكمل، الوقت مستمرّ.</p><button type="button" className="ex-btn" style={{ flex: 1 }} onClick={guard.resume}>أكمل الحلّ</button></div>}
          {ask === "send" && (
            <ExDialog icon={faPaperPlane} title="هل أنهيت الحلّ؟" onClose={() => setAsk(null)}
              actions={<><button type="button" className="ex-btn" onClick={() => setAsk(null)}>أكمل الحلّ</button><button type="button" className="ex-btn ex-primary" onClick={() => finish("sent")}>نعم، أنهيت</button></>}>
              <p>{left > 60 ? `بقي لك ${durationText(Math.floor(left / 60))}. بعد التسليم يتوقّف الوقت.` : "بعد التسليم يتوقّف الوقت."}</p>
            </ExDialog>
          )}
          {ask === "leave" && (
            <ExDialog icon={faArrowRightFromBracket} title="هل تغادر الامتحان؟" onClose={() => setAsk(null)}
              actions={<><button type="button" className="ex-btn ex-primary" onClick={() => setAsk(null)}>أبقى في القاعة</button><button type="button" className="ex-btn ex-danger" onClick={() => finish("left")}>أغادر</button></>}>
              <p>ينتهي هذا الامتحان ولا تعود إلى ساعته. إن أنهيت حلّك فاختر «أنهيت الحلّ» لترى التصحيح.</p>
            </ExDialog>
          )}
        </>}>
        <div className="ex-body">
          <PaperView url={run.exam.examUrl} label={run.exam.label} onOpen={() => guard.grace(4000)} />
          <aside className="ex-side">
            <h3>كما في قاعة البكالوريا</h3>
            <ul>
              <li>اقرأ الموضوعين كاملين، ثمّ اختر واحداً.</li>
              <li>ابدأ بالتمرين الذي تتقنه.</li>
              <li>اترك ربع ساعة للمراجعة.</li>
            </ul>
            {opts.ac && guard.violations > 0 && <p className="ex-warn">غبت عن الورقة: {durationText(Math.max(1, Math.round(guard.awaySeconds / 60)))}</p>}
            {send}
          </aside>
        </div>
      </Hall>,
      document.body,
    );
  }

  if (phase === "done" && run) {
    const e = run.exam, note = integrityReport(guard.violations, run.opts.ac), inPaper = Boolean(e.solutionUrl) && e.solutionUrl === e.examUrl;
    return (
      <section className="ex" aria-label="نهاية الامتحان">
        <div className="ex-end-in" style={{ maxWidth: solution ? "none" : undefined }}>
          <div className="ex-card ex-done">
            <span className="ex-ico" data-t={end.how === "sent" ? undefined : "warn"}><FontAwesomeIcon icon={end.how === "sent" ? faCheck : end.how === "time" ? faHourglassHalf : faArrowRightFromBracket} /></span>
            <h2>{end.how === "sent" ? "أنهيت الامتحان" : end.how === "time" ? "انتهى الوقت" : "غادرت الامتحان"}</h2>
            <p>{end.how === "left" ? "لا يظهر التصحيح لمن غادر قبل أن ينهي. أعد المحاولة متى كنت مستعدّاً." : "صحّح ورقتك الآن وأنت تتذكّر كيف فكّرت، وسجّل نوع كلّ خطأ."}</p>
          </div>
          <div className="ex-card">
            <div className="ex-facts">
              <div><small>المادّة</small><b>{run.subject}</b></div>
              <div><small>الموضوع</small><b>{e.label}</b></div>
              <div><small>عملت</small><b>{durationText(end.used)}</b></div>
              <div><small>المدّة الرسمية</small><b>{durationText((run.endsAt - run.startedAt) / 60_000)}</b></div>
            </div>
            {end.how !== "left" && run.opts.ac && <p className={note.tone === "ok" ? "ex-hint" : "ex-warn"} style={{ marginTop: 12 }}>{note.text}</p>}
          </div>
          {end.how !== "left" && (e.solutionUrl ? (
            <>
              <button type="button" className="ex-btn ex-tint" aria-expanded={solution} onClick={() => setSolution((v) => !v)}><FontAwesomeIcon icon={faLightbulb} />{solution ? "إخفاء التصحيح" : "إظهار التصحيح"}</button>
              {solution && inPaper && <p className="ex-warn">{e.solutionInPaper ? "التصحيح في آخر الملفّ: انزل إلى الصفحات الأخيرة." : "إن كان مع هذا الموضوع تصحيح فهو في صفحاته الأخيرة."}</p>}
              {solution && <div className="ex-solution"><PaperView url={e.solutionUrl} label={`تصحيح: ${e.label}`} /></div>}
            </>
          ) : <p className="ex-none">لا يوجد تصحيح مرفق بهذا الموضوع. اعرض ورقتك على أستاذك.</p>)}
          <div className="ex-acts">
            <button type="button" className="ex-btn ex-primary" onClick={again}><FontAwesomeIcon icon={faRotate} />امتحان آخر</button>
            <Link href="/calculate" className="ex-btn" style={{ background: "var(--e-card)" }}>احسب معدّلك</Link>
          </div>
        </div>
      </section>
    );
  }

  const stream = specialty(spec)?.label ?? "";
  return (
    <section ref={card} className="ex ex-card" id="bz-exam-setup" aria-label="إعداد المحاكاة" style={{ scrollMarginTop: 84 }}>
      {old && step === 0 && (
        <div className="ex-warn ex-now" style={{ marginBottom: 14, flexWrap: "wrap" }}>
          <div style={{ minWidth: 200 }}><b>امتحانك في {old.subject} ما زال جارياً</b><span>{old.exam.label}، والوقت مستمرّ.</span></div>
          <button type="button" className="ex-btn ex-primary" onClick={() => resume(old)}>أعود إلى القاعة</button>
          <button type="button" className="ex-btn" onClick={() => { keep(null); setOld(null); }}>أنهيه</button>
        </div>
      )}
      <Steps at={step} names={["المادّة", "الموضوع", "الاستعداد"]} onGo={go} />
      <div style={{ marginTop: 14 }}>
        {step === 0 && <PickSubject spec={spec} onSpec={setSpec} onSubject={(s) => { setSubject(s); setExam(null); go(1); }} />}
        {step === 1 && subject && (
          <>
            <Now subject={subject} stream={stream} onChange={() => go(0)} />
            <PickTopic subject={subject} pool={pool} now={blind ? null : exam} onExam={(e, random) => { setExam(e); setBlind(!!random); go(2); }} />
          </>
        )}
        {step === 2 && subject && exam && (
          <>
            <div className="ex-ready">
              <Ticket subject={subject.name} stream={stream} minutes={exam.duration || subject.duration}
                topic={blind ? "موضوع مختار لك" : exam.label} note={blind ? "تعرفه حين تفتح الورقة" : solutionNote(exam)}>
                <div className="ex-ticket-acts">
                  {blind && <button type="button" className="ex-btn" onClick={() => setExam(randomFrom(pool, exam))}>موضوع غيره</button>}
                  <button type="button" className="ex-btn" onClick={() => go(1)}>أختار بنفسي</button>
                </div>
              </Ticket>
              <div className="ex-opts">
                <h3>قبل أن يبدأ الوقت</h3>
                <Check on={desk} onChange={setDesk}>ورقي وقلمي أمامي، وكرّاسي مغلق</Check>
                <Check on={calm} onChange={setCalm}>لن أبحث عن الحلّ حتى ينتهي الوقت</Check>
                <h3>القاعة</h3>
                <Switch icon={faExpand} label="ملء الشاشة" hint="يختفي كلّ شيء إلّا الموضوع والساعة" on={opts.fs} onChange={(fs) => setOpts({ ...opts, fs })} />
                <Switch icon={faEye} label="حساب الغياب" hint="تعرف في النهاية كم ابتعدت عن الورقة" on={opts.ac} onChange={(ac) => setOpts({ ...opts, ac })} />
                <Switch icon={faVolumeHigh} label="الجرس" hint="في البداية والنهاية، وتكّة آخر خمس دقائق" on={opts.sfx} onChange={(sfx) => setOpts({ ...opts, sfx })} />
              </div>
            </div>
            <div className="ex-go-bar">
              {!(desk && calm) && <p className="ex-hint">أكّد النقطتين أعلاه لتدخل القاعة</p>}
              <button type="button" className="ex-btn ex-primary" disabled={!desk || !calm} onClick={start}><FontAwesomeIcon icon={faPlay} />أدخل القاعة ويبدأ الوقت</button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Now({ subject, stream, onChange }: { subject: SimSubject; stream: string; onChange: () => void }) {
  return (
    <div className="ex-now" style={{ marginBottom: 14 }}>
      <div><b>{subject.name}</b><small>{stream}، {durationText(subject.duration)}</small></div>
      <button type="button" className="ex-btn" onClick={onChange}>غيّر المادّة</button>
    </div>
  );
}
