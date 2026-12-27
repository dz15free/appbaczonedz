"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { useSiteSubjects } from "@/features/study/subjects-store";
import { BranchPicker } from "@/features/feed/admin-feed";
import type { BranchMap } from "@/features/feed/targeting";
import { createRoom, scheduleSession } from "@/features/rooms/rooms";
import { toast } from "@/components/ui/toast";
import { announceRoom } from "@/features/rooms/announce-room";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";
import "@/features/rooms/qism/new-room.css";

/* ════════════════════════════════════════════════════════════
   غرفة جديدة — الآن أو في موعد

   كانتا نافذتين باستمارتين مختلفتين لشيء واحد. صارت: تختار ما ستفعله،
   ثمّ تُكمل جملة واحدة: «في الرياضيات، الآن، ويدخل الجميع».
   ════════════════════════════════════════════════════════════ */


type Doing = "explain" | "peers" | "watch" | "exam";
const DOING: { id: Doing; t: string; d: string; g: GlyphName; tool: string; name: string; teacher?: boolean }[] = [
  { id: "explain", t: "شرح درس", d: "أنت تكتب وتشرح", g: "pen", tool: "whiteboard", name: "درس" },
  { id: "peers", t: "مراجعة مع الزملاء", d: "تعطي الكلمة والقلم لمن تريد", g: "group", tool: "whiteboard", name: "مراجعة" },
  { id: "watch", t: "فيديو معاً", d: "يوتيوب عند الجميع", g: "play", tool: "video", name: "فيديو" },
  { id: "exam", t: "امتحان تجريبي", d: "موضوع بكالوريا بوقته", g: "clock", tool: "exam", name: "امتحان", teacher: true },
];

/** ما اختاره في نافذة التطبيق قبل أن يصل هنا (موعد أو حصّة مدفوعة):
    `/rooms?new=1&do=explain&subject=math&when=later&who=paid&name=…` */
function fromUrl() {
  const q = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const one = <T extends string>(k: string, ok: readonly T[], or: T) => (ok.includes(q.get(k) as T) ? (q.get(k) as T) : or);
  return {
    doing: one<Doing>("do", ["explain", "peers", "watch", "exam"], "explain"),
    when: one<"now" | "later">("when", ["now", "later"], "now"),
    who: one<"all" | "link" | "paid">("who", ["all", "link", "paid"], "all"),
    subject: q.get("subject") || "", name: (q.get("name") || "").slice(0, 80),
  };
}

