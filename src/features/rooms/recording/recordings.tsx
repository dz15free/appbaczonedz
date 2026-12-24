"use client";

import "@/features/rooms/recording/recording.css";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { bzConfirm, bzPrompt } from "@/components/ui/confirm";
import { toast } from "@/components/ui/toast";
import { Glyph } from "@/features/rooms/qism/glyph";
import { listRecordings, recApi, type RecInfo } from "@/features/rooms/recording/client";
import { clock, lengthText } from "@/features/rooms/recording/format";
import { cutRecording, flushKept, idleState, onRecState, recState, startRecording, stopRecording } from "@/features/rooms/recording/recorder";

const Replay = dynamic(() => import("@/features/rooms/recording/replay").then((m) => m.Replay), { ssr: false });
const NOTE = "يُسجَّل صوتك والسبورة والملفّ المعروض. لا يُسجَّل صوت التلاميذ ولا الدردشة، ولا يراه أحد قبل أن تنشره.";
const say = (e: unknown, or: string) => toast.error(e instanceof Error && e.message ? e.message : or);

/** تسجيل الحصّة من جهة الأستاذ. `mark` تُعلم القسم كلّه أنّ الحصّة تُسجَّل */
export function useRecorder(uid: string, roomId: string, isOwner: boolean, live: boolean, mark: (on: boolean) => void, marked: boolean) {
  const s = useSyncExternalStore(onRecState, recState, idleState);
  const on = s.roomId === roomId && s.phase !== "idle";
  const markRef = useRef(mark);
  markRef.current = mark;
  const [saved, setSaved] = useState(0);

  const start = useCallback(async (again?: string) => {
    try { await startRecording(uid, roomId, again); if (!again) toast.success("بدأ التسجيل، ويرى التلاميذ ذلك."); return true; }
    catch (e) { if (!again) say(e, "لم يبدأ التسجيل. أعد المحاولة."); return false; }
  }, [uid, roomId]);
  const stop = useCallback(async () => {
    const r = await stopRecording();
    if (!r.error) toast.success("حُفظ التسجيل. انشره حين تريد.");
  }, []);

  /* انتهى لأيّ سبب (الزرّ، أو امتلاء المساحة): الشارة تختفي عند الجميع */
  const was = useRef(false);
  useEffect(() => { if (was.current && !on) { markRef.current(false); setSaved((n) => n + 1); if (s.error) toast.error(s.error); } was.current = on; }, [on, s.error]);

  /* الشارة حقّ لمن يحضر: ما دام التسجيل جارياً تبقى ظاهرة */
  useEffect(() => { if (on && !marked) markRef.current(true); }, [on, marked]);

  /* عاد بعد تحديث الصفحة: يُكمل التسجيل نفسه، ويُرفع ما بقي في الجهاز */
  const back = useRef(false);
  useEffect(() => {
    if (!isOwner || !live || back.current) return;
    back.current = true;
    void flushKept(uid, roomId).then(() => { const id = cutRecording(roomId); if (!id) { if (recState().phase !== "idle") return; const u = new URL(window.location.href); if (u.searchParams.get("record") !== "1") { markRef.current(false); return; } /* اختار «سجّل الحصّة» عند إنشاء الغرفة */ u.searchParams.delete("record"); window.history.replaceState(window.history.state, "", u); void start(); } else void start(id).then((ok) => { if (ok) toast.info("عاد تسجيل الحصّة من حيث توقّف."); }); });
  }, [isOwner, live, uid, roomId, start]);
  /* خرج من القسم والتسجيل جارٍ: يُختم ولا يبقى مفتوحاً */
  useEffect(() => () => { if (recState().roomId === roomId && recState().phase !== "idle") { markRef.current(false); void stopRecording(); } }, [roomId]);

  return { on, phase: on ? s.phase : "idle" as const, since: s.since, before: s.before, waiting: s.waiting, start, stop, saved };
}
export type RecorderUI = ReturnType<typeof useRecorder>;

