"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { useSiteSubjects } from "@/features/study/subjects-store";
import { BRANCHES, branchIds, branchLabel, isAllBranches, toggleBranchIn, type BranchMap } from "@/features/feed/targeting";
import { createRoom, scheduleSession } from "@/features/rooms/rooms";
import { LiveRoomCard } from "@/features/rooms/room-discovery";
import { toast } from "@/components/ui/toast";
import { announceRoom } from "@/features/rooms/announce-room";
import { whenText } from "@/features/rooms/lesson-notice";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";
import "@/features/rooms/qism/new-room.css";

/* ════════════════════════════════════════════════════════════
   غرفة جديدة

   ماذا ستفعلون، ثمّ: عامّة أم خاصّة؟ وعلى الحاسوب يرى صاحبها بجانب
   اختياره ما سيراه التلاميذ فعلاً: بطاقة في القائمة، أو رابط يُرسَل.
   والخاصّة تنتهي برابطها، لأنّ أحداً لن يجدها بدونه.
   ════════════════════════════════════════════════════════════ */

type Doing = "explain" | "peers" | "watch" | "exam";
const DOING: { id: Doing; t: string; d: string; g: GlyphName; tool: string; name: string; teacher?: boolean }[] = [
  { id: "explain", t: "شرح درس", d: "أنت تكتب وتشرح", g: "pen", tool: "whiteboard", name: "درس" },
  { id: "peers", t: "مراجعة مع الزملاء", d: "تعطي الكلمة والقلم لمن تريد", g: "group", tool: "whiteboard", name: "مراجعة" },
  { id: "watch", t: "فيديو معاً", d: "يوتيوب عند الجميع", g: "play", tool: "video", name: "فيديو" },
  { id: "exam", t: "امتحان تجريبي", d: "موضوع بكالوريا بوقته", g: "clock", tool: "exam", name: "امتحان", teacher: true },
];

const DAY = 86_400_000;
const two = (n: number) => String(n).padStart(2, "0");
const dayId = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** ما اختاره في نافذة التطبيق قبل أن يصل هنا (موعد أو حصّة مدفوعة):
    `/rooms?new=1&do=explain&subject=math&when=later&who=paid&name=…`
    `who=link` هي الخاصّة، و`private=1` خاصّة ومدفوعة معاً. */
function fromUrl() {
  const q = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const one = <T extends string>(k: string, ok: readonly T[], or: T) => (ok.includes(q.get(k) as T) ? (q.get(k) as T) : or);
  const who = one<"all" | "link" | "paid">("who", ["all", "link", "paid"], "all");
  return {
    doing: one<Doing>("do", ["explain", "peers", "watch", "exam"], "explain"),
    when: one<"now" | "later">("when", ["now", "later"], "now"),
    hidden: who === "link" || q.get("private") === "1", paid: who === "paid",
    subject: q.get("subject") || "", name: (q.get("name") || "").slice(0, 80),
  };
}

/** لا نقترح ساعة من الليل: السادسة مساءً، اليوم أو غداً */
function firstSlot(): { day: string; time: string } {
  const d = new Date(Date.now() + 3600_000);
  if (d.getHours() < 8) d.setHours(18);
  else if (d.getHours() > 21) { d.setDate(d.getDate() + 1); d.setHours(18); }
  return { day: dayId(d), time: `${two(d.getHours())}:00` };
}

const nextDays = () => Array.from({ length: 7 }, (_, i) => {
  const d = new Date(Date.now() + i * DAY);
  return { id: dayId(d), n: d.getDate(), t: i === 0 ? "اليوم" : i === 1 ? "غداً" : d.toLocaleDateString("ar-DZ", { weekday: "long" }) };
});

const Globe = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.500" /><path d="M3.500 12h17M12 3.500c2.600 2.500 3.700 5.300 3.700 8.500s-1.100 6-3.700 8.500c-2.600-2.500-3.700-5.300-3.700-8.500S9.400 6 12 3.500z" />
  </svg>
);

