"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ref, onValue, set } from "firebase/database";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleHalfStroke } from "@fortawesome/free-solid-svg-icons";
import { faCircle } from "@fortawesome/free-regular-svg-icons";
import { isFirebaseConfigured, rtdb } from "@/lib/firebase/config";
import { useAuth } from "@/features/auth/auth-provider";

/* ════════════════════════════════════════════════════════════
   التقدّم في الملخّصات — من «متتبّع الدروس» نفسه
   (`studyProgress/<uid>/lessons/<معرّف الدرس>` = todo | partial | done)،
   وهو ما يقرؤه التطبيق في «أتقنت x/y». لا عقدة جديدة.
   الزائر بلا حساب لا يرى شيئاً هنا — الصفحات تبقى كما هي له.
════════════════════════════════════════════════════════════ */

type Status = "todo" | "partial" | "done";
const NEXT: Record<Status, Status> = { todo: "partial", partial: "done", done: "todo" };

let progress: Record<string, Status> = {};
let uidNow: string | null = null;
let stop: (() => void) | null = null;
const subs = new Set<(p: Record<string, Status>) => void>();

function useLessonProgress(): { uid: string | null; progress: Record<string, Status> | null } {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [p, setP] = useState<Record<string, Status> | null>(uid && uid === uidNow ? progress : null);
  useEffect(() => {
    if (!uid || !isFirebaseConfigured) { setP(null); return; }
    subs.add(setP);
    if (uidNow !== uid) {
      stop?.();
      uidNow = uid;
      progress = {};
      stop = onValue(ref(rtdb, `studyProgress/${uid}/lessons`), (snap) => {
        progress = (snap.val() as Record<string, Status> | null) ?? {};
        subs.forEach((f) => f(progress));
      }, () => {});
    } else {
      setP(progress);
    }
    return () => {
      subs.delete(setP);
      if (!subs.size && stop) { stop(); stop = null; uidNow = null; }
    };
  }, [uid]);
  return { uid, progress: p };
}

/** «أتقنت 2/5» على بطاقة الوحدة. */
export function UnitProgress({ lessons }: { lessons: string[] }) {
  const { progress } = useLessonProgress();
  if (!progress || !lessons.length) return null;
  const done = lessons.filter((id) => progress[id] === "done").length;
  const complete = done === lessons.length;
  return (
    <span className={`mt-1 inline-flex items-center gap-1 text-[11px] font-bold ${complete ? "text-[#2A27D8]" : "text-[var(--bz-ink-2,#5b5f7a)]"}`}>
      {complete && <FontAwesomeIcon icon={faCircleCheck} className="h-3 w-3" />}
      أتقنت {done}/{lessons.length}
    </span>
  );
}

/** شريط تقدّم الشعبة كلّها فوق قائمة الموادّ. */
export function StreamProgress({ lessons, streamName }: { lessons: string[]; streamName: string }) {
  const { progress } = useLessonProgress();
  if (!progress || !lessons.length) return null;
  const done = lessons.filter((id) => progress[id] === "done").length;
  return (
    <div className="mb-6 rounded-2xl border border-[var(--bz-line,#E0E4EF)] bg-[var(--bz-surface,#fff)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[14px] font-extrabold text-[var(--bz-ink,#14143a)]">تقدّمك في ملخّصات {streamName}</p>
        <p className="text-[12.5px] font-bold text-[var(--bz-ink-2,#5b5f7a)]">أتقنت <b className="text-[#2A27D8]">{done}</b> من {lessons.length} درساً</p>
      </div>
      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[rgb(42_39_216/.1)]">
        <span className="block h-full rounded-full bg-[#2A27D8]" style={{ width: `${Math.round((done / lessons.length) * 100)}%` }} />
      </span>
      <p className="mt-2 text-[11.5px] text-[var(--bz-ink-3,#8a90a8)]">علّم دروسك داخل كلّ وحدة، أو في <Link href="/tools/tracker" className="font-bold text-[#2A27D8] hover:underline">متتبّع الدروس</Link> — يظهر التقدّم نفسه في التطبيق.</p>
    </div>
  );
}

/** زرّ حالة الدرس داخل صفحة الوحدة: لم أبدأ ← جزئيّاً ← أتقنته. */
export function LessonToggle({ id, title }: { id: string; title: string }) {
  const { uid, progress } = useLessonProgress();
  if (!uid || !progress) return null;
  const st = progress[id] ?? "todo";
  const label = st === "done" ? "أتقنته" : st === "partial" ? "جزئيّاً" : "لم أُتقنه";
  return (
    <button
      type="button"
      onClick={() => { void set(ref(rtdb, `studyProgress/${uid}/lessons/${id}`), NEXT[st]).catch(() => {}); }}
      aria-label={`${title}: ${label} — اضغط للتغيير`}
      title="اضغط للتغيير: لم أُتقنه ← جزئيّاً ← أتقنته"
      className={`ms-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-bold transition ${
        st === "done" ? "border-[#2A27D8] bg-[#2A27D8] text-white"
          : st === "partial" ? "border-[#2A27D8]/40 bg-[rgb(42_39_216/.06)] text-[#2A27D8]"
          : "border-[var(--bz-line,#E0E4EF)] text-[var(--bz-ink-2,#5b5f7a)] hover:border-[#2A27D8]/40"
      }`}
    >
      <FontAwesomeIcon icon={st === "done" ? faCircleCheck : st === "partial" ? faCircleHalfStroke : faCircle} className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
