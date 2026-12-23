"use client";

import "@/features/exam-ui/exam.css";
import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClock, faExpand, faEye, faPlay, faSpinner, faVolumeHigh } from "@fortawesome/free-solid-svg-icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { specialty, type SimExam, type SimSubject } from "@/features/rooms/exam-sim/exam-data";
import { listenPapers, startExam, type ExamGuardOpts } from "@/features/rooms/exam-sim/exam-session";
import { primeAudio } from "@/features/rooms/exam-sim/exam-guard";
import { PickSubject, PickTopic, lastSpec, randomFrom, solutionNote, usePool } from "@/features/exam-ui/pick";
import { Steps, Switch, Ticket, durationText } from "@/features/exam-ui/parts";
import { PickDuration } from "@/features/exam-ui/setup";

/* ════════════════════════════════════════════════════════════
   إعداد المحاكاة — للأستاذ

   خطوات المحاكاة الفردية نفسها، ويزيد عليها ما يخصّ القسم: مدّة
   أقصر من الرسمية، والتسليم بعد الوقت لمن انقطع اتّصاله.
   ════════════════════════════════════════════════════════════ */
export function ExamSetupSheet({ roomId, open, onClose, teacherUid }: { roomId: string; open: boolean; onClose: () => void; teacherUid: string }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="محاكاة البكالوريا" maxHeight="92vh">
      {open && <Setup roomId={roomId} onClose={onClose} teacherUid={teacherUid} />}
    </BottomSheet>
  );
}

function Setup({ roomId, onClose, teacherUid }: { roomId: string; onClose: () => void; teacherUid: string }) {
  const [step, setStep] = useState(0);
  const [spec, setSpec] = useState(lastSpec);
  const [subject, setSubject] = useState<SimSubject | null>(null);
  const [exam, setExam] = useState<SimExam | null>(null);
  const [random, setRandom] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [guard, setGuard] = useState<ExamGuardOpts>({ fs: true, ac: true, sfx: true });
  const [allowLate, setAllowLate] = useState(true);
  const [papers, setPapers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pool = usePool(spec, subject);
  const stream = specialty(spec)?.label ?? spec;

  /* البدء يمسح أوراق المحاكاة السابقة: يعرف الأستاذ ذلك قبله لا بعده */
  useEffect(() => listenPapers(roomId, (l) => setPapers(l.length)), [roomId]);

  const pick = (e: SimExam | null, r?: boolean) => {
    if (!e || !subject) return;
    setExam(e); setRandom(!!r); setMinutes(e.duration || subject.duration); setErr(""); setStep(2);
  };

  async function begin() {
    if (!exam || !subject || busy) return;
    setBusy(true); setErr("");
    try {
      primeAudio();   // الصوت لا يُسمح به إلّا داخل نقرة المستخدم
      await startExam(roomId, {
        specialtyKey: spec, specialtyLabel: stream, subjectName: subject.name, examLabel: exam.label, examUrl: exam.examUrl,
        solutionUrl: exam.solutionUrl ?? null, source: exam.source ?? "main", durationMin: minutes, guard, allowLate, createdBy: teacherUid,
      });
      onClose();
    } catch {
      setErr("لم تبدأ المحاكاة. تحقّق من الاتّصال ثمّ أعد المحاولة.");
      setBusy(false);
    }
  }

  return (
    <div className="ex" dir="rtl">
      <Steps at={step} names={["المادّة", "الموضوع", "الإعداد"]} onGo={setStep} />
      <div style={{ marginTop: 10 }}>
        {step === 0 && <PickSubject spec={spec} onSpec={setSpec} onSubject={(s) => { setSubject(s); setExam(null); setStep(1); }} />}
        {step === 1 && subject && (
          <>
            <div className="ex-now" style={{ marginBottom: 12 }}>
              <div><b>{subject.name}</b><small>{stream}، {durationText(subject.duration)}</small></div>
              <button type="button" className="ex-btn" onClick={() => setStep(0)}>غيّر المادّة</button>
            </div>
            <PickTopic subject={subject} pool={pool} now={exam} onExam={pick} />
          </>
        )}
        {step === 2 && subject && exam && (
          <>
            <div className="ex-ready">
              <Ticket subject={subject.name} stream={stream} topic={exam.label} note={solutionNote(exam)} minutes={minutes}>
                <div className="ex-ticket-acts">
                  {random && <button type="button" className="ex-btn" onClick={() => pick(randomFrom(pool, exam), true)}>موضوع غيره</button>}
                  <a className="ex-btn" href={exam.examUrl} target="_blank" rel="noopener noreferrer">عاين الموضوع</a>
                </div>
              </Ticket>
              <div className="ex-opts">
                <h3>المدّة</h3>
                <PickDuration official={exam.duration || subject.duration} value={minutes} onChange={setMinutes} />
                <h3>القاعة عند التلاميذ</h3>
                <Switch icon={faExpand} label="ملء الشاشة" hint="لا يرى التلميذ إلّا الموضوع وورقته" on={guard.fs} onChange={(fs) => setGuard({ ...guard, fs })} />
                <Switch icon={faEye} label="حساب الغياب" hint="ترى كم ابتعد كلّ تلميذ عن ورقته" on={guard.ac} onChange={(ac) => setGuard({ ...guard, ac })} />
                <Switch icon={faVolumeHigh} label="الجرس" hint="في البداية والنهاية، وتكّة آخر خمس دقائق" on={guard.sfx} onChange={(sfx) => setGuard({ ...guard, sfx })} />
                <Switch icon={faClock} label="التسليم بعد الوقت" hint="يُقبل، وتُكتب على الورقة «متأخّرة»" on={allowLate} onChange={setAllowLate} />
                {exam.solutionInPaper && <p className="ex-warn">حلّ هذا الموضوع في آخر الملفّ نفسه، فيستطيع التلميذ الوصول إليه. لامتحان بعلامة اختر موضوعاً بلا حلّ أو رابطاً من عندك.</p>}
                {papers > 0 && <p className="ex-warn">في القسم أوراق من المحاكاة السابقة ({papers}). بدء محاكاة جديدة يحذفها مع علاماتها، فأكمل تصحيحها أوّلاً إن احتجتها.</p>}
              </div>
            </div>
            <div className="ex-go-bar">
              {err ? <p className="ex-err" role="alert">{err}</p> : <p className="ex-hint">يبدأ الوقت عند الجميع، وتُغلق الدردشة حتى النهاية</p>}
              <button type="button" className="ex-btn ex-primary" disabled={busy || minutes < 1} onClick={begin}><FontAwesomeIcon icon={busy ? faSpinner : faPlay} spin={busy} />{busy ? "تبدأ المحاكاة…" : "ابدأ الامتحان"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
