"use client";

import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faShuffle } from "@fortawesome/free-solid-svg-icons";
import {
  SPECIALTY_KEYS, SOURCE_LABEL, examPool, specialty, subjectsOf, toPreviewUrl, type SimExam, type SimSubject,
} from "@/features/rooms/exam-sim/exam-data";
import { archiveExams } from "@/features/rooms/exam-sim/bac-archive";
import { durationText, subjectIcon } from "@/features/exam-ui/parts";

/* ════════════════════════════════════════════════════════════
   اختيار ما يُمتحن فيه

   الشعبة والمادّة في شاشة واحدة، ثمّ الموضوع. 11 مساراً في القائمة
   كانت تكرّر «تقني رياضي» أربع مرّات: هي شعبة واحدة بأربعة فروع.
   ════════════════════════════════════════════════════════════ */

const SPEC = "bz-ex-spec";
export const lastSpec = () => { try { const k = localStorage.getItem(SPEC) ?? ""; return specialty(k) ? k : ""; } catch { return ""; } };

interface Group { id: string; name: string; keys: { key: string; name: string }[] }
const GROUPS: Group[] = SPECIALTY_KEYS.reduce<Group[]>((all, key) => {
  const label = specialty(key)?.label ?? key, id = key.split("_")[0], m = label.match(/^(.*?)\s*\((.*)\)$/);
  const g = all.find((x) => x.id === id);
  if (g) g.keys.push({ key, name: m?.[2] ?? label });
  else all.push({ id, name: m?.[1] ?? label, keys: [{ key, name: m?.[2] ?? label }] });
  return all;
}, []);

