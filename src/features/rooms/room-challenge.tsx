"use client";

import { useBoss } from "@/features/rooms/use-room-roles";
import { bzConfirm } from "@/components/ui/confirm";
import { toast, errorText } from "@/components/ui/toast";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBrain, faPaperPlane, faCheck, faStar, faXmark,
  faTrophy, faLock, faPenToSquare, faLayerGroup,
} from "@fortawesome/free-solid-svg-icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { PAPER_ACCEPT, attachPaper, dropPaper } from "@/features/rooms/attach";
import { AttachmentView } from "@/features/rooms/attachment-view";
import { MathText } from "@/features/rooms/use-katex";
import { MathEditor } from "@/features/rooms/math-editor";
import { saveFlashcard } from "@/features/study/save-flashcard";
import {
  type Challenge, type ChallengeAnswer,
  listenChallenge, listenMyAnswer, listenMyScore, listenAllAnswers, listenScores,
  submitAnswer, createChallenge, closeChallenge, endChallenge,
  type ChallengeAttachment, challengeSecondsLeft,
  showcaseAnswer, setAnswerScore, challengeToCard,
} from "@/features/rooms/challenge";

/* ════════════════════════════════════════════════════════════
   Live Problem — التحدّيات داخل الغرفة

   التلميذ: مساحة حل خاصة به وحده، يعدّلها ما دام التسليم مفتوحاً.
   الأستاذ: كل الحلول في لوحة واحدة، يقيّمها ويعرض أفضلها للجميع.
════════════════════════════════════════════════════════════ */

/* ─────────── هوك مشترك ─────────── */
export function useChallenge(roomId: string) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  useEffect(() => {
    const unsub = listenChallenge(roomId, setChallenge);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId]);
  return challenge;
}

/* ═══════════════════════════════════════════
   1) طبقة التلميذ — شريط دعوة + مساحة الحل
═══════════════════════════════════════════ */
/* عدّاد الوقت — يُحسب من اللحظة المطلقة، فيتّفق كل الأجهزة عليه مهما
   اختلفت ساعاتها. يتحوّل إلى أحمر في آخر دقيقة، ويقول «انتهى الوقت»
   بدل أن يختفي: اختفاء العدّاد يترك التلميذ لا يدري ماذا جرى. */
function ChallengeCountdown({ deadline }: { deadline: number }) {
  const [left, setLeft] = useState(() => Math.round((deadline - Date.now()) / 1000));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.round((deadline - Date.now()) / 1000)), 1000);
    return () => clearInterval(t);
  }, [deadline]);
  const over = left <= 0;
  const urgent = !over && left <= 60;
  const mm = Math.floor(Math.abs(left) / 60);
  const ss = Math.abs(left) % 60;
  return (
    <div className={`mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-bold ${
      over || urgent ? "bg-[var(--bz-red-050)] text-[var(--bz-red)]" : "bg-[var(--bz-blue-050)] text-[var(--bz-blue-700)]"
    }`}>
      <Icon name="timer" size={14} />
      {over ? "انتهى الوقت" : `متبقٍّ ${mm}:${String(ss).padStart(2, "0")}`}
    </div>
  );
}

