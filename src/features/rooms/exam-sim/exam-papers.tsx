"use client";

import "@/features/exam-ui/exam.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBullhorn, faChevronDown, faFloppyDisk, faInbox, faPaperPlane, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { awayText } from "@/features/rooms/exam-sim/exam-guard";
import { AttachmentView } from "@/features/rooms/attachment-view";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { listenGrades, listenPapers, releaseAllGrades, saveGrade, type ExamGrade, type ExamPaper } from "@/features/rooms/exam-sim/exam-session";
import { toLatin } from "@/features/exam-ui/setup";

/* ════════════════════════════════════════════════════════════
   أوراق التلاميذ والتصحيح

   «الحفظ» و«الإرسال» زرّان: يصحّح الأستاذ عشر أوراق ثمّ يرسلها معاً،
   فلا يرى أوّل تلميذ علامته قبل آخرهم. والتصحيح لا يجب أن يقع أثناء
   الامتحان: اللوحة نفسها تُفتح من الغرفة بعده.
   ════════════════════════════════════════════════════════════ */

type By = { uid: string; name: string };
const hour = (t: number) => new Date(t).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" });

export function ExamPapersPanel({ roomId, roomName, papers, grades, grader }: { roomId: string; roomName: string; papers: ExamPaper[]; grades: Record<string, ExamGrade>; grader: By }) {
  const [openUid, setOpenUid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const waiting = Object.values(grades).filter((g) => !g.released).length;

  async function sendAll() {
    if (busy || !waiting) return;
    setBusy(true);
    try { const n = await releaseAllGrades(roomId, roomName, grades); setMsg({ ok: true, t: n === 1 ? "وصلت النتيجة إلى صاحبها." : `وصلت النتائج إلى أصحابها (${n}).` }); }
    catch { setMsg({ ok: false, t: "لم تُرسل كلّ النتائج. تحقّق من الاتّصال ثمّ أعد المحاولة." }); }
    finally { setBusy(false); }
  }

  if (!papers.length) return <div className="ex-empty"><span className="ex-ico"><FontAwesomeIcon icon={faInbox} /></span><b>لم تصل أوراق بعد</b><p>تظهر ورقة كلّ تلميذ هنا فور تسليمها.</p></div>;
  return (
    <div className="ex-papers">
      <div className="ex-papers-top">
        <h3>أوراق التلاميذ ({papers.length})</h3>
        {waiting > 0 && <button type="button" className="ex-btn ex-primary" onClick={sendAll} disabled={busy}><FontAwesomeIcon icon={busy ? faSpinner : faBullhorn} spin={busy} />أرسل النتائج ({waiting})</button>}
      </div>
      {msg && <p className={msg.ok ? "ex-hint" : "ex-err"} role="status">{msg.t}</p>}
      {papers.map((p) => (
        <PaperCard key={p.uid} {...{ roomId, roomName, grader }} paper={p} grade={grades[p.uid] ?? null} open={openUid === p.uid} onToggle={() => setOpenUid(openUid === p.uid ? null : p.uid)} />
      ))}
    </div>
  );
}

function PaperCard({ roomId, roomName, paper, grade, grader, open, onToggle }: { roomId: string; roomName: string; paper: ExamPaper; grade: ExamGrade | null; grader: By; open: boolean; onToggle: () => void }) {
  const [score, setScore] = useState(grade ? String(grade.score) : "");
  const [max, setMax] = useState(grade ? String(grade.max) : "20");
  const [notes, setNotes] = useState(grade?.notes ?? "");
  const [busy, setBusy] = useState<"save" | "send" | "">("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const away = paper.violations ?? 0, files = paper.attachments ?? [];

  async function save(send: boolean) {
    const s = Number(toLatin(score.trim())), m = Number(toLatin(max.trim()));
    if (!score.trim() || !Number.isFinite(s)) return setMsg({ ok: false, t: "اكتب العلامة، مثل 14.5" });
    if (!max.trim() || !Number.isInteger(m) || m < 1 || m > 100) return setMsg({ ok: false, t: "العلامة الكاملة عدد بين 1 و100." });
    if (s < 0 || s > m) return setMsg({ ok: false, t: `العلامة بين 0 و${m}.` });
    setBusy(send ? "send" : "save"); setMsg(null);
    try {
      await saveGrade(roomId, roomName, paper.uid, { score: s, max: m, notes, released: send }, grader);
      setScore(String(Math.round(s * 4) / 4));
      setMsg({ ok: true, t: send ? "وصلت النتيجة إلى التلميذ." : "حُفظت العلامة. لا يراها التلميذ حتى ترسلها." });
    } catch { setMsg({ ok: false, t: "لم تُحفظ العلامة. تحقّق من الاتّصال ثمّ أعد المحاولة." }); }
    finally { setBusy(""); }
  }

  return (
    <article className="ex-one">
      <button type="button" onClick={onToggle} aria-expanded={open}>
        <LiveAvatar uid={paper.uid} name={paper.name} size="sm" />
        <span className="ex-one-t">
          <span className="ex-one-n">{paper.name}</span>
          <span className="ex-one-s">
            <span>{hour(paper.submittedAt)}</span>
            {paper.late && <em>متأخّرة</em>}
            {paper.auto && <span>سُلّمت آلياً</span>}
            {away > 0 && <em>{paper.awaySeconds ? `غياب ${awayText(paper.awaySeconds)}` : `مغادرات: ${away}`}</em>}
          </span>
        </span>
        <span className="ex-tag" data-s={grade ? (grade.released ? "sent" : "saved") : undefined}>{grade ? <><bdi dir="ltr">{grade.score}/{grade.max}</bdi><i>{grade.released ? "وصلت" : "محفوظة"}</i></> : "تنتظر"}</span>
        <FontAwesomeIcon icon={faChevronDown} className="ex-go" flip={open ? "vertical" : undefined} />
      </button>
      {open && (
        <div className="ex-one-in">
          <p className={away ? "ex-warn" : "ex-hint"}>
            {away ? `ابتعد عن الورقة ${away === 1 ? "مرّة واحدة" : away === 2 ? "مرّتين" : `${away} مرّات`}${paper.awaySeconds ? `، ومجموعها ${awayText(paper.awaySeconds)}` : ""}. ${paper.why ? `السبب كما كتبه: «${paper.why}».` : "لم يكتب سبباً."}` : "لم يُسجَّل أيّ غياب عن الورقة."}
          </p>
          {paper.text && <div><h4>الإجابة المكتوبة</h4><p className="ex-text" dir="auto">{paper.text}</p></div>}
          {files.length > 0 && <div><h4>صور الورقة ({files.length})</h4><div className="ex-atts">{files.map((a, i) => <AttachmentView key={i} att={a} compact />)}</div></div>}
          <form className="ex-grade" onSubmit={(e) => { e.preventDefault(); void save(false); }}>
            <div className="ex-score" dir="ltr">
              <input className="ex-field" inputMode="decimal" aria-label="العلامة" value={score} placeholder="—" maxLength={6} onChange={(e) => setScore(e.target.value)} />
              <span>/</span>
              <input className="ex-field" inputMode="numeric" aria-label="العلامة الكاملة" value={max} maxLength={3} onChange={(e) => setMax(e.target.value)} />
            </div>
            <textarea aria-label="ملاحظات للتلميذ" value={notes} maxLength={1500} placeholder="ملاحظاتك: ما كان جيّداً، وما يُراجَع" onChange={(e) => setNotes(e.target.value)} />
            {msg && <p className={msg.ok ? "ex-hint" : "ex-err"} role="status">{msg.t}</p>}
            <div className="ex-acts">
              <button type="submit" className="ex-btn" disabled={!!busy}><FontAwesomeIcon icon={busy === "save" ? faSpinner : faFloppyDisk} spin={busy === "save"} />احفظ فقط</button>
              <button type="button" className="ex-btn ex-primary" disabled={!!busy} onClick={() => save(true)}><FontAwesomeIcon icon={busy === "send" ? faSpinner : faPaperPlane} spin={busy === "send"} />احفظ وأرسل</button>
            </div>
            {grade?.released && !msg && <p className="ex-hint">وصلت النتيجة إلى التلميذ. إن عدّلتها فأرسلها من جديد.</p>}
          </form>
          <Link href={`/messages/${paper.uid}`} className="ex-link">مراسلة التلميذ</Link>
        </div>
      )}
    </article>
  );
}

/** اللوحة نفسها بعد انتهاء المحاكاة: يصحّح الأستاذ على مهله */
export function ExamGradingSheet({ roomId, roomName, grader, open, onClose }: { roomId: string; roomName: string; grader: By; open: boolean; onClose: () => void }) {
  const [papers, setPapers] = useState<ExamPaper[]>([]);
  const [grades, setGrades] = useState<Record<string, ExamGrade>>({});
  useEffect(() => {
    if (!open) return;
    const u1 = listenPapers(roomId, setPapers), u2 = listenGrades(roomId, setGrades);
    return () => { u1(); u2(); };
  }, [open, roomId]);
  return (
    <BottomSheet open={open} onClose={onClose} title="أوراق المحاكاة والتصحيح" maxHeight="92vh">
      <div className="ex" dir="rtl"><ExamPapersPanel {...{ roomId, roomName, papers, grades, grader }} /></div>
    </BottomSheet>
  );
}
