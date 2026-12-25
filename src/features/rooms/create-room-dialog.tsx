"use client";

import { useState } from "react";
import { ALL_SUBJECTS } from "@/lib/constants";
import { useSiteSubjects } from "@/features/study/subjects-store";
import { BranchPicker } from "@/features/feed/admin-feed";
import type { BranchMap } from "@/features/feed/targeting";
import { useRouter } from "next/navigation";
import { createRoom, type RoomType } from "@/features/rooms/rooms";
import { saveBrief } from "@/features/paid/paid-brief";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { Input, Button } from "@/components/ui/field";
import { Icon, type IconName } from "@/components/ui/icon";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faCheck,
  faGraduationCap,
  faGlobe,
  faLock,
  faToggleOff,
  faToggleOn,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

const TYPES: { id: RoomType; label: string; description: string; icon: typeof faGlobe }[] = [
  { id: "public", label: "عامة", description: "تظهر للتلاميذ المتصلين", icon: faGlobe },
  { id: "private", label: "خاصة", description: "بالاسم أو الرابط فقط", icon: faLock },
  { id: "teacher", label: "أستاذ", description: "مساحة يقودها أستاذ", icon: faGraduationCap },
];

/* ROOM_SUBJECTS بقيت كقيمة احتياطية فقط — القائمة الحيّة تأتي من سجلّ
   المواد فيتحكّم بها الأدمن. */
/* نُبقي `label` إلى جانب `name`: مستهلكون آخرون (صفحة الغرف · جدولة
   حصّة · الحصص القادمة) يقرؤون `label`، وتغييرها كان سيكسرهم بلا داعٍ. */
/* «ابدأ بـ» — مثل غرف المشاهدة الجماعية: تختار ما ستفعله أوّلاً فتُفتح
   الغرفة عليه مباشرة، بدل شاشة ترحيب ثمّ البحث عن الأداة. الاختيار لا
   يُحفظ في الغرفة: يُمرَّر في الرابط مرّة واحدة ويطبّقه صاحب الغرفة
   عند دخوله، بالصلاحيات نفسها التي يغيّر بها الأداة من داخلها. */
type StartTool = "whiteboard" | "video" | "screen" | "notes" | "files" | "exam";
const START_TOOLS: { id: StartTool; label: string; hint: string; icon: IconName; teacherOnly?: boolean }[] = [
  { id: "whiteboard", label: "السبورة", hint: "شرح وحلّ تمارين", icon: "pen" },
  { id: "screen", label: "مشاركة الشاشة", hint: "شرائح أو برنامج من حاسوبك", icon: "screen" },
  { id: "video", label: "فيديو", hint: "مشاهدة جماعية متزامنة", icon: "video" },
  { id: "files", label: "ملفّات", hint: "موضوع أو درس PDF", icon: "file" },
  { id: "notes", label: "ملاحظات", hint: "ملخّص يُكتب أمام الجميع", icon: "note" },
  { id: "exam", label: "محاكاة البكالوريا", hint: "امتحان بوقت حقيقي", icon: "graduation", teacherOnly: true },
];

/* ما في كلّ غرفة — يظهر في المعاينة على الحاسوب */
const ROOM_FEATURES: { icon: IconName; label: string }[] = [
  { icon: "mic", label: "صوت مباشر بإذن صاحب الغرفة" },
  { icon: "screen", label: "مشاركة الشاشة من الحاسوب" },
  { icon: "pen", label: "سبورة مشتركة بالمعادلات" },
  { icon: "video", label: "فيديو وPDF متزامنان للجميع" },
  { icon: "chat", label: "دردشة وأسئلة مجهولة" },
  { icon: "poll", label: "استفتاءات وتحدّيات" },
  { icon: "timer", label: "مؤقّت وملخّص الحصّة" },
];

export const ROOM_SUBJECTS = ALL_SUBJECTS.map((s) => ({ id: s.id, name: s.name, label: s.name }));

