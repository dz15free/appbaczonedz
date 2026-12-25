"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { toast } from "@/components/ui/toast";
import { type AnonQuestion, deleteAnonQuestion, markAnonAnswered, sendAnonQuestion } from "@/features/rooms/rooms";
import type { KitShape } from "@/features/whiteboard/night";
import { boundsOf } from "@/features/whiteboard/shape-geometry";
import { typedToTex } from "@/features/rooms/qism/plain-math";
import { Glyph } from "@/features/rooms/qism/glyph";
import { useBoss } from "@/features/rooms/use-room-roles";

/* ════════════════════════════════════════════════════════════
   أسئلة التلاميذ بلا أسماء

   السؤال يظهر عند الأستاذ بنصّه فوق السبورة لحظة وصوله: كان رقماً على
   زرّ «أدوات الحصّة» فقط، فيمرّ الدرس ولا يراه أحد.
   ════════════════════════════════════════════════════════════ */

function ago(at: number, now: number): string {
  const m = Math.floor((now - at) / 60_000);
  if (m < 1) return "الآن";
  if (m >= 60) { const h = Math.floor(m / 60); return h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`; }
  return m === 1 ? "قبل دقيقة" : m === 2 ? "قبل دقيقتين" : m <= 10 ? `قبل ${m} دقائق` : `قبل ${m} دقيقة`;
}

const countOf = (n: number) => (n === 1 ? "سؤال جديد" : n === 2 ? "سؤالان" : n <= 10 ? `${n} أسئلة` : `${n} سؤالاً`);

/** السؤال سطوراً من اليمين، بعرض نصف السبورة تقريباً */
export function questionShapes(q: string): KitShape[] {
  const size = 3, right = 0.96, max = 0.5;
  const wide = (t: string) => { const b = boundsOf({ id: "", kind: "text", size, points: [{ x: 0, y: 0 }], text: typedToTex(t) }); return b ? b.x1 - b.x0 : 0; };
  const rtl = /[\u0600-\u06FF]/.test(q);
  const lines: string[] = [];
  for (const row of q.split(/\n+/)) {
    let cur = "";
    for (const w of row.trim().split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && wide(next) > max) { lines.push(cur); cur = w; } else cur = next;
    }
    if (cur) lines.push(cur);
  }
  return lines.map((t, i) => ({
    kind: "text", size, color: "#f59e0b", text: typedToTex(t),
    points: [{ x: rtl ? Math.max(0.02, right - wide(t)) : 0.05, y: 0.08 + i * 0.065 }],
  }));
}

interface TeacherProps { roomId: string; questions: AnonQuestion[]; onBoard: (q: AnonQuestion) => void }

/* ── عند الأستاذ: البطاقة فوق السبورة ── */
export function QuestionCard({ roomId, questions, onBoard, onAll, calm }: TeacherProps & { onAll: () => void; /** أثناء الجلسة: شارة صغيرة لا بطاقة فوق الحلقة */ calm?: boolean }) {
  const open = useMemo(() => questions.filter((q) => !q.answered).sort((a, b) => a.at - b.at), [questions]);
  const [min, setMin] = useState(false);
  const [placed, setPlaced] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  const last = useRef(0);
  const newest = open.length ? open[open.length - 1].at : 0;
  /* سؤال جديد يفتح البطاقة من جديد ولو طُويت */
  useEffect(() => { if (newest > last.current) { last.current = newest; setMin(!!calm); setNow(Date.now()); } }, [newest, calm]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(t); }, []);

  const q = open[0];
  if (!q) return null;
  if (min) return <button type="button" className="q-qchip" onClick={() => setMin(false)}><Glyph name="q" size={18} />{countOf(open.length)}</button>;
  return (
    <section className="q-qcard" role="status" aria-label="سؤال من تلميذ">
      <header>
        <Glyph name="q" size={18} /><strong>سؤال من تلميذ</strong><span>{ago(q.at, now)}</span>
        <button type="button" className="q-x" onClick={() => setMin(true)} aria-label="لاحقاً، أبقِه في الانتظار"><Glyph name="x" size={17} /></button>
      </header>
      <p dir="auto">{q.text}</p>
      <div>
        <button type="button" className="q-btn q-primary" disabled={placed.has(q.id)} onClick={() => { onBoard(q); setPlaced((s) => new Set(s).add(q.id)); setMin(true); }}>{placed.has(q.id) ? "في السبورة" : "إضافة إلى السبورة"}</button>
        <button type="button" className="q-btn q-soft" onClick={() => { markAnonAnswered(roomId, q.id).catch(() => toast.error("لم يُحفظ. أعد المحاولة.")); }}><Glyph name="check" size={18} />أجبت عنه</button>
      </div>
      {open.length > 1 && <button type="button" className="q-qmore" onClick={onAll}>{open.length === 2 ? "سؤال آخر ينتظر" : open.length === 3 ? "سؤالان آخران ينتظران" : `${open.length - 1} أسئلة أخرى تنتظر`}</button>}
    </section>
  );
}

/* ── عند الأستاذ: كلّ الأسئلة ── */
export function QuestionsPanel({ roomId, questions, onBoard }: TeacherProps) {
  const now = Date.now();
  if (!questions.length) return <p className="q-qnone">لا أسئلة بعد. يرسلها التلاميذ من «المزيد»، دون أن تظهر أسماؤهم، وتراها هنا وفوق السبورة.</p>;
  const list = [...questions].sort((a, b) => Number(!!a.answered) - Number(!!b.answered) || (a.answered ? b.at - a.at : a.at - b.at));
  return (
    <div className="q-qlist">
      {list.map((q) => (
        <article key={q.id} data-done={q.answered || undefined}>
          <p dir="auto">{q.text}</p>
          <span>{q.answered ? "أجبت عنه" : ago(q.at, now)}</span>
          <div>
            {!q.answered && <button type="button" className="q-btn q-soft" onClick={() => onBoard(q)}>إضافة إلى السبورة</button>}
            {!q.answered && <button type="button" className="q-btn q-soft" onClick={() => { markAnonAnswered(roomId, q.id).catch(() => toast.error("لم يُحفظ. أعد المحاولة.")); }}>أجبت عنه</button>}
            <button type="button" className="q-x" aria-label="حذف السؤال" onClick={() => { deleteAnonQuestion(roomId, q.id).catch(() => toast.error("لم يُحذف. أعد المحاولة.")); }}><Glyph name="x" size={17} /></button>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ── عند التلميذ: أسئلتي ──
   المعرّفات في هذا الجهاز وحده: القاعدة لا تعرف من سأل. */
const mineKey = (roomId: string) => `bz-asked-${roomId}`;
const readMine = (roomId: string): string[] => { try { return JSON.parse(sessionStorage.getItem(mineKey(roomId)) || "[]") as string[]; } catch { return []; } };

export interface MyQuestions { list: AnonQuestion[]; send: (t: string) => Promise<void> }

export function useMyQuestions(roomId: string, enabled: boolean): MyQuestions {
  const [ids, setIds] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, AnonQuestion>>({});
  const told = useRef<Set<string>>(new Set());
  useEffect(() => { setIds(readMine(roomId)); }, [roomId]);
  useEffect(() => {
    if (!enabled || !ids.length) return;
    const offs = ids.map((id) => onValue(ref(rtdb, `roomLive/${roomId}/anonQuestions/${id}`), (s) => {
      const v = s.val() as Omit<AnonQuestion, "id"> | null;
      setRows((r) => { const n = { ...r }; if (v) n[id] = { id, ...v }; else delete n[id]; return n; });
      if (v && !v.answered) told.current.add(id);
      else if (v?.answered && told.current.delete(id)) toast.success("وصل الجواب عن سؤالك");
    }, () => {}));
    return () => { offs.forEach((u) => { if (typeof u === "function") u(); }); };
  }, [roomId, enabled, ids]);
  const send = useCallback(async (t: string) => {
    const id = await sendAnonQuestion(roomId, t);
    if (!id) return;
    const next = [...readMine(roomId), id].slice(-20);
    try { sessionStorage.setItem(mineKey(roomId), JSON.stringify(next)); } catch { /* وضع خاصّ */ }
    setIds(next);
  }, [roomId]);
  const list = useMemo(() => ids.map((id) => rows[id]).filter(Boolean).reverse(), [ids, rows]);
  return { list, send };
}

export function AskPanel({ mine, onSent }: { mine: MyQuestions; onSent: () => void }) {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  const boss = useBoss();
  return (
    <form className="q-form" onSubmit={(e) => {
      e.preventDefault();
      if (!t.trim() || busy) return;
      setBusy(true);
      mine.send(t).then(() => { setT(""); toast.success(`ظهر سؤالك عند ${boss}، دون اسمك`); onSent(); })
        .catch(() => toast.error("لم يُرسل السؤال. أعد المحاولة.")).finally(() => setBusy(false));
    }}>
      <p>يظهر سؤالك عند {boss} في الحال. اسمك لا يظهر، لا له ولا لزملائك.</p>
      <label><span>ما الذي لم تفهمه؟</span><textarea rows={4} maxLength={500} dir="auto" value={t} placeholder="مثال: لماذا تغيّرت الإشارة في السطر الثالث؟" onChange={(e) => setT(e.target.value)} /></label>
      <button type="submit" className="q-btn q-primary" disabled={!t.trim() || busy}>{busy ? "لحظة…" : "أرسله دون اسمي"}</button>
      {mine.list.length > 0 && (
        <div className="q-qlist q-qmine">
          <strong>أسئلتك</strong>
          {mine.list.map((q) => <article key={q.id} data-done={q.answered || undefined}><p dir="auto">{q.text}</p><span>{q.answered ? `أجاب عنه ${boss}` : "وصل، ينتظر الجواب"}</span></article>)}
        </div>
      )}
    </form>
  );
}