function Switch({ on, onChange, title, hint, children }: { on: boolean; onChange: (v: boolean) => void; title: string; hint: string; children?: React.ReactNode }) {
  return (
    <div className="q-nr-sw">
      <label>
        <span><b>{title}</b><small>{hint}</small></span>
        <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
        <i aria-hidden="true" />
      </label>
      {on && children}
    </div>
  );
}

export function NewRoomDialog({ later = false, onClose }: { later?: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const profile = useProfile(user?.uid);
  const subjects = useSiteSubjects();
  const router = useRouter();
  const isTeacher = profile?.role === "teacher" || profile?.role === "admin";
  const [first] = useState(fromUrl);
  const [slot] = useState(firstSlot);
  const [days] = useState(nextDays);
  const [hidden, setHidden] = useState(first.hidden);
  const [want, setDoing] = useState<Doing>(first.doing);
  const doing: Doing = want === "exam" && !isTeacher ? "explain" : want;
  const [subject, setSubject] = useState(first.subject);
  const [name, setName] = useState(first.name);
  const [asked, setWhen] = useState<"now" | "later">(later ? "later" : first.when);
  /* الموعد يُعلَن في «الجلسات القادمة»، فلا موعد لغرفة خاصّة */
  const when = hidden ? "now" : asked;
  /* ضغط «في موعد» والغرفة خاصّة: نشرح ونعرض الحلّ، ولا نجعلها عامّة من تلقاء أنفسنا */
  const [stuck, setStuck] = useState(false);
  const [day, setDay] = useState(slot.day);
  const [time, setTime] = useState(slot.time);
  const [sells, setSells] = useState(first.paid);
  const paid = sells && isTeacher && doing !== "peers";
  const [price, setPrice] = useState("");
  const [branches, setBranches] = useState<BranchMap>({ all: true });
  const [taped, setTaped] = useState(false);
  const canTape = isTeacher && doing !== "peers" && when === "now";
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ at: "time" | "price" | "save"; t: string } | null>(null);
  const [done, setDone] = useState<{ id: string; ts?: number; title: string; enter: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab" || !box.current) return;
      /* التنقّل بلوحة المفاتيح يبقى داخل النافذة */
      const all = [...box.current.querySelectorAll<HTMLElement>("button, input, select, a[href]")].filter((n) => !n.hasAttribute("disabled") && !n.closest("[inert]") && n.offsetParent);
      const [a, z] = [all[0], all[all.length - 1]];
      if (!a) return;
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.documentElement.style.overflow = scroll; before?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = DOING.find((d) => d.id === doing)!;
  const me = user?.displayName || profile?.name || "تلميذ";
  const subjectName = subjects.find((s) => s.id === subject)?.name;
  const autoName = useMemo(
    () => `${pick.name}${subjectName ? ` ${subjectName}` : ""} مع ${me.trim().split(/\s+/)[0]}`,
    [pick.name, subjectName, me],
  );
  const title = (name.trim() || autoName).slice(0, 80);
  const ts = when === "later" ? new Date(`${day}T${time || "00:00"}`).getTime() : 0;
  const cost = parseInt(price, 10);

  function fail(at: "time" | "price" | "save", t: string) {
    setErr({ at, t });
    setTimeout(() => box.current?.querySelector(".q-nr-err")?.scrollIntoView({ block: "center", behavior: "smooth" }), 30);
  }

  async function go() {
    if (!user || busy) return;
    if (when === "later" && (!time || !ts || ts < Date.now())) { fail("time", "هذا الوقت فات. اختر وقتاً قادماً."); return; }
    if (paid && !(cost > 0)) { fail("price", "اكتب ثمن الدخول بالدينار."); return; }
    setErr(null);
    setBusy(true);
    try {
      const base = {
        name: title,
        subject: subject || undefined,
        ownerId: user.uid,
        ownerName: me,
        ownerRole: isTeacher ? ("teacher" as const) : undefined,
        isPaid: paid,
        price: paid ? cost : undefined,
        branches: hidden ? { all: true } : branches,
      };
      const id = when === "later"
        ? await scheduleSession({ ...base, scheduledAt: ts })
        : await createRoom({ ...base, type: hidden ? "private" : "public" });
      if (doing === "peers") {
        await update(ref(rtdb, `roomLive/${id}/qism`), { on: true, mates: true })
          .catch(() => toast.error("أُنشئت الغرفة، لكنّ وضع المراجعة لم يُفعَّل"));
      }
      if (when === "later" && profile?.role === "teacher") void announceRoom(id, ts);
      const enter = `/rooms/${id}?start=${pick.tool}${taped && canTape ? "&record=1" : ""}`;
      if (when === "later" || hidden) { setDone({ id, ts: ts || undefined, title, enter }); setBusy(false); box.current?.focus(); return; }
      router.push(enter);
    } catch {
      setBusy(false);
      fail("save", "لم تُنشأ الغرفة. تحقّق من الاتصال ثمّ أعد المحاولة.");
    }
  }

  const link = done ? `${window.location.origin}/rooms/${done.id}` : "";
  const copy = () => navigator.clipboard?.writeText(link).then(() => toast.success("نُسخ الرابط")).catch(() => toast.error("لم يُنسخ الرابط"));
  const share = async () => {
    if (!done || !navigator.share) return copy();
    try { await navigator.share({ title: done.title, text: done.ts ? `${done.title}، ${whenText(done.ts, Date.now())}` : done.title, url: link }); } catch { /* أُغلقت نافذة المشاركة */ }
  };

  const sum = [hidden ? "غرفة خاصّة" : "غرفة عامّة", subjectName, when === "later" ? (ts ? whenText(ts, Date.now()) : "في موعد") : "الآن", paid && cost > 0 ? `${cost.toLocaleString("en-US")} دج` : ""].filter(Boolean).join("، ");

  if (done) {
    return (
      <div className="q-nr" dir="rtl" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="q-nr-box q-nr-small" role="dialog" aria-modal="true" aria-labelledby="q-nr-title" tabIndex={-1} ref={box}>
          <header>
            <h2 id="q-nr-title">{done.ts ? "حُفظ الموعد" : "غرفتك الخاصّة جاهزة"}</h2>
            <button type="button" className="q-nr-x" onClick={onClose} aria-label="إغلاق"><Glyph name="x" size={22} /></button>
          </header>
          <div className="q-nr-body">
            <div className="q-nr-ticket">
              <span><Glyph name={done.ts ? "clock" : "lock"} size={24} /></span>
              <b>{done.title}</b>
              <small>{done.ts ? whenText(done.ts, Date.now()) : "لا تظهر في قائمة الغرف"}</small>
            </div>
            <p className="q-nr-lead">{done.ts ? "الموعد ظاهر الآن في «الجلسات القادمة». أرسل الرابط أيضاً لمن تريد حضورهم." : "أرسل هذا الرابط لمن تريد، ومنه يدخلون."}</p>
            <div className="q-nr-link"><code>{link.replace(/^https?:\/\//, "")}</code><button type="button" onClick={copy}>نسخ</button></div>
          </div>
          <footer>
            <button type="button" className="q-nr-go" onClick={() => void share()}>إرسال الرابط</button>
            <button type="button" className="q-nr-go q-nr-alt" onClick={() => router.push(done.enter)}>دخول الغرفة</button>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="q-nr" dir="rtl" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="q-nr-box" role="dialog" aria-modal="true" aria-labelledby="q-nr-title" tabIndex={-1} ref={box}>
        <header>
          <h2 id="q-nr-title">{when === "later" ? "موعد جديد" : "غرفة جديدة"}</h2>
          <button type="button" className="q-nr-x" onClick={onClose} aria-label="إغلاق"><Glyph name="x" size={22} /></button>
        </header>

        <div className="q-nr-cols">
          <div className="q-nr-body">
            <fieldset className="q-nr-do">
              <legend className="q-nr-sr">ماذا ستفعلون؟</legend>
              {DOING.filter((d) => !d.teacher || isTeacher).map((d) => (
                <label key={d.id}>
                  <input type="radio" name="q-nr-do" checked={doing === d.id} onChange={() => setDoing(d.id)} />
                  <Glyph name={d.g} size={26} /><b>{d.t}</b><small>{d.d}</small>
                </label>
              ))}
            </fieldset>

            <fieldset>
              <legend>نوع الغرفة</legend>
              <div className="q-nr-kind">
              {([[false, "عامّة", paid ? "تظهر في قائمة الغرف، ويدخلها من دفع ثمنها." : "تظهر في قائمة الغرف، ويدخلها أيّ تلميذ."],
                [true, "خاصّة", paid ? "لا تظهر في القائمة. ترسل رابطها لمن سيدفع." : "لا تظهر في القائمة. يدخلها من ترسل له الرابط."]] as const).map(([v, t, d]) => (
                <label key={t}>
                  <input type="radio" name="q-nr-kind" checked={hidden === v} onChange={() => { setHidden(v); setStuck(false); setErr(null); }} />
                  <span className="q-nr-ic">{v ? <Glyph name="lock" size={22} width={1.9} /> : <Globe />}</span>
                  <b>{t}</b><small>{d}</small>
                  <i aria-hidden="true"><Glyph name="check" size={14} width={3.2} /></i>
                </label>
              ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>متى تبدأ؟</legend>
              <div className="q-nr-seg">
                <label><input type="radio" name="q-nr-when" checked={when === "now"} onChange={() => { setWhen("now"); setStuck(false); setErr(null); }} /><span>الآن</span></label>
                <label><input type="radio" name="q-nr-when" checked={when === "later"} onChange={() => { if (hidden) setStuck(true); else setWhen("later"); }} /><span>في موعد</span></label>
              </div>
              {hidden && !stuck && <p className="q-nr-note">الغرفة الخاصّة تبدأ الآن. الموعد للغرف العامّة.</p>}
              {hidden && stuck && (
                <div className="q-nr-stuck" role="alert">
                  <p>الموعد يظهر لكلّ التلاميذ، لذلك لا يكون لغرفة خاصّة.</p>
                  <button type="button" onClick={() => { setHidden(false); setWhen("later"); setStuck(false); }}>اجعلها عامّة وحدّد الموعد</button>
                </div>
              )}
              {when === "later" && (
                <div className="q-nr-at">
                  <div className="q-nr-days" role="group" aria-label="اليوم">
                    {days.map((d) => (
                      <button key={d.id} type="button" aria-pressed={day === d.id} onClick={() => { setDay(d.id); setErr(null); }}><small>{d.t}</small><b>{d.n}</b></button>
                    ))}
                  </div>
                  <div className="q-nr-row">
                    <label className="q-nr-f">الساعة
                      <input type="time" value={time} onChange={(e) => { setTime(e.target.value); setErr(null); }} />
                    </label>
                    <label className="q-nr-f">أو تاريخ أبعد
                      <input type="date" value={day} min={days[0].id} onChange={(e) => { if (e.target.value) setDay(e.target.value); setErr(null); }} />
                    </label>
                  </div>
                  {err?.at === "time" && <p className="q-nr-err" role="alert">{err.t}</p>}
                </div>
              )}
            </fieldset>

            <div className="q-nr-row">
              <label className="q-nr-f">المادّة
                <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                  <option value="">كلّ الموادّ</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="q-nr-f">اسم الغرفة
                <input value={name} maxLength={80} placeholder={autoName} onChange={(e) => setName(e.target.value)} />
              </label>
            </div>

            {!hidden && (
              <details className="q-nr-more">
                <summary><span>الشعبة<small>{branchLabel(branches)}</small></span><Glyph name="down" /></summary>
                <div className="q-nr-chips">
                  <button type="button" aria-pressed={isAllBranches(branches)} onClick={() => setBranches({ all: true })}>كلّ الشعب</button>
                  {BRANCHES.map((b) => (
                    <button key={b.id} type="button" aria-pressed={!isAllBranches(branches) && branchIds(branches).includes(b.id)} onClick={() => setBranches(toggleBranchIn(branches, b.id))}>{b.name}</button>
                  ))}
                </div>
              </details>
            )}

            {isTeacher && doing !== "peers" && (
              <div className="q-nr-sws">
                <Switch on={sells} onChange={(v) => { setSells(v); setErr(null); }} title="حصّة مدفوعة" hint="يدخلها من دفع ثمنها">
                  <div className="q-nr-price">
                    <label className="q-nr-f">ثمن الدخول
                      <span><input type="number" inputMode="numeric" min="1" value={price} placeholder="500" onChange={(e) => { setPrice(e.target.value); setErr(null); }} /><em>دج</em></span>
                    </label>
                    {err?.at === "price" && <p className="q-nr-err" role="alert">{err.t}</p>}
                  </div>
                </Switch>
                {canTape && <Switch on={taped} onChange={setTaped} title="تسجيل الحصّة" hint="صوتك والسبورة والملفّات. تنشره بعدها إن أردت." />}
              </div>
            )}
          </div>

          {/* الحاسوب وحده: ما سيراه التلاميذ، بالبطاقة الحقيقية لا برسم لها */}
          <aside className="q-nr-see" aria-hidden="true">
            <p>{hidden ? "هكذا يصل من تدعوه" : "هكذا يراها التلاميذ"}</p>
            {hidden ? (
              <div className="q-nr-msg">
                <span><Glyph name="lock" size={18} /></span>
                <b>{title}</b>
                <small>baczone.app/rooms/…</small>
              </div>
            ) : (
              <div className="q-nr-card" {...{ inert: true }}>
                <LiveRoomCard room={{
                  id: "new", name: title, type: "public", subject: subject || undefined, ownerId: "", ownerName: me, ownerRole: isTeacher ? "teacher" : undefined,
                  branches, isPaid: paid, price: paid && cost > 0 ? cost : undefined, activeCount: when === "now" ? 1 : 0, students: 0,
                  upcoming: when === "later" && ts ? { id: "new", name: title, roomId: "new", ownerId: "", ownerName: me, scheduledAt: ts, createdAt: 0 } : undefined,
                } as unknown as Parameters<typeof LiveRoomCard>[0]["room"]} />
              </div>
            )}
            <small className="q-nr-seen">{hidden
              ? "لا تظهر في قائمة الغرف، ولا يصل بها إشعار."
              : profile?.role === "teacher"
                ? when === "later" ? "ويصل كلّ التلاميذ إشعار بالموعد، ثمّ إشعار حين تدخل." : "ويصل كلّ التلاميذ إشعار بأنّك مباشر."
                : when === "later" ? "في «الجلسات القادمة»، ومن ضغط «ذكّرني» يصله تذكير." : "في قائمة الغرف، ما دمت داخلها."}</small>
          </aside>
        </div>

        <footer>
          {err?.at === "save" ? <p className="q-nr-err" role="alert">{err.t}</p> : <p className="q-nr-sum" aria-live="polite">{sum}</p>}
          <button type="button" className="q-nr-go" onClick={() => void go()} disabled={busy}>
            {busy ? "لحظة…" : when === "later" ? "حفظ الموعد" : hidden ? "إنشاء الغرفة الخاصّة" : "إنشاء الغرفة والدخول"}
          </button>
        </footer>
      </div>
    </div>
  );
}