function Elapsed({ since, before }: { since: number; before: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  return <b dir="ltr">{clock(before + now - since)}</b>;
}

/** يراها الجميع ما دامت الحصّة تُسجَّل. وعند الأستاذ: المدّة، والضغط يفتح لوحتها */
export function RecBadge({ rec, onOpen }: { rec?: RecorderUI; onOpen?: () => void }) {
  if (!rec) return <span className="q-rec" role="status"><i />الحصّة تُسجَّل</span>;
  return <button type="button" className="q-rec" onClick={onOpen} title="تسجيل الحصّة"><i />{rec.phase === "on" ? <Elapsed since={rec.since} before={rec.before} /> : rec.phase === "saving" ? "نحفظ…" : "لحظة…"}</button>;
}

/** قائمة التسجيلات، وعند الأستاذ زرّ البدء والنشر */
export function Recordings({ roomId, subject, isOwner = false, rec, title, bare, paid }: { roomId: string; subject?: string | null; isOwner?: boolean; rec?: RecorderUI; title?: string; /** لا يظهر شيء إن لم يوجد تسجيل */ bare?: boolean; /** غرفة مدفوعة: الاسم والمدّة يظهران في صفحة الشراء */ paid?: boolean }) {
  const [list, setList] = useState<RecInfo[] | null>(null);
  const [can, setCan] = useState(false);
  const [bad, setBad] = useState("");
  const [play, setPlay] = useState<RecInfo | null>(null);
  const [busy, setBusy] = useState("");
  const close = useCallback(() => setPlay(null), []);
  const pull = useCallback(() => listRecordings(roomId).then((r) => { setList(r.list); setCan(r.canRecord); setBad(""); }).catch((e: Error) => setBad(e.message)), [roomId]);
  const waiting = rec?.waiting ?? 0, saved = rec?.saved ?? 0;
  useEffect(() => { void pull(); }, [pull, saved, waiting]);

  /* رابط التسجيل نفسه: ‎?rec=…‎ يفتحه مباشرة */
  const linked = useRef(false);
  useEffect(() => {
    if (linked.current || !list) return;
    linked.current = true;
    const id = new URLSearchParams(window.location.search).get("rec"), r = id && list.find((x) => x.id === id);
    if (r) setPlay(r);
  }, [list]);

  const act = async (r: RecInfo, action: string, body: Record<string, unknown>, done: string) => {
    setBusy(r.id);
    try { await recApi(action, { roomId, recId: r.id, ...body }); toast.success(done); await pull(); } catch (e) { say(e, "لم تتمّ العمليّة. أعد المحاولة."); } finally { setBusy(""); }
  };
  const publish = async (r: RecInfo) => {
    if (r.status === "published") { await act(r, "publish", { on: false }, "لم يعد التلاميذ يرونه."); return; }
    if (await bzConfirm({ title: "نشر التسجيل؟", body: paid ? "يشاهده من دفع فقط. ويظهر اسمه ومدّته في صفحة الشراء، فاختر له اسماً واضحاً." : "يشاهده كلّ من يحقّ له دخول هذه الغرفة، ويمكنك إخفاؤه أو حذفه متى شئت.", confirmLabel: "نشر" })) await act(r, "publish", { on: true }, "نُشر التسجيل للتلاميذ.");
  };
  const rename = async (r: RecInfo) => { const t = await bzPrompt({ title: "اسم التسجيل", defaultValue: r.title, confirmLabel: "حفظ" }); if (t?.trim()) await act(r, "rename", { title: t.trim() }, "حُفظ الاسم."); };
  const del = async (r: RecInfo) => { if (await bzConfirm({ title: "حذف التسجيل؟", body: `«${r.title}» يُحذف نهائياً ولا يمكن استرجاعه.`, confirmLabel: "حذف", danger: true })) await act(r, "delete", {}, "حُذف التسجيل."); };
  const link = (r: RecInfo) => { const url = `${window.location.origin}/rooms/${roomId}?rec=${r.id}`; navigator.clipboard?.writeText(url).then(() => toast.success("نُسخ رابط التسجيل")).catch(() => void bzPrompt({ title: "رابط التسجيل", defaultValue: url, readOnly: true })); };

  const shown = list?.filter((r) => r.size > 0) ?? [];
  if (bare && !shown.length) return null;
  return (
    <div className="q-recs">
      {title && <h2>{title}</h2>}
      {rec && isOwner && (can || rec.on) && (
        <div className="q-recs-go">
          {rec.on
            ? <button type="button" className="q-btn q-danger" disabled={rec.phase !== "on"} onClick={() => void rec.stop()}><Glyph name="pause" size={20} />{rec.phase === "saving" ? "نحفظ التسجيل…" : rec.phase === "starting" ? "لحظة…" : "إنهاء التسجيل وحفظه"}</button>
            : <button type="button" className="q-btn q-primary" onClick={() => void rec.start()}><Glyph name="mic" size={20} />سجّل هذه الحصّة</button>}
          <p>{NOTE}</p>
          {waiting > 0 && !rec.on && <p role="status">بقي جزء يُرفع. لا تغلق الصفحة حتى يكتمل.</p>}
        </div>
      )}
      {bad ? <p role="alert">{bad}</p> : list === null ? <p>لحظة…</p> : !shown.length ? <p>{isOwner ? "لا تسجيلات بعد." : "لا تسجيلات منشورة في هذه الغرفة بعد."}</p> : (
        <ul>
          {shown.map((r) => (
            <li key={r.id}>
              <div><strong dir="auto">{r.title}</strong><span>{[new Date(r.at).toLocaleDateString("ar-DZ", { day: "numeric", month: "long" }), lengthText(r.ms), isOwner && (r.status === "published" ? "منشور" : r.status === "rec" ? "يُسجَّل" : "لم يُنشر بعد")].filter(Boolean).join("، ")}</span></div>
              <div>
                <button type="button" className={`q-btn${isOwner && r.status === "draft" ? "" : " q-primary"}`} onClick={() => setPlay(r)}><Glyph name="play" size={18} />شاهد</button>
                {isOwner && r.status !== "rec" && <button type="button" className={`q-btn${r.status === "draft" ? " q-primary" : ""}`} disabled={busy === r.id} onClick={() => void publish(r)}>{r.status === "published" ? "إخفاء" : "نشر للتلاميذ"}</button>}
                {r.status === "published" && <button type="button" className="q-btn" onClick={() => link(r)}>نسخ الرابط</button>}
                {isOwner && r.status !== "rec" && <><button type="button" className="q-btn" onClick={() => void rename(r)}>تغيير الاسم</button><button type="button" className="q-btn q-danger" disabled={busy === r.id} onClick={() => void del(r)}>حذف</button></>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {play && <Replay roomId={roomId} rec={play} subject={subject} onClose={close} />}
    </div>
  );
}