/** الحقل نفسه هو ما يُضغط: بعض المتصفّحات تتجاهل ‎click()‎ على حقل مخفيّ */
function PaperPick({ busy, pct, label, onFile }: { busy: boolean; pct: number; label: string; onFile: (f?: File | null) => void }) {
  return (
    <label className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-dashed border-border py-3 text-[13px] font-bold transition focus-within:border-primary ${busy ? "cursor-wait text-text-muted" : "cursor-pointer text-primary hover:border-primary"}`}>
      <Icon name="image" size={16} />
      {busy ? (pct ? `يُرفع الملفّ… ${pct}%` : "يُرفع الملفّ…") : label}
      <input type="file" accept={PAPER_ACCEPT} aria-label={label} disabled={busy}
        className="absolute inset-0 h-full w-full cursor-pointer text-[0] opacity-0"
        onChange={(e) => { const f = e.target.files?.[0]; e.currentTarget.value = ""; onFile(f); }} />
    </label>
  );
}

export function StudentChallengeLayer({
  roomId, uid, name, subject, roomName,
}: {
  roomId: string; uid: string; name: string; subject?: string | null; roomName?: string;
}) {
  const boss = useBoss();
  const challenge = useChallenge(roomId);
  const [myAnswer, setMyAnswer] = useState<ChallengeAnswer | null>(null);
  const [myScore, setMyScore] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [myAtt, setMyAtt] = useState<ChallengeAttachment | null>(null);
  const [attErr, setAttErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pct, setPct] = useState(0);

  // نستعيد مرفق الحلّ المُسلَّم عند فتح المساحة للتعديل
  useEffect(() => {
    if (open && myAnswer?.attachment) setMyAtt(myAnswer.attachment);
  }, [open, myAnswer?.attachment?.url]);   // eslint-disable-line react-hooks/exhaustive-deps
  const answerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const unsub = listenMyAnswer(roomId, uid, setMyAnswer);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, uid]);
  useEffect(() => {
    const unsub = listenMyScore(roomId, uid, setMyScore);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, uid]);

  // فتح مساحة الحل يبدأ من آخر نسخة سلّمها التلميذ
  useEffect(() => { if (open) setDraft(myAnswer?.text ?? ""); }, [open, myAnswer?.text]);

  if (!challenge) return null;

  const submitted = !!myAnswer;
  const canEdit = challenge.open;

  async function send() {
    if ((!draft.trim() && !myAtt) || busy) return;
    setBusy(true);
    await submitAnswer(roomId, uid, name, draft, myAtt ?? undefined);
    setBusy(false);
    setOpen(false);
    setJustSent(true);
    // 6 ثوانٍ تكفي لرؤية التأكيد ولا تُبقيه مزعجاً
    setTimeout(() => setJustSent(false), 6000);
  }

  /* رفع صورة الحلّ. أشيع طريقة: يحلّ على ورقته ثم يصوّرها — فمنع ذلك
     كان سيجعل الميزة نظرية. */
  async function pickAnswerFile(f: File | null | undefined) {
    if (!f) return;
    setAttErr(""); setPct(0); setUploading(true);
    try { setMyAtt(await attachPaper(roomId, "work", f, setPct)); }
    catch (e) { setAttErr(errorText(e, "لم يُرفع الملفّ. أعد المحاولة.")); }
    finally { setUploading(false); }
  }

  function saveToCards() {
    if (!challenge || !myAnswer) return;
    const card = challengeToCard(challenge.question, myAnswer.text);
    saveFlashcard({ uid, front: card.front, back: card.back, subject: subject || "general", source: roomName });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1600);
  }

  return (
    <>
      {/* شريط الدعوة — لا يحجب السبورة */}
      <button
        onClick={() => setOpen(true)}
        className={`pointer-events-auto absolute bottom-3 left-1/2 z-[58] flex max-w-[92%] -translate-x-1/2 items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-bold shadow-xl transition active:scale-95 bz-radial-in ${
          submitted
            ? "bg-secondary text-white"
            : "bg-gradient-primary text-white"
        }`}
      >
        <FontAwesomeIcon icon={submitted ? faCheck : faBrain} className="h-4 w-4 shrink-0" />
        <span className="truncate">
          {submitted
            ? /* بعد ثوانٍ من التسليم تهدأ الرسالة إلى «حلّك مُسلَّم».
                 «اضغط للتعديل» نداء إلى فعل، وإبقاؤه ساعةً يجعل التلميذ
                 يظنّ أنّ عليه فعل شيء لم يفعله. */
              justSent
                ? "تمّ تسليم حلّك ✓"
                : canEdit ? "حلّك مُسلَّم — يمكنك تعديله" : "حلّك مُسلَّم"
            : "تحدٍّ جديد — ابدأ الحل"}
        </span>
      </button>

      <BottomSheet open={open} onClose={() => setOpen(false)} title="تحدّي الحصة" maxHeight="88vh">
        <div className="pb-2">
          {/* السؤال */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5">
            <MathText text={challenge.question} className="text-sm font-semibold leading-relaxed text-text-primary" />

            {/* المرفق: الصورة تُعرض داخل البطاقة (التمرين نفسه غالباً)،
                والمستند يُفتح في تبويب — لا نُحمّل PDF داخل بطاقة صغيرة. */}
            {challenge.attachment && (
              <div className="mt-2.5">
                <AttachmentView att={challenge.attachment} />
              </div>
            )}

            {challenge.deadline && <ChallengeCountdown deadline={challenge.deadline} />}
          </div>

          {/* تقييم الأستاذ إن وُجد */}
          {myScore !== null && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-400/15 px-3 py-2">
              <FontAwesomeIcon icon={faStar} className="h-4 w-4 text-amber-500" />
              <span className="text-sm font-bold text-amber-600">تقييم {boss}: {myScore}/5</span>
            </div>
          )}

          {/* مساحة الحل الخاصة */}
          {canEdit ? (
            <>
              <label className="mt-4 block text-[13px] font-bold text-text-muted">مساحة حلّك (لا يراها إلا أنت و{boss})</label>
              <MathEditor
                taRef={answerRef}
                value={draft}
                onChange={setDraft}
                placeholder="اكتب خطوات حلّك هنا… الصق معادلة أو اخترها من الرموز تحت"
                rows={7}
              />

              {/* إرفاق الحلّ: صورة الورقة أو ملفّ */}
              <div className="mt-3 rounded-xl border border-border p-3">
                <p className="mb-2 text-[13px] font-bold text-text-muted">
                  حللت على ورقة؟ صوّرها وأرفقها — أو أرفق ملفّاً
                </p>
                {myAtt ? (
                  <div className="space-y-2">
                    <AttachmentView att={myAtt} compact />
                    <button onClick={() => { if (myAtt.url !== myAnswer?.attachment?.url) dropPaper(myAtt); setMyAtt(null); }}
                      className="flex items-center gap-1.5 text-[13px] font-bold text-text-muted hover:text-danger">
                      <Icon name="trash" size={12} /> إزالة المرفق
                    </button>
                  </div>
                ) : (
                  <PaperPick busy={uploading} pct={pct} label="أرفق صورة أو ملفّاً" onFile={pickAnswerFile} />
                )}
                {attErr && <p className="mt-1.5 text-[13px] font-bold text-danger">{attErr}</p>}
              </div>
              <button
                onClick={send}
                disabled={(!draft.trim() && !myAtt) || busy || uploading}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-primary py-3 text-sm font-bold text-white transition active:scale-95 disabled:opacity-50"
              >
                <FontAwesomeIcon icon={submitted ? faPenToSquare : faPaperPlane} className="h-4 w-4" />
                {busy ? "..." : submitted ? "تحديث حلّي" : "تسليم الحل"}
              </button>
            </>
          ) : (
            <div className="mt-4 rounded-2xl border border-border bg-border p-3.5">
              <p className="flex items-center gap-2 text-sm font-bold text-text-muted">
                <FontAwesomeIcon icon={faLock} className="h-3.5 w-3.5" /> أُغلق التسليم
              </p>
              {myAnswer && (
                <MathText text={myAnswer.text} className="mt-2 text-sm leading-relaxed text-text-primary" />
              )}
            </div>
          )}

          {/* أفضل حل يعرضه الأستاذ */}
          {challenge.showcase && (
            <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3.5">
              <p className="flex items-center gap-2 text-[13px] font-bold text-amber-600">
                <FontAwesomeIcon icon={faTrophy} className="h-3.5 w-3.5" />
                أفضل حل — {challenge.showcase.name}
              </p>
              <MathText text={challenge.showcase.text} className="mt-2 text-sm leading-relaxed text-text-primary" />
            </div>
          )}

          {/* حفظ في بطاقات المراجعة */}
          {myAnswer && (
            <button
              onClick={saveToCards}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-sm font-bold text-text-muted transition active:scale-95 hover:border-primary hover:text-primary"
            >
              <FontAwesomeIcon icon={justSaved ? faCheck : faLayerGroup} className="h-4 w-4" />
              {justSaved ? "حُفظ في بطاقاتك ✓" : "احفظ التحدي وحلّه في بطاقات المراجعة"}
            </button>
          )}
        </div>
      </BottomSheet>
    </>
  );
}

/* ═══════════════════════════════════════════
   2) إنشاء تحدٍّ — للأستاذ
═══════════════════════════════════════════ */
export function CreateChallengeSheet({ roomId, open, onClose }: {
  roomId: string; open: boolean; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [att, setAtt] = useState<ChallengeAttachment | null>(null);
  const [upErr, setUpErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pct, setPct] = useState(0);
  const qRef = useRef<HTMLTextAreaElement>(null);

  /* التمرين قد يكون **صورة** لا نصّاً — تصوير تمرين من الكتاب أشيع بكثير
     من إعادة كتابته. فنقبل البدء بمرفق وحده. */
  async function pickFile(f: File | null | undefined) {
    if (!f) return;
    setUpErr(""); setPct(0); setUploading(true);
    try { setAtt(await attachPaper(roomId, "task", f, setPct)); }
    catch (e) { setUpErr(errorText(e, "لم يُرفع الملفّ. أعد المحاولة.")); }
    finally { setUploading(false); }
  }

  async function start() {
    if ((!q.trim() && !att) || busy || uploading) return;
    setBusy(true);
    try {
      await createChallenge(roomId, q, {
        attachment: att ?? undefined,
        minutes: minutes || undefined,
      });
    } catch {
      setBusy(false);
      toast.error("تعذّر إرسال التحدّي — تحقّق من الاتصال وأعد المحاولة");
      return;
    }
    setBusy(false);
    setQ(""); setAtt(null); setMinutes(0);
    onClose();
    // كان الإرسال صامتاً: يُغلق النموذج ولا يدري الأستاذ أوصل أم لا.
    toast.success(minutes ? `أُرسل التحدّي للجميع — ${minutes} د للإجابة` : "أُرسل التحدّي — يظهر الآن عند كل التلاميذ");
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="تمرين مباشر" maxHeight="80vh">
      <div className="pb-2">
        <p className="px-1 text-[13px] leading-relaxed text-text-muted">
          اكتب التمرين. سيحصل كل تلميذ على مساحة حل خاصة، وتصلك كل الحلول في لوحة واحدة.
        </p>
        <MathEditor
          taRef={qRef}
          value={q}
          onChange={setQ}
          placeholder="مثال: احسب نهاية (x²−1)/(x−1) لمّا x يؤول إلى 1، مع تبرير كل خطوة. الصق المعادلة كما هي أو اخترها من الرموز"
          rows={5}
          autoFocus
          previewLabel="معاينة كما سيراها التلاميذ"
        />

        {/* المرفق */}
        <div className="mt-3 rounded-xl border border-border p-3">
          <p className="mb-2 text-[13px] font-bold text-text-muted">
            أرفق صورة التمرين أو ملفّاً (اختياري)
          </p>
          {att ? (
            <div className="flex items-center gap-2 rounded-lg bg-background p-2">
              <Icon name={att.kind === "image" ? "image" : "file"} size={15} className="text-primary" />
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{att.name}</span>
              <button onClick={() => { dropPaper(att); setAtt(null); }} aria-label="إزالة المرفق"
                className="text-text-muted hover:text-danger">
                <Icon name="close" size={14} />
              </button>
            </div>
          ) : (
            <PaperPick busy={uploading} pct={pct} label="اختر صورة أو PDF أو Word" onFile={pickFile} />
          )}
          {upErr && <p className="mt-1 text-[13px] font-bold text-danger">{upErr}</p>}
        </div>

        {/* المؤقّت — مدمج مع التحدّي كما طلبت */}
        <div className="mt-3 rounded-xl border border-border p-3">
          <p className="mb-2 text-[13px] font-bold text-text-muted">
            وقت الحلّ (اختياري) — يظهر عدّ تنازلي لكل التلاميذ
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[0, 5, 10, 15, 20, 30, 45].map((m) => (
              <button key={m} onClick={() => setMinutes(m)}
                className={`rounded-lg px-2.5 py-1 text-[13px] font-bold transition ${
                  minutes === m
                    ? "bg-[var(--bz-blue)] text-white"
                    : "border border-border text-text-muted hover:border-primary hover:text-primary"
                }`}>
                {m === 0 ? "بلا وقت" : `${m} د`}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 px-1 text-[13px] text-text-muted">
          بدء تحدٍّ جديد يمسح حلول التحدي السابق.
        </p>
        <button
          onClick={start}
          disabled={!q.trim() || busy}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-primary py-3 text-sm font-bold text-white transition active:scale-95 disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faBrain} className="h-4 w-4" />
          {busy ? "..." : "ابدأ التحدي"}
        </button>
      </div>
    </BottomSheet>
  );
}

/* ═══════════════════════════════════════════
   3) لوحة الأستاذ — كل الحلول في مكان واحد
═══════════════════════════════════════════ */
export function TeacherChallengePanel({ roomId, memberCount }: {
  roomId: string; memberCount: number;
}) {
  const challenge = useChallenge(roomId);
  const [answers, setAnswers] = useState<ChallengeAnswer[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const unsub = listenAllAnswers(roomId, setAnswers);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId]);
  useEffect(() => {
    const unsub = listenScores(roomId, setScores);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId]);

  const showcasedText = challenge?.showcase?.text;
  const sorted = useMemo(
    () => [...answers].sort((a, b) => (scores[b.uid] ?? 0) - (scores[a.uid] ?? 0) || a.at - b.at),
    [answers, scores]
  );

  if (!challenge) {
    return (
      <p className="py-8 text-center text-sm text-text-muted">
        لا يوجد تحدٍّ نشط. ابدأ واحداً ليحلّه التلاميذ مباشرة.
      </p>
    );
  }

  return (
    <div className="pb-2">
      {/* السؤال + الحالة */}
      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5">
        <MathText text={challenge.question} className="text-sm font-semibold leading-relaxed text-text-primary" />
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[13px] font-bold text-primary">
            {answers.length} من {Math.max(memberCount - 1, answers.length)} سلّموا
          </span>
          <span className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${
            challenge.open ? "bg-secondary/10 text-secondary" : "bg-border text-text-muted"
          }`}>
            {challenge.open ? "التسليم مفتوح" : "التسليم مغلق"}
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {challenge.open ? (
            <button
              onClick={() => closeChallenge(roomId)}
              className="rounded-lg bg-warning/10 px-3 py-1.5 text-[13px] font-bold text-warning active:scale-95"
            >
              إغلاق التسليم
            </button>
          ) : null}
          <button
            onClick={async () => { if (await bzConfirm({ title: "إنهاء التحدي؟", body: "تُحذف كل حلول التلاميذ.", confirmLabel: "إنهاء", danger: true })) endChallenge(roomId); }}
            className="rounded-lg bg-danger/10 px-3 py-1.5 text-[13px] font-bold text-danger active:scale-95"
          >
            إنهاء التحدي
          </button>
          {challenge.showcase && (
            <button
              onClick={() => showcaseAnswer(roomId, null)}
              className="rounded-lg bg-border px-3 py-1.5 text-[13px] font-bold text-text-muted active:scale-95"
            >
              إخفاء أفضل حل
            </button>
          )}
        </div>
      </div>

      {/* الحلول */}
      {answers.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-muted">لم يسلّم أحد بعد...</p>
      ) : (
        <div className="mt-3 space-y-2.5">
          {sorted.map((a) => {
            const isShowcased = showcasedText === a.text;
            const open = expanded === a.uid;
            return (
              <div
                key={a.uid}
                className={`rounded-2xl border p-3 ${isShowcased ? "border-amber-400/50 bg-amber-400/10" : "border-border bg-surface"}`}
              >
                <button
                  onClick={() => setExpanded(open ? null : a.uid)}
                  className="flex w-full items-center gap-2 text-right"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-bold text-text-primary">
                    {isShowcased && <Icon name="star" size={12} className="ml-1 inline text-[#D08217]" />}{a.name}
                  </span>
                  {scores[a.uid] != null && (
                    <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[13px] font-bold text-amber-600">
                      {scores[a.uid]}/5
                    </span>
                  )}
                  <span className="shrink-0 text-[13px] text-text-muted">{open ? "▲" : "▼"}</span>
                </button>

                {open && (
                  <>
                    {a.text?.trim() && (
                      <MathText text={a.text} className="mt-2.5 border-t border-border pt-2.5 text-sm leading-relaxed text-text-primary" />
                    )}

                    {/* مرفق التلميذ: الأستاذ يمرّ على عشرات الحلول، فالمعاينة
                        مضغوطة ويكبّرها بضغطة عند الحاجة. */}
                    {a.attachment && (
                      <div className={a.text?.trim() ? "mt-2" : "mt-2.5 border-t border-border pt-2.5"}>
                        <AttachmentView att={a.attachment} compact />
                      </div>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-bold text-text-muted">التقييم:</span>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          onClick={() => setAnswerScore(roomId, a.uid, scores[a.uid] === n ? null : n)}
                          aria-label={`تقييم ${n}`}
                          className={`grid h-7 w-7 place-items-center rounded-lg text-[13px] font-bold transition active:scale-90 ${
                            (scores[a.uid] ?? 0) >= n ? "bg-amber-400/20 text-amber-600" : "bg-border text-text-muted"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                      <button
                        onClick={() => showcaseAnswer(roomId, isShowcased ? null : a)}
                        className={`mr-auto flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition active:scale-95 ${
                          isShowcased ? "bg-border text-text-muted" : "bg-secondary/10 text-secondary"
                        }`}
                      >
                        <FontAwesomeIcon icon={isShowcased ? faXmark : faTrophy} className="h-3 w-3" />
                        {isShowcased ? "إلغاء العرض" : "اعرضه كأفضل حل"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