export function PickSubject({ spec, onSpec, onSubject }: { spec: string; onSpec: (k: string) => void; onSubject: (s: SimSubject) => void }) {
  const group = GROUPS.find((g) => g.keys.some((k) => k.key === spec));
  const choose = (k: string) => { onSpec(k); try { localStorage.setItem(SPEC, k); } catch { /* وضع خاصّ */ } };
  return (
    <div className="ex-pick">
      <h3>الشعبة</h3>
      <div className="ex-chips" role="group" aria-label="الشعبة">
        {GROUPS.map((g) => <button key={g.id} type="button" aria-pressed={g === group} onClick={() => choose(g === group ? spec : g.keys[0].key)}>{g.name}</button>)}
      </div>
      {group && group.keys.length > 1 && (
        <div className="ex-chips ex-chips-sub" role="group" aria-label="الفرع">
          {group.keys.map((k) => <button key={k.key} type="button" aria-pressed={k.key === spec} onClick={() => choose(k.key)}>{k.name}</button>)}
        </div>
      )}
      <h3>المادّة</h3>
      {!group ? <p className="ex-none">اختر الشعبة أوّلاً، فتظهر موادّها ومدّة كلّ مادّة.</p> : (
        <div className="ex-subjects">
          {subjectsOf(spec).map((s) => (
            <button key={s.name} type="button" onClick={() => onSubject(s)}>
              <span className="ex-ico"><FontAwesomeIcon icon={subjectIcon(s.name)} /></span>
              <span><b>{s.name}</b><small>{durationText(s.duration)}</small></span>
              <FontAwesomeIcon icon={faChevronLeft} className="ex-go" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface Pool { bac: SimExam[]; train: SimExam[]; ready: boolean }
export function usePool(spec: string, subject: SimSubject | null): Pool {
  const [got, setGot] = useState<{ k: string; list: SimExam[] } | null>(null);
  const k = subject ? `${spec}|${subject.name}` : "";
  useEffect(() => {
    if (!subject) return;
    let live = true;
    archiveExams(spec, subject.name).then((list) => { if (live) setGot({ k, list }); }, () => { if (live) setGot({ k, list: [] }); });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return useMemo(() => ({ bac: got?.k === k ? got.list : [], train: examPool(subject), ready: got?.k === k }), [got, k, subject]);
}
/** موضوع عشوائي، غير الذي أمامه إن وُجد غيره */
export function randomFrom(p: Pool, not?: SimExam | null): SimExam | null {
  const all = [...p.bac, ...p.train], other = all.filter((e) => e.examUrl !== not?.examUrl);
  const l = other.length ? other : all;
  return l.length ? l[Math.floor(Math.random() * l.length)] : null;
}
/** ملفّات التدريب التي رابط حلّها هو رابطها نفسه: لا نعرف إن كان الحلّ فيها، فلا نَعِد به */
export const solutionNote = (e: SimExam) => (e.solutionInPaper ? "الحلّ في آخر الملفّ" : e.solutionUrl === e.examUrl ? "" : e.solutionUrl ? "مع الحلّ النموذجي" : "بلا حلّ");

type Tab = "bac" | "train" | "link";
export function PickTopic({ subject, pool, now, onExam }: { subject: SimSubject; pool: Pool; now: SimExam | null; onExam: (e: SimExam, random?: boolean) => void }) {
  const [want, setTab] = useState<Tab>("bac");
  const tab: Tab = want === "bac" && pool.ready && !pool.bac.length ? (pool.train.length ? "train" : "link") : want === "train" && !pool.train.length ? "link" : want;
  const [f, setF] = useState({ name: "", url: "", sol: "" });
  const [err, setErr] = useState("");
  const useLink = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = (u: string) => { try { return /^https?:$/.test(new URL(u.trim()).protocol); } catch { return false; } };
    if (!ok(f.url)) { setErr("رابط الموضوع غير صحيح. انسخه كاملاً، ويبدأ بـ https://"); return; }
    if (f.sol.trim() && !ok(f.sol)) { setErr("رابط الحلّ غير صحيح. اتركه فارغاً أو انسخه كاملاً."); return; }
    setErr("");
    onExam({ label: f.name.trim() || "موضوع من عندي", source: "custom", examUrl: toPreviewUrl(f.url), solutionUrl: f.sol.trim() ? toPreviewUrl(f.sol) : null, duration: subject.duration });
  };
  return (
    <div className="ex-pick">
      {(pool.bac.length > 0 || pool.train.length > 0) && (
        <button type="button" className="ex-random" onClick={() => { const e = randomFrom(pool, now); if (e) onExam(e, true); }}>
          <span className="ex-ico"><FontAwesomeIcon icon={faShuffle} /></span>
          <span><b>اختر لي موضوعاً</b><small>سحب عشوائي من كلّ المواضيع المتاحة</small></span>
          <FontAwesomeIcon icon={faChevronLeft} className="ex-go" />
        </button>
      )}
      <div className="ex-seg" role="group" aria-label="مصدر الموضوع">
        {(pool.bac.length > 0 || !pool.ready) && <button type="button" aria-pressed={tab === "bac"} onClick={() => setTab("bac")}>البكالوريا</button>}
        {pool.train.length > 0 && <button type="button" aria-pressed={tab === "train"} onClick={() => setTab("train")}>للتدريب</button>}
        <button type="button" aria-pressed={tab === "link"} onClick={() => setTab("link")}>رابط من عندي</button>
      </div>
      {tab === "bac" && (pool.ready ? (
        <div className="ex-years">
          {pool.bac.map((e) => {
            const [, year, more] = e.label.match(/(\d{4})(?:\s*·\s*(.*))?$/) ?? [];
            return (
              <button key={`${e.label}${e.examUrl}`} type="button" aria-pressed={now?.examUrl === e.examUrl} aria-label={[e.label, solutionNote(e)].filter(Boolean).join("، ")} onClick={() => onExam(e)}>
                <b>{year ?? e.label}</b><small>{more ?? (e.solutionUrl ? "مع الحلّ" : "بلا حلّ")}</small>
              </button>
            );
          })}
        </div>
      ) : <div className="ex-years" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <i key={i} className="ex-skel" />)}</div>)}
      {tab === "train" && (
        <div className="ex-list">
          {pool.train.map((e, i) => (
            <button key={`${e.label}${i}`} type="button" aria-pressed={now?.examUrl === e.examUrl} onClick={() => onExam(e)}>
              <span><b>{e.label}</b><small>{[SOURCE_LABEL[e.source ?? ""], solutionNote(e)].filter(Boolean).join("، ")}</small></span>
              <FontAwesomeIcon icon={faChevronLeft} className="ex-go" />
            </button>
          ))}
        </div>
      )}
      {tab === "link" && (
        <form className="ex-form" onSubmit={useLink}>
          <label><span>رابط الموضوع</span><input dir="ltr" inputMode="url" value={f.url} placeholder="https://drive.google.com/…" onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
          <label><span>رابط الحلّ <em>اختياري</em></span><input dir="ltr" inputMode="url" value={f.sol} placeholder="https://drive.google.com/…" onChange={(e) => setF({ ...f, sol: e.target.value })} /></label>
          <label><span>اسم الموضوع <em>اختياري</em></span><input value={f.name} maxLength={120} placeholder="اختبار الفصل الأوّل" onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <p className="ex-hint">في Google Drive اجعل الملفّ «أي شخص لديه الرابط»، وإلّا ظهرت صفحة طلب الإذن بدل الموضوع.</p>
          {err && <p className="ex-err" role="alert">{err}</p>}
          <button type="submit" className="ex-btn ex-primary" disabled={!f.url.trim()}>متابعة</button>
        </form>
      )}
    </div>
  );
}