export function CreateRoomDialog({ onClose }: { onClose: () => void }) {
  const siteSubjects = useSiteSubjects();
  const router = useRouter();
  const { user } = useAuth();
  const profile = useProfile(user?.uid);
  const [name, setName] = useState("");
  const [type, setType] = useState<RoomType>("public");
  const [subject, setSubject] = useState("");
  const [loading, setLoading] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [price, setPrice] = useState("");
  const [about, setAbout] = useState("");
  const [branches, setBranches] = useState<BranchMap>({ all: true });
  const [start, setStart] = useState<StartTool>("whiteboard");
  const [error, setError] = useState("");
  /* أخطاء الحقول تحت حقولها؛ `error` أسفل النافذة لأخطاء الخادم وحدها */
  const [nameErr, setNameErr] = useState("");
  const [priceErr, setPriceErr] = useState("");

  const isTeacher = profile?.role === "teacher" || profile?.role === "admin";
  const availableTypes = TYPES.filter((t) => t.id !== "teacher" || isTeacher);
  /* الاسم اختياري: بلا اسم تُسمّى الغرفة بما ستفعلونه واسم صاحبها،
     مثل «فيديو مع سارة» — فتُنشأ في ضغطتين. */
  const firstName = (user?.displayName || profile?.name || "").trim().split(/\s+/)[0];
  const startTool = START_TOOLS.find((t) => t.id === start);
  const startLabel = start === "screen" ? "عرض" : startTool?.label ?? "مراجعة";
  const defaultName = firstName ? `${startLabel} مع ${firstName}` : `${startLabel} — غرفة دراسة`;

  async function handleCreate() {
    if (!user) return;
    const cleanName = name.trim();
    const priceNum = parseInt(price, 10);

    if (loading) return;
    if (isPaid && isTeacher && (!priceNum || priceNum <= 0)) {
      setPriceErr("أدخل سعراً صحيحاً بالدينار الجزائري.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const id = await createRoom({
        name: cleanName || defaultName,
        type,
        subject: subject || undefined,
        ownerId: user.uid,
        ownerName: user.displayName || profile?.name || "تلميذ",
        ownerRole: profile?.role === "teacher" || profile?.role === "admin" ? "teacher" : undefined,
        isPaid: isPaid && isTeacher,
        price: isPaid && isTeacher ? priceNum : undefined,
        branches,
      });
      /* النبذة لا تُعطّل الغرفة: إن لم تُحفظ الآن تُكتب من داخلها */
      if (isPaid && isTeacher && about.trim()) await saveBrief("room", id, { about }).catch(() => {});
      router.push(`/rooms/${id}?start=${start}`);
    } catch {
      setLoading(false);
      setError("تعذّر إنشاء الغرفة الآن. حاول مرة أخرى.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-room-title"
        className="bz-newroom flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-border bg-surface shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-[28px] lg:max-w-5xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-border px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-7 sm:pt-5">
          <span className="bz-newroom-mark grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white">
            <Icon name="plus" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="create-room-title" className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              غرفة جديدة
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-text-muted sm:text-sm">
              اختر ما تبدؤون به، والغرفة جاهزة في ضغطة. كلّ الأدوات متاحة داخلها.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-text-muted transition hover:bg-border hover:text-text-primary active:scale-95"
          >
            <FontAwesomeIcon icon={faXmark} className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden">
          <div className="space-y-6 px-5 py-5 sm:px-7 sm:py-6 lg:overflow-y-auto">
            <section>
              <div className="mb-3">
                <h3 className="text-sm font-extrabold text-text-primary">بماذا تبدؤون؟</h3>
                <p className="mt-0.5 text-[11px] text-text-muted">أوّل ما يظهر عند الدخول فقط — تنتقلون بين الأدوات متى شئتم.</p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {START_TOOLS.filter((t) => !t.teacherOnly || isTeacher).map((t) => {
                  const selected = start === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStart(t.id)}
                      aria-pressed={selected}
                      className="bz-newroom-tool"
                    >
                      <span className="bz-newroom-tool-ic" aria-hidden="true"><Icon name={t.icon} size={19} /></span>
                      <span className="min-w-0 text-start">
                        <span className="block text-[13px] font-extrabold leading-tight">{t.label}</span>
                        <span className="bz-newroom-tool-hint mt-0.5 block text-[10.5px] leading-snug">{t.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
            <section>
              <Input
                label="اسم الغرفة (اختياري)"
                value={name}
                onChange={(e) => { setName(e.target.value); setError(""); setNameErr(""); }}
                placeholder={defaultName}
                className="h-12"
                error={nameErr || undefined}
              />
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-text-primary">نوع الغرفة</h3>
                  <p className="mt-0.5 text-[11px] text-text-muted">يمكنك تغيير طريقة وصول التلاميذ إلى المساحة.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
                {availableTypes.map((t) => {
                  const selected = type === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setType(t.id)}
                      aria-pressed={selected}
                      className={`relative flex min-h-[78px] items-center gap-3 rounded-2xl border p-3 text-right transition active:scale-[.98] min-[420px]:block min-[420px]:text-center ${
                        selected
                          ? "border-primary bg-primary/10 text-primary shadow-sm dark:bg-primary/25 dark:text-white"
                          : "border-border bg-background text-text-primary hover:border-primary/40 hover:bg-primary/5"
                      }`}
                    >
                      <span className={`mx-0 grid h-9 w-9 shrink-0 place-items-center rounded-xl min-[420px]:mx-auto ${selected ? "bg-primary text-white" : "bg-border text-text-muted"}`}>
                        <FontAwesomeIcon icon={t.icon} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 min-[420px]:mt-2">
                        <span className="block text-sm font-extrabold">{t.label}</span>
                        <span className={`mt-0.5 block text-[10px] leading-tight ${selected ? "text-primary/80 dark:text-white/75" : "text-text-muted"}`}>{t.description}</span>
                      </span>
                      {selected && (
                        <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-primary text-white min-[420px]:right-2">
                          <FontAwesomeIcon icon={faCheck} className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>


            {/* الإعدادات الأقلّ استعمالاً مطويّة: الغرفة جاهزة في ضغطتين،
                ومن يريد مادّة أو شعبة أو دخولاً مدفوعاً يفتحها. */}
            <details className="group rounded-2xl border border-border bg-background/60 px-4 py-3">
              <summary className="cursor-pointer list-none text-sm font-extrabold text-text-primary marker:hidden">
                <span className="flex items-center justify-between gap-2">
                  <span>خيارات إضافية<span className="ms-2 text-[11px] font-semibold text-text-muted">المادّة · الشعبة{isTeacher ? " · الدفع" : ""}</span></span>
                  <span className="text-text-muted transition-transform group-open:rotate-180">⌄</span>
                </span>
              </summary>
              <div className="mt-4 space-y-6">
            <section className="grid gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-text-primary">المادة</h3>
                    <p className="mt-0.5 text-[11px] text-text-muted">اختيار اختياري لتنظيم الغرفة.</p>
                  </div>
                </div>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-12 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                >
                  <option value="">مراجعة عامّة (بلا مادّة)</option>
                  {siteSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <div className="mb-2">
                  <h3 className="text-sm font-extrabold text-text-primary">الفئة المستهدفة</h3>
                  <p className="mt-0.5 text-[11px] text-text-muted">حدد الشعبة التي تناسب هذه المراجعة.</p>
                </div>
                <BranchPicker value={branches} onChange={setBranches} label="لأي شعبة هذه الغرفة؟" />
              </div>
            </section>

            {isTeacher && (
              <section className="rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400/15 text-amber-600">
                    <FontAwesomeIcon icon={faLock} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-text-primary">غرفة مدفوعة</h3>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-text-muted">أنشئ غرفة بدخول خاص عبر كود بعد إتمام الدفع.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setIsPaid((v) => !v); setError(""); }}
                        aria-pressed={isPaid}
                        aria-label={isPaid ? "إيقاف الغرفة المدفوعة" : "تفعيل الغرفة المدفوعة"}
                        className="shrink-0 rounded-lg active:scale-95"
                      >
                        <FontAwesomeIcon icon={isPaid ? faToggleOn : faToggleOff} className={`h-8 w-8 ${isPaid ? "text-amber-500" : "text-text-muted"}`} />
                      </button>
                    </div>
                    {isPaid && (
                      <div className="mt-4 rounded-xl border border-amber-400/20 bg-surface/70 p-3">
                        <label className="mb-1.5 block text-xs font-bold text-text-muted" htmlFor="room-price">السعر بالدينار الجزائري</label>
                        <input
                          id="room-price"
                          type="number"
                          inputMode="numeric"
                          value={price}
                          onChange={(e) => { setPrice(e.target.value); setError(""); setPriceErr(""); }}
                          placeholder="2000"
                          min="1"
                          aria-invalid={priceErr ? true : undefined}
                          className={`h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 ${priceErr ? "border-danger" : "border-border"}`}
                        />
                        {priceErr && <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">{priceErr}</p>}
                        <p data-app-hide className="mt-2 text-[11px] leading-relaxed text-text-muted">يدفع التلميذ بالبطاقة (من 75 دج فما فوق) أو بالتحويل عبر بريد الجزائر، أو يدخل بكود تعطيه له.</p>
                        <label className="mb-1.5 mt-3 block text-xs font-bold text-text-muted" htmlFor="room-about">نبذة يراها التلميذ قبل الدفع</label>
                        <textarea id="room-about" rows={3} dir="auto" maxLength={1200} value={about} onChange={(e) => setAbout(e.target.value)}
                          placeholder="ماذا تراجعون؟ كم حصّة؟ لأيّ مستوى؟"
                          className="w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-relaxed outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10" />
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

              </div>
            </details>

            {error && (
              <p role="alert" className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2.5 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
          </div>

          {/* المعاينة — الحاسوب: كيف ستبدو الغرفة، وما فيها */}
          <aside className="bz-newroom-preview hidden lg:flex" aria-label="معاينة الغرفة">
            <div className="bz-newroom-card">
              <div className="bz-newroom-card-top">
                <span className="bz-newroom-live"><i aria-hidden="true" />مباشر</span>
                <span className="bz-newroom-type">
                  <FontAwesomeIcon icon={TYPES.find((t) => t.id === type)?.icon ?? faGlobe} className="h-3 w-3" />
                  {TYPES.find((t) => t.id === type)?.label}
                </span>
              </div>
              <span className="bz-newroom-card-ic"><Icon name={startTool?.icon ?? "pen"} size={26} /></span>
              <b className="bz-newroom-card-name">{name.trim() || defaultName}</b>
              <span className="bz-newroom-card-sub">
                {siteSubjects.find((x) => x.id === subject)?.name ?? "مراجعة عامّة"} · تبدأ بـ{startTool?.label ?? "السبورة"}
              </span>
            </div>
            <p className="bz-newroom-feat-title">في كلّ غرفة</p>
            <ul className="bz-newroom-feats">
              {ROOM_FEATURES.map((f) => (
                <li key={f.label}><span><Icon name={f.icon} size={14} /></span>{f.label}</li>
              ))}
            </ul>
          </aside>
        </div>

        <footer
          className="flex shrink-0 flex-col gap-2.5 border-t border-border bg-surface px-5 py-4 sm:flex-row sm:items-center sm:px-7"
          style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        >
          <Button
            onClick={handleCreate}
            loading={loading}
            disabled={loading}
            className="order-1 min-h-12 w-full min-w-0 px-4 text-[15px] shadow-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:order-2 sm:h-12 sm:flex-1 sm:w-auto"
          >
            <span>إنشاء ودخول</span>
            <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4 -scale-x-100" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            onClick={onClose}
            className="order-2 min-h-11 w-full min-w-0 px-4 text-sm sm:order-1 sm:h-12 sm:w-28"
          >
            إلغاء
          </Button>
        </footer>
      </div>
    </div>
  );
}