function nextHour(): string {
  const d = new Date(Date.now() + 3600_000);
  /* لا نقترح ساعة من الليل: السادسة مساءً، اليوم أو غداً */
  if (d.getHours() < 8) d.setHours(18);
  else if (d.getHours() > 21) { d.setDate(d.getDate() + 1); d.setHours(18); }
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`;
}

export function NewRoomDialog({ later = false, onClose }: { later?: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const profile = useProfile(user?.uid);
  const subjects = useSiteSubjects();
  const router = useRouter();
  const isTeacher = profile?.role === "teacher" || profile?.role === "admin";
  const [first] = useState(fromUrl);
  const [want, setDoing] = useState<Doing>(first.doing);
  const doing: Doing = want === "exam" && !isTeacher ? "explain" : want;
  const [subject, setSubject] = useState(first.subject);
  const [when, setWhen] = useState<"now" | "later">(later ? "later" : first.when);
  const [at, setAt] = useState(nextHour);
  const [who, setWho] = useState<"all" | "link" | "paid">(first.who);
  const [price, setPrice] = useState("");
  const [name, setName] = useState(first.name);
  const [branches, setBranches] = useState<BranchMap>({ all: true });
  const [taped, setTaped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ id: string; ts: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("keydown", esc); before?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = DOING.find((d) => d.id === doing)!;
  const me = user?.displayName || profile?.name || "تلميذ";
  const subjectName = subjects.find((s) => s.id === subject)?.name;
  const autoName = useMemo(
    () => `${pick.name}${subjectName ? ` ${subjectName}` : ""} مع ${me.trim().split(/\s+/)[0]}`,
    [pick.name, subjectName, me],
  );
  /* الموعد يظهر في «الجلسات القادمة» للجميع، فلا معنى لموعد «بالرابط فقط» */
  const whoNow = (when === "later" && who === "link") || (who === "paid" && (doing === "peers" || !isTeacher)) ? "all" : who;

  async function go() {
    if (!user || busy) return;
    const ts = new Date(at).getTime();
    const cost = parseInt(price, 10);
    if (when === "later" && (!ts || ts < Date.now())) { setErr("هذا الموعد فات. اختر وقتاً قادماً."); return; }
    if (whoNow === "paid" && !(cost > 0)) { setErr("اكتب سعر الدخول بالدينار."); return; }
    setErr("");
    setBusy(true);
    try {
      const base = {
        name: (name.trim() || autoName).slice(0, 80),
        subject: subject || undefined,
        ownerId: user.uid,
        ownerName: me,
        ownerRole: isTeacher ? ("teacher" as const) : undefined,
        isPaid: whoNow === "paid",
        price: whoNow === "paid" ? cost : undefined,
        branches,
      };
      const id = when === "later"
        ? await scheduleSession({ ...base, scheduledAt: ts })
        : await createRoom({ ...base, type: whoNow === "link" ? "private" : "public" });
      if (doing === "peers") {
        await update(ref(rtdb, `roomLive/${id}/qism`), { on: true, mates: true })
          .catch(() => toast.error("أُنشئت الغرفة، لكنّ وضع المراجعة لم يُفعَّل"));
      }
      if (when === "later" && profile?.role === "teacher") void announceRoom(id, ts);
      if (when === "later") { setDone({ id, ts }); setBusy(false); return; }
      router.push(`/rooms/${id}?start=${pick.tool}${taped && isTeacher && doing !== "peers" ? "&record=1" : ""}`);
    } catch {
      setBusy(false);
      setErr("لم تُنشأ الغرفة. تحقّق من الاتصال ثمّ أعد المحاولة.");
    }
  }

  const link = done ? `${window.location.origin}/rooms/${done.id}` : "";
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: name.trim() || autoName, url: link }); } catch { /* أُغلقت نافذة المشاركة */ } return; }
    navigator.clipboard?.writeText(link).then(() => toast.success("نُسخ الرابط")).catch(() => toast.error("لم يُنسخ الرابط"));
  };

  return (
    <div className="q-nr" dir="rtl" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="q-nr-box" role="dialog" aria-modal="true" aria-labelledby="q-nr-title" tabIndex={-1} ref={box} style={{ outline: "none" }}>
        <header>
          <h2 id="q-nr-title">{done ? "الموعد محفوظ" : when === "later" ? "موعد جديد" : "غرفة جديدة"}</h2>
          <button type="button" className="q-nr-x" onClick={onClose} aria-label="إغلاق"><Glyph name="x" size={22} /></button>
        </header>

        {done ? (
          <>
            <div className="q-nr-done">
              <strong>{new Date(done.ts).toLocaleString("ar-DZ", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</strong>
              <p>أرسل الرابط لمن تريد حضورهم، ويظهر الموعد في «الجلسات القادمة».</p>
              <code>{link}</code>
            </div>
            <footer>
              <button type="button" className="q-nr-go" onClick={share}>مشاركة الرابط</button>
              <button type="button" className="q-nr-go q-nr-alt" onClick={() => router.push(`/rooms/${done.id}?start=${pick.tool}`)}>فتح الغرفة</button>
            </footer>
          </>
        ) : (
          <>
            <div className="q-nr-body">
              <div className="q-nr-do" role="group" aria-label="ماذا ستفعلون؟">
                {DOING.filter((d) => !d.teacher || isTeacher).map((d) => (
                  <button key={d.id} type="button" aria-pressed={doing === d.id} onClick={() => setDoing(d.id)}>
                    <Glyph name={d.g} size={26} /><b>{d.t}</b><span>{d.d}</span>
                  </button>
                ))}
              </div>

              <p className="q-nr-say">
                <span>في{" "}
                <select aria-label="المادّة" value={subject} onChange={(e) => setSubject(e.target.value)}>
                  <option value="">كلّ الموادّ</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                ،</span>{" "}
                <span><select aria-label="متى؟" value={when} onChange={(e) => { setWhen(e.target.value as "now" | "later"); setErr(""); }}>
                  <option value="now">الآن</option>
                  <option value="later">في موعد</option>
                </select>
                ،</span>{" "}
                <span>ويدخل{" "}
                <select aria-label="من يدخل؟" value={whoNow} onChange={(e) => { setWho(e.target.value as "all" | "link" | "paid"); setErr(""); }}>
                  <option value="all">الجميع</option>
                  {when === "now" && <option value="link">من عنده الرابط</option>}
                  {isTeacher && doing !== "peers" && <option value="paid">من دفع ثمن الحصّة</option>}
                </select></span>
              </p>

              <div className="q-nr-row">
                {when === "later" && (
                  <label className="q-nr-f">اليوم والساعة
                    <input type="datetime-local" value={at} onChange={(e) => { setAt(e.target.value); setErr(""); }} />
                  </label>
                )}
                {whoNow === "paid" && (
                  <label className="q-nr-f">سعر الدخول (دج)
                    <input type="number" inputMode="numeric" min="1" value={price} placeholder="500" onChange={(e) => { setPrice(e.target.value); setErr(""); }} />
                  </label>
                )}
                <label className="q-nr-f">اسم الغرفة
                  <input value={name} maxLength={80} placeholder={autoName} onChange={(e) => setName(e.target.value)} />
                </label>
              </div>

              {isTeacher && doing !== "peers" && when === "now" && (
                <label className="q-nr-rec"><input type="checkbox" checked={taped} onChange={(e) => setTaped(e.target.checked)} /><span><b>سجّل الحصّة</b>صوتك والسبورة والملفّات. تنشر التسجيل بعد الحصّة إن أردت.</span></label>
              )}

              {profile?.role === "teacher" && whoNow !== "link" && <p className="q-nr-tell"><Glyph name="bell" size={18} />{when === "later" ? "يصل كلّ التلاميذ إشعار بالموعد، ثمّ إشعار آخر حين تدخل." : "يصل كلّ التلاميذ إشعار بأنّك مباشر، وفيه زرّ الدخول."}</p>}

              <details className="q-nr-more">
                <summary>خيارات أخرى<Glyph name="down" /></summary>
                <div>
                  <BranchPicker value={branches} onChange={setBranches} label="الشعبة" />
                </div>
              </details>
              {err && <p className="q-nr-err" role="alert">{err}</p>}
            </div>
            <footer>
              <button type="button" className="q-nr-go" onClick={() => void go()} disabled={busy}>
                {busy ? "لحظة…" : when === "later" ? "حفظ الموعد" : "إنشاء الغرفة والدخول"}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
