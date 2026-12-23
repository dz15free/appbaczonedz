"use client";

import "@/features/exam-ui/exam.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRightFromBracket, faCamera, faCheck, faFlagCheckered, faHourglassHalf, faLightbulb, faPaperPlane, faPause, faPlay, faPlus, faSpinner, faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { AttachmentView } from "@/features/rooms/attachment-view";
import { connectDrive, hasDriveToken, initDrive, isDriveConfigured, uploadToDrive } from "@/lib/gdrive";
import type { ChallengeAttachment } from "@/features/rooms/challenge";
import {
  closeExam, endExam, extendExam, isExamPaused, listenGrades, listenMyGrade, listenMyPaper, listenPapers, pauseExam, releaseSolution, resumeExam,
  secondsLeft, submitPaper, type ExamGrade, type ExamPaper, type ExamSession,
} from "@/features/rooms/exam-sim/exam-session";
import { bellEnd, bellStart, integrityReport, primeAudio, useExamGuard } from "@/features/rooms/exam-sim/exam-guard";
import { ExamPapersPanel } from "@/features/rooms/exam-sim/exam-papers";
import { ExDialog, PaperView, durationText } from "@/features/exam-ui/parts";
import { Hall } from "@/features/exam-ui/hall";

/* ════════════════════════════════════════════════════════════
   قاعة الامتحان داخل الغرفة

   تحلّ محلّ محتوى المسرح لا محلّ الغرفة: تختفي فيعود ما تحتها حيّاً.
   والوقت يُحسب من `endsAt` المطلقة، فلا يُصفّره تحديث الصفحة.
   ════════════════════════════════════════════════════════════ */
interface Common { roomId: string; session: ExamSession; uid: string; userName: string; left: number; timeUp: boolean; paused: boolean; stageRef: RefObject<HTMLDivElement | null> }

export function ExamStage({ roomId, roomName, session, isOwner, uid, userName, present, onLeaveRoom }: {
  roomId: string; roomName: string; session: ExamSession; isOwner: boolean; uid: string; userName: string;
  /** عدد من في الغرفة غير الأستاذ */
  present?: number;
  onLeaveRoom?: () => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [left, setLeft] = useState(() => secondsLeft(session));
  useEffect(() => {
    setLeft(secondsLeft(session));
    const t = window.setInterval(() => setLeft(secondsLeft(session)), 1000);
    return () => window.clearInterval(t);
  }, [session]);
  /* أثناء الإيقاف لا ينتهي الوقت: وإلّا سُلّمت الأوراق آلياً والأستاذ يشرح */
  const paused = isExamPaused(session);
  const timeUp = !paused && (left <= 0 || session.status === "ended");
  const c: Common = { roomId, session, uid, userName, left, timeUp, paused, stageRef };
  return isOwner ? <Teacher {...c} roomName={roomName} present={present} /> : <Student key={session.startedAt} {...c} onLeaveRoom={onLeaveRoom} />;
}

const total = (s: ExamSession) => (s.endsAt - s.startedAt) / 1000;

/* ══════════ التلميذ ══════════ */

interface Draft { text: string; atts: ChallengeAttachment[]; why: string }
const draftKey = (roomId: string, uid: string, s: ExamSession) => `bz-ex-draft:${roomId}:${uid}:${s.startedAt}`;
function readDraft(k: string): Draft {
  try { const d = JSON.parse(localStorage.getItem(k) ?? "null"); if (d) return { text: String(d.text ?? ""), atts: Array.isArray(d.atts) ? d.atts : [], why: String(d.why ?? "") }; } catch { /* وضع خاصّ */ }
  return { text: "", atts: [], why: "" };
}

function Student(p: Common & { onLeaveRoom?: () => void }) {
  const { roomId, uid, stageRef } = p;
  /* `undefined` = لم تصل بعد. بلاه كان من سلّم ورقته ثمّ حدّث الصفحة
     يسمع جرس البداية وتُملأ شاشته قبل أن تظهر نتيجته. */
  const [paper, setPaper] = useState<ExamPaper | null | undefined>(undefined);
  const [grade, setGrade] = useState<ExamGrade | null>(null);
  useEffect(() => {
    const u1 = listenMyPaper(roomId, uid, setPaper), u2 = listenMyGrade(roomId, uid, setGrade);
    return () => { u1(); u2(); };
  }, [roomId, uid]);
  if (paper === undefined) return <div ref={stageRef} className="ex ex-hall bz-room-exam-stage"><div className="ex-empty" role="status">تُفتح القاعة…</div></div>;
  return paper ? <Result {...p} paper={paper} grade={grade} /> : <Writing {...p} />;
}

function Writing({ roomId, session, uid, userName, left, timeUp, paused, stageRef, onLeaveRoom }: Common & { onLeaveRoom?: () => void }) {
  const key = draftKey(roomId, uid, session);
  const [first] = useState(() => readDraft(key));
  const [tab, setTab] = useState<"paper" | "sheet">("paper");
  const [text, setText] = useState(first.text);
  const [atts, setAtts] = useState(first.atts);
  const [why, setWhy] = useState(first.why);
  const [ask, setAsk] = useState<"send" | "leave" | "empty" | null>(null);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [drive, setDrive] = useState(false);
  const [err, setErr] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const closed = timeUp && !session.allowLate;
  const some = Boolean(text.trim() || atts.length);
  const guard = useExamGuard({ active: !timeUp && !paused, opts: session.guard, secondsLeft: left, stageRef });

  /* المسوّدة في الجهاز: تحديث الصفحة أو إغلاقها لا يضيّع ما كُتب */
  useEffect(() => {
    const t = window.setTimeout(() => { try { localStorage.setItem(key, JSON.stringify({ text, atts, why })); } catch { /* وضع خاصّ */ } }, 400);
    return () => window.clearTimeout(t);
  }, [key, text, atts, why]);

  useEffect(() => {
    if (session.guard.sfx && !timeUp) bellStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const was = useRef(timeUp);
  useEffect(() => {
    if (timeUp && !was.current && session.guard.sfx) bellEnd();
    was.current = timeUp;
  }, [timeUp, session.guard.sfx]);

  useEffect(() => {
    if (!isDriveConfigured()) return;
    let live = true;
    void initDrive().then((ok) => { if (live) setDrive(ok); });
    return () => { live = false; };
  }, []);

  /* الورقة تطول مع الكتابة فيبقى تمرير واحد */
  const grow = useCallback(() => {
    const el = area.current, box = el?.closest<HTMLElement>(".ex-sheet-in");
    if (!el || !box || !el.offsetParent) return;
    const y = box.scrollTop;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
    box.scrollTop = y;
  }, []);
  useLayoutEffect(grow, [grow, text, tab]);

  const submit = useCallback(async (auto: boolean) => {
    setBusy(true); setErr("");
    try {
      const e = await submitPaper(roomId, session, { uid, name: userName, text, attachments: atts, violations: guard.violations, awaySeconds: guard.awaySeconds, why, auto });
      if (e) setErr(e);
      else try { localStorage.removeItem(key); } catch { /* وضع خاصّ */ }
    } catch { setErr("لم تصل ورقتك. هي محفوظة في جهازك: تحقّق من الاتّصال ثمّ سلّم من جديد."); }
    finally { setBusy(false); setAsk(null); }
  }, [roomId, session, uid, userName, text, atts, guard.violations, guard.awaySeconds, why, key]);

  /* عند انتهاء الوقت تُسلَّم الورقة من نفسها. صورة ما زالت تُرفع: ننتظرها */
  const auto = useRef(false);
  useEffect(() => {
    if (!timeUp || auto.current || up || busy || !some) return;
    auto.current = true;
    void submit(true);
  }, [timeUp, up, busy, some, submit]);

  async function addFile(f?: File | null) {
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) return setErr("هذا الملفّ أكبر من 8 ميغابايت. صوّر الورقة من جديد بجودة أقلّ.");
    setUp(true); setErr(""); guard.grace(4000);
    try {
      if (!hasDriveToken()) await connectDrive();
      const u = await uploadToDrive(f);
      /* `thumbnail` لا `uc?export=view`: الثاني أوقفته Google للتضمين */
      setAtts((a) => [...a, { url: `https://drive.google.com/thumbnail?id=${u.id}&sz=w1600`, name: u.name || f.name, kind: f.type.startsWith("image/") ? "image" as const : "doc" as const }].slice(0, 6));
    } catch { setErr("لم تُرفع الصورة. أعد المحاولة."); }
    finally { setUp(false); }
  }
  async function link() {
    guard.grace(6000);
    try { await connectDrive(); setDrive(true); setErr(""); } catch { setErr("لم يكتمل الربط بحساب Google. أعد المحاولة."); }
  }

  const trySend = () => {
    primeAudio();
    if (some && !up) return setAsk("send");
    setTab("sheet");
    if (up) setErr("انتظر حتى تُرفع الصورة ثمّ سلّم."); else { setErr(""); setAsk("empty"); }
  };
  const send = <button type="button" className="ex-btn ex-primary" disabled={closed || busy} onClick={trySend}><FontAwesomeIcon icon={busy ? faSpinner : faPaperPlane} spin={busy} />{busy ? "تُسلَّم…" : "سلّم ورقتي"}</button>;
  const files = atts.length === 1 ? "صفحة مصوّرة" : atts.length === 2 ? "صفحتان مصوّرتان" : `${atts.length} صفحات مصوّرة`;

  return (
    <Hall stageRef={stageRef} title={session.subjectName} sub={`${session.examLabel}، ${session.specialtyLabel}`} left={left} total={total(session)} timeUp={timeUp} paused={paused}
      strip={paused ? "أوقف الأستاذ الوقت ليشرح. تكمل من حيث توقّفت." : timeUp ? (closed ? "انتهى الوقت، ولم يعد التسليم ممكناً." : "انتهى الوقت. ما زال التسليم ممكناً، وتُكتب ورقتك «متأخّرة».") : left <= 300 ? "آخر خمس دقائق. راجع ورقتك ثمّ سلّم." : undefined}
      buttons={onLeaveRoom && <button type="button" className="ex-sq" aria-label="مغادرة القاعة" onClick={() => setAsk("leave")}><FontAwesomeIcon icon={faArrowRightFromBracket} /><span>مغادرة</span></button>}
      foot={<><Seg value={tab} onChange={setTab} items={[["paper", "الموضوع"], ["sheet", "ورقتي"]]} />{send}</>}
      over={<>
        {guard.alarmOpen && (
          <div className="ex-back" role="status">
            <p>غبت عن الورقة {guard.lastReason}. أكمل، الوقت مستمرّ.</p>
            <input value={why} onChange={(e) => setWhy(e.target.value.slice(0, 120))} placeholder="السبب، إن أردت" aria-label="سبب الغياب" />
            <button type="button" className="ex-btn" onClick={guard.resume}>أكمل</button>
          </div>
        )}
        {ask === "send" && (
          <ExDialog icon={faPaperPlane} title="هل تسلّم ورقتك؟" onClose={() => setAsk(null)}
            actions={<><button type="button" className="ex-btn" onClick={() => setAsk(null)}>أراجعها</button><button type="button" className="ex-btn ex-primary" disabled={busy} onClick={() => submit(false)}>{busy ? "تُسلَّم…" : "نعم، أسلّم"}</button></>}>
            <p>فيها {[text.trim() && "إجابة مكتوبة", atts.length && files].filter(Boolean).join(" و")}. لا يمكن التعديل بعد التسليم.</p>
          </ExDialog>
        )}
        {ask === "empty" && (
          <ExDialog icon={faPaperPlane} title="ورقتك فارغة، ولم تُسلَّم" onClose={() => setAsk(null)}
            actions={<button type="button" className="ex-btn ex-primary" onClick={() => setAsk(null)}>أكمل ورقتي</button>}>
            <p>لم تكتب أيّ شيء ولم ترسل أيّ صورة أو ملفّ. اكتب حلّك، أو أرفق صورة ورقتك أو ملفّها، ثمّ سلّم. واحد منهما يكفي.</p>
          </ExDialog>
        )}
        {ask === "leave" && (
          <ExDialog icon={faArrowRightFromBracket} title="هل تغادر القاعة؟" onClose={() => setAsk(null)}
            actions={<><button type="button" className="ex-btn ex-primary" onClick={() => setAsk(null)}>أبقى</button><button type="button" className="ex-btn ex-danger" onClick={() => { setAsk(null); onLeaveRoom?.(); }}>أغادر</button></>}>
            <p>لم تسلّم ورقتك بعد. ما كتبته محفوظ في هذا الجهاز، والوقت مستمرّ{session.allowLate ? "." : "، ولا يُقبل التسليم بعده."}</p>
          </ExDialog>
        )}
      </>}>
      <div className="ex-body">
        <PaperView url={session.examUrl} label={session.examLabel} off={tab !== "paper"} onOpen={() => guard.grace(4000)}
          cover={paused && session.pausedHide ? <div className="ex-cover"><span className="ex-ico"><FontAwesomeIcon icon={faPause} /></span><b>الموضوع مغطّى مؤقّتاً</b><p>يعود مع الوقت حين ينتهي الأستاذ من الشرح.</p></div> : undefined} />
        <div className="ex-sheet" data-off={tab !== "sheet" || undefined}>
          <div className="ex-sheet-in">
            <div className="ex-idline"><span>الاسم: <b>{userName}</b></span><span>الشعبة: <b>{session.specialtyLabel}</b></span></div>
            <div className="ex-write">
              <textarea ref={area} dir={text ? "auto" : "rtl"} rows={6} aria-label="إجابتي" value={text} maxLength={8000} disabled={closed} placeholder="اكتب حلّك هنا، أو أرفق صورة ورقتك دون كتابة" onChange={(e) => { setText(e.target.value); setErr(""); }} />
              {text.length > 7000 && <small>بقي {8000 - text.length} حرف</small>}
            </div>
            {atts.length > 0 && (
              <div className="ex-atts">
                {atts.map((a, i) => <div key={a.url}><AttachmentView att={a} compact />{!closed && <button type="button" className="ex-atts-x" aria-label={`حذف الصفحة ${i + 1}`} onClick={() => setAtts((x) => x.filter((_, j) => j !== i))}><FontAwesomeIcon icon={faXmark} /></button>}</div>)}
              </div>
            )}
            {!closed && isDriveConfigured() && (hasDriveToken() ? atts.length < 6 && (
              <label className="ex-btn ex-tint ex-photo">
                <FontAwesomeIcon icon={up ? faSpinner : faCamera} spin={up} />{up ? "تُرفع الصورة…" : !drive ? "لحظة…" : atts.length ? "أضف صفحة أخرى" : "صوّر ورقتي"}
                <input type="file" hidden accept="image/*,.pdf,.doc,.docx" disabled={up || !drive} onChange={(e) => { void addFile(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              </label>
            ) : <button type="button" className="ex-btn ex-tint ex-photo" onClick={link}><FontAwesomeIcon icon={faCamera} />اربط حساب Google لتضيف صورة ورقتك</button>)}
            {err && <p className="ex-err" role="alert">{err}</p>}
          </div>
          <div className="ex-foot">{send}</div>
        </div>
      </div>
    </Hall>
  );
}

function Seg<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return <div className="ex-seg ex-tabs" role="group" aria-label="ما يظهر">{items.map(([v, t]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{t}</button>)}</div>;
}

function Result({ session, left, timeUp, paused, stageRef, onLeaveRoom, paper, grade }: Common & { paper: ExamPaper; grade: ExamGrade | null; onLeaveRoom?: () => void }) {
  const [sol, setSol] = useState(false);
  const note = integrityReport(paper.violations ?? 0, session.guard.ac);
  const g = grade?.released ? grade : null, files = paper.attachments ?? [];
  return (
    <Hall stageRef={stageRef} title={session.subjectName} sub={`${session.examLabel}، ${session.specialtyLabel}`} left={left} total={total(session)} timeUp={timeUp} paused={paused}
      buttons={onLeaveRoom && <button type="button" className="ex-sq" aria-label="مغادرة القاعة" onClick={onLeaveRoom}><FontAwesomeIcon icon={faArrowRightFromBracket} /><span>مغادرة</span></button>}>
      <div className="ex-end">
        <div className="ex-end-in" style={{ maxWidth: sol ? 1000 : undefined }}>
          {g ? (
            <div className="ex-box ex-done">
              <h2>علامتك في {session.subjectName}</h2>
              <p className="ex-mark" dir="ltr">{g.score}<small> / {g.max}</small></p>
              <p>صحّحها {g.gradedByName || "الأستاذ"}</p>
            </div>
          ) : (
            <div className="ex-box ex-done">
              <span className="ex-ico"><FontAwesomeIcon icon={faCheck} /></span>
              <h2>وصلت ورقتك</h2>
              <p>يصلك إشعار حين يرسل الأستاذ علامتك، حتى لو غادرت الغرفة.</p>
            </div>
          )}
          {g?.notes && <div className="ex-box"><h3>ملاحظات الأستاذ</h3><p className="ex-text">{g.notes}</p></div>}
          {session.solutionUrl && session.solutionReleased && (
            <>
              <button type="button" className="ex-btn ex-primary" aria-expanded={sol} onClick={() => setSol((v) => !v)}><FontAwesomeIcon icon={faLightbulb} />{sol ? "إخفاء التصحيح" : "اقرأ التصحيح"}</button>
              {sol && <div className="ex-solution"><PaperView url={session.solutionUrl} label="التصحيح" /></div>}
            </>
          )}
          <div className="ex-box">
            <div className="ex-facts">
              <div><small>سُلّمت</small><b>{new Date(paper.submittedAt).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" })}</b></div>
              <div><small>التسليم</small><b>{paper.auto ? "آلي عند نهاية الوقت" : paper.late ? "بعد الوقت" : "في الوقت"}</b></div>
            </div>
            {session.guard.ac && <p className={note.tone === "ok" ? "ex-hint" : "ex-warn"} style={{ marginTop: 12 }}>{note.text}</p>}
          </div>
          {(paper.text || files.length > 0) && (
            <div className="ex-box">
              <h3>ورقتي كما سلّمتها</h3>
              {paper.text && <p className="ex-text" dir="auto">{paper.text}</p>}
              {files.length > 0 && <div className="ex-atts" style={{ marginTop: 10 }}>{files.map((a, i) => <AttachmentView key={i} att={a} compact />)}</div>}
            </div>
          )}
        </div>
      </div>
    </Hall>
  );
}

/* ══════════ الأستاذ ══════════ */

function Teacher({ roomId, roomName, session, uid, userName, left, timeUp, paused, stageRef, present }: Common & { roomName: string; present?: number }) {
  const [tab, setTab] = useState<"papers" | "paper">("papers");
  const [papers, setPapers] = useState<ExamPaper[]>([]);
  const [grades, setGrades] = useState<Record<string, ExamGrade>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState<"end" | "close" | null>(null);
  useEffect(() => {
    const u1 = listenPapers(roomId, setPapers), u2 = listenGrades(roomId, setGrades);
    return () => { u1(); u2(); };
  }, [roomId]);
  const graded = papers.filter((p) => grades[p.uid]).length;

  async function act(name: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(name); setErr(""); setAsk(null);
    try { await fn(); } catch { setErr("لم يُنفّذ الأمر. تحقّق من الاتّصال ثمّ أعد المحاولة."); } finally { setBusy(""); }
  }
  const btn = (id: string, icon: typeof faPlus, label: string, run: () => void, cls = "") => (
    <button type="button" className={`ex-btn ${cls}`} disabled={!!busy} onClick={run}><FontAwesomeIcon icon={busy === id ? faSpinner : icon} spin={busy === id} />{label}</button>
  );

  return (
    <Hall stageRef={stageRef} title={session.subjectName} sub={`${session.examLabel}، ${session.specialtyLabel}`} left={left} total={total(session)} timeUp={timeUp} paused={paused}
      strip={err || (paused ? session.pausedHide ? "الوقت موقوف عند الجميع، والموضوع مغطّى." : "الوقت موقوف عند الجميع." : undefined)}
      controls={
        <div className="ex-ctl" role="group" aria-label="التحكّم في الامتحان">
          <p className="ex-count"><b>{papers.length}</b>{present && present >= papers.length ? `من ${present} سلّموا` : "سلّموا"}<span><b>{graded}</b>صُحّحت</span></p>
          {btn("ext", faPlus, "5 دقائق", () => act("ext", () => extendExam(roomId, 5)))}
          {!timeUp && (paused ? btn("res", faPlay, "استأنف الوقت", () => act("res", () => resumeExam(roomId)), "ex-primary") : btn("pau", faPause, "أوقف الوقت", () => act("pau", () => pauseExam(roomId))))}
          {!timeUp && btn("end", faFlagCheckered, "أنهِ الوقت", () => setAsk("end"))}
          {session.solutionUrl && (timeUp || session.solutionReleased) && btn("sol", faLightbulb, session.solutionReleased ? "أخفِ التصحيح" : "أظهر التصحيح", () => act("sol", () => releaseSolution(roomId, !session.solutionReleased)), session.solutionReleased ? "ex-tint" : "")}
          {btn("close", faArrowRightFromBracket, "العودة إلى القسم", () => setAsk("close"), timeUp ? "ex-back-class ex-primary" : "ex-back-class ex-danger")}
        </div>
      }
      foot={<Seg value={tab} onChange={setTab} items={[["papers", `الأوراق (${papers.length})`], ["paper", "الموضوع"]]} />}
      over={<>
        {ask === "end" && (
          <ExDialog icon={faHourglassHalf} title="هل تنهي الوقت الآن؟" onClose={() => setAsk(null)}
            actions={<><button type="button" className="ex-btn" onClick={() => setAsk(null)}>لا، يكملون</button><button type="button" className="ex-btn ex-primary" onClick={() => act("end", () => endExam(roomId))}>أنهِ الوقت</button></>}>
            <p>{left > 60 ? `بقي ${durationText(Math.floor(left / 60))}. ` : ""}تُسلَّم الأوراق المكتوبة من نفسها.</p>
          </ExDialog>
        )}
        {ask === "close" && (
          <ExDialog icon={faArrowRightFromBracket} title="هل تعود إلى القسم؟" onClose={() => setAsk(null)}
            actions={<><button type="button" className="ex-btn" onClick={() => setAsk(null)}>أبقى في الامتحان</button><button type="button" className={`ex-btn ${timeUp ? "ex-primary" : "ex-danger"}`} onClick={() => act("close", () => closeExam(roomId))}>نعم، نعود</button></>}>
            <p>{timeUp ? "" : "الوقت لم ينته، ومن لم يسلّم بعد لا تصلك ورقته. "}الأوراق والعلامات محفوظة، وتصحّحها متى شئت من «أدوات الحصّة».</p>
          </ExDialog>
        )}
      </>}>
      <div className="ex-body">
        <PaperView url={session.examUrl} label={session.examLabel} solution={session.solutionUrl} off={tab !== "paper"} />
        <div className="ex-sheet" data-off={tab !== "papers" || undefined}>
          <div className="ex-sheet-in"><ExamPapersPanel {...{ roomId, roomName, papers, grades }} grader={{ uid, name: userName }} /></div>
        </div>
      </div>
    </Hall>
  );
}
