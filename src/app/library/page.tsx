"use client";
import { useEffect, useState } from "react";
import { sellPath } from "@/features/paid/item-link";
import { PriceHead, PurchaseOptions } from "@/features/paid/purchase-options";
import { BriefBody, BriefEditorSheet, useBrief } from "@/features/paid/item-brief";
import { removeBrief } from "@/features/paid/paid-brief";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ReportLinkButton } from "@/features/community/report-link";
import { useSiteSubjects } from "@/features/study/subjects-store";
import Link from "next/link";
import { ref, push, remove, update, onValue, query, orderByChild, limitToLast } from "firebase/database";
import { isFirebaseConfigured, rtdb } from "@/lib/firebase/config";
import { keepWarm } from "@/lib/firebase/shared-read";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faPlus, faTrash, faSearch, faFilePdf, faFileLines, faLink, faSpinner, faXmark, faBookOpen, faLock, faToggleOn, faToggleOff, faKey , faStar, faPen, faCheck, faComments, faGlobe } from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { AdSlot } from "@/components/ui/ad-slot";
import { useSiteSettings } from "@/features/settings/use-site-settings";
import { listenHasAccess, createAccessCode } from "@/features/paid/paid-access";
import { setPaidFileUrl, removePaidFileUrl, listenPaidFileUrl } from "@/features/paid/library-private";
import { ContentRatingBadge, ContentRatingSheet } from "@/features/community/content-rating";
import { useQueryParam } from "@/features/auth/use-require-auth";
import { VisitorIntro } from "@/features/landing/visitor-intro";
import { ShareButton } from "@/components/ui/share-sheet";
import { LibrarySeoEditor, notifyLibrarySeo } from "@/features/library/seo-editor";

/* كانت قائمة ثالثة مكتوبة في الشيفرة. صارت من سجلّ المواد، فإضافة
   مادّة في لوحة الإدارة تظهر هنا وفي الغرف معاً بلا تعديل شيفرة. */

interface LibEntry { id: string; subject: string; chapter: string; title: string; description?: string; fileUrl: string; fileType: string; uploaderId: string; uploaderName: string; createdAt: number; isPaid?: boolean; price?: number; }

function guessType(url: string) {
  if (/\.pdf(\?|$)/i.test(url) || /drive\.google/i.test(url)) return "pdf";
  if (/\.(doc|docx)(\?|$)/i.test(url)) return "doc";
  return "link";
}
function timeAgo(ts: number) { const d = Math.floor((Date.now() - ts) / 86400000); return d === 0 ? "اليوم" : d === 1 ? "أمس" : `منذ ${d} يوم`; }
/* تأخذ القائمة وسيطاً: القائمة صارت حيّة من خطّاف، والدالّة على مستوى
   الوحدة لا تستطيع قراءة خطّاف. */
function subjectLabel(list: { id: string; label: string }[], id: string) {
  return list.find((s) => s.id === id)?.label ?? id;
}

export default function LibraryPage() {
  const siteSubjects = useSiteSubjects();
  // «الكل» أوّلاً كما كانت القائمة الثابتة
  const SUBJECTS = [
    { id: "all", label: "الكل" },
    ...siteSubjects.map((s) => ({ id: s.id, label: s.name })),
  ];
  const router = useRouter();

  const { user, loading } = useAuth();
  const profile = useProfile(user?.uid);
  const [entries, setEntries] = useState<LibEntry[]>([]);
  const [subFilter, setSubFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", subject: "math", chapter: "", description: "", fileUrl: "", isPaid: false, price: "" });
  const [adding, setAdding] = useState(false);
  const [formErr, setFormErr] = useState("");
  /* بعد نشر ملخّص مدفوع نفتح نبذته مباشرة: ما يراه التلميذ قبل الدفع */
  const [briefFor, setBriefFor] = useState<{ id: string; title: string } | null>(null);

  /* 🐛 «0 مصدر» داخل تطبيق الهاتف: كان الاستماع يبدأ عند فتح الصفحة قبل
     أن تكتمل الجلسة (في التطبيق تصل عبر /app/enter بعد لحظة)، فترفض
     القاعدة القراءة، وFirebase يُلغي المستمع نهائياً بعد الرفض — فتبقى
     القائمة فارغة وكأنّ المكتبة بلا ملفّات. الآن: لا قراءة قبل معرفة
     المستخدم، وتُعاد مع تغيّره، والفشل يُعرض خطأً لا قائمةً فارغة. */
  const [loadError, setLoadError] = useState(false);
  const uid = user?.uid;
  useEffect(() => {
    if (!isFirebaseConfigured || !uid) return;
    setLoadError(false);
    /* كانت 200: المكتبة تجاوزت 160 مصدراً، وبعد 200 كانت أقدم المصادر
       تختفي من القائمة بصمت (تبقى في القاعدة ولا تُرى ولا تُحذف). */
    const q = query(ref(rtdb, "library"), orderByChild("createdAt"), limitToLast(2000));
    keepWarm("library:2000", q, 20);
    const unsub = onValue(q, (snap) => {
      const val = snap.val() ?? {};
      const list = Object.entries(val).map(([id, e]: [string, any]) => ({ id, ...e })) as LibEntry[];
      setEntries(list.sort((a, b) => b.createdAt - a.createdAt));
    }, () => setLoadError(true));
    return () => { if (typeof unsub === "function") unsub(); };
  }, [uid]);

  /* 🐛 React #310 — كان هذا الخطّاف **تحت** الخروج المبكّر.
     أثناء التحميل تُنفَّذ خطّافات أقلّ، وبعده تُنفَّذ خطّافة إضافية،
     فتشتكي React: «رُصدت خطّافات أكثر من التصيير السابق».
     كل الخطّافات يجب أن تسبق أيّ `return`. */
  // عنصر مشارَك عبر رابط: نتجاهل الفلاتر ونرفعه إلى الأعلى ونبرزه
  const sharedId = useQueryParam("item");

  if (!loading && !user) return <VisitorIntro area="library" />;
  if (loading || !user) return <div className="p-10 text-center text-text-muted">جارٍ التحميل...</div>;

  const filtered = entries
    .filter((e) => {
      if (sharedId && e.id === sharedId) return true;
      if (subFilter !== "all" && e.subject !== subFilter) return false;
      if (search && !e.title.includes(search) && !e.chapter?.includes(search)) return false;
      return true;
    })
    .sort((a, b) => (a.id === sharedId ? -1 : b.id === sharedId ? 1 : 0));

  /* ════════════════════════════════════════════════════════════
     من يضيف إلى المكتبة؟

     الأساتذة والمشرفون وحدهم. والتلميذ يتصفّح ويحمّل ولا ينشر.

     والسبب أنّ المكتبة مرجع يبني عليه التلاميذ مراجعتهم: ملخّص خاطئ
     أو ملفّ مكرّر أو رابط ميّت يُفسد مذاكرة من يثق به، ولا أحد
     يراجعه قبل النشر.

     ⚠️ والقيد مطبَّق في ثلاثة مواضع لا واحد: الزرّ (فلا يُعرض ما لا
     يُستعمل)، والنافذة (فلا تُفتح برابط أو بحالة قديمة)، ودالّة
     الحفظ (وهي الحارس الحقيقي — الواجهة تُخدَع والدالّة لا).
     ونظيرها في قواعد Firebase هو ما يحسم فعلاً، فالعميل كلّه
     قابل للتعديل من متصفّح المستخدم. */
  const canPublish = profile?.role === "teacher" || profile?.role === "admin";

  // فقط الأستاذ والأدمن يمكنهما نشر محتوى مدفوع
  const canSell = canPublish;

  async function addEntry() {
    /* الحارس الحقيقي: الزرّ قد يُخفى والنافذة قد تُفتح بحالة قديمة،
       أمّا هذا فلا يُتجاوَز من الواجهة. */
    if (!canPublish) { setFormErr("النشر في المكتبة متاح للأساتذة والمشرفين."); return; }
    if (!form.title.trim() || !form.fileUrl.trim()) { setFormErr("العنوان والرابط مطلوبان"); return; }
    const uid = user?.uid;
    const uname = profile?.name || user?.displayName || "تلميذ";
    if (!uid) return;
    const paid = form.isPaid && canSell;
    const priceNum = parseInt(form.price, 10);
    if (paid && (!priceNum || priceNum <= 0)) { setFormErr("أدخل سعراً صحيحاً للمحتوى المدفوع"); return; }
    setAdding(true); setFormErr("");
    try {
      const entry: Record<string, unknown> = {
        title: form.title, subject: form.subject, chapter: form.chapter,
        /* 🔒 رابط المدفوع لا يُكتب في السجلّ العامّ (يقرؤه الجميع) بل في
           العقدة المحميّة بعد إنشائه — والقاعدة ترفض العكس. */
        description: form.description, fileUrl: paid ? "" : form.fileUrl.trim(),
        fileType: guessType(form.fileUrl), uploaderId: uid, uploaderName: uname, createdAt: Date.now(),
      };
      if (paid) { entry.isPaid = true; entry.price = priceNum; }
      const created = await push(ref(rtdb, "library"), entry);
      if (paid && created.key) {
        await setPaidFileUrl(created.key, form.fileUrl.trim());
        setBriefFor({ id: created.key, title: form.title.trim() });
      }
      // المصدر المجّاني يصير صفحة عامّة فوراً: نُعلم الخادم ليُحدّث الصفحات ويُبلغ محرّكات البحث
      if (!paid && created.key) notifyLibrarySeo(created.key);
      setForm({ title: "", subject: "math", chapter: "", description: "", fileUrl: "", isPaid: false, price: "" }); setShowAdd(false);
    } catch { setFormErr("حدث خطأ."); } finally { setAdding(false); }
  }

  return (
    <AppShell>
      <section className="mx-auto max-w-3xl px-4 py-4">
        <AdSlot placement="library" className="mb-4" />
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="text-text-muted hover:text-primary"><FontAwesomeIcon icon={faArrowRight} className="h-5 w-5" /></button>
            <div><h1 className="font-display text-xl font-extrabold">مكتبة البكالوريا 📚</h1><p className="text-xs text-text-muted">{entries.length} مصدر</p></div>
          </div>
          {canPublish && (
            <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-bold text-white">
              <FontAwesomeIcon icon={faPlus} className="h-4 w-4" /> إضافة مصدر
            </button>
          )}
        </div>
        <div className="relative mb-4">
          <FontAwesomeIcon icon={faSearch} className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن ملخّص..." className="h-10 w-full rounded-xl border border-border bg-surface pr-10 pl-4 text-sm outline-none focus:border-primary" />
        </div>
        <div className="bz-chips-row mb-4 flex flex-wrap gap-2">
          {SUBJECTS.map((s) => (
            <button key={s.id} onClick={() => setSubFilter(s.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${subFilter === s.id ? "bg-gradient-primary text-white" : "border border-border text-text-muted hover:border-primary hover:text-primary"}`}>
              {s.label}
            </button>
          ))}
        </div>
        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <FontAwesomeIcon icon={faBookOpen} className="h-12 w-12 text-text-muted opacity-20" />
            {/* «كن أوّل من يضيف» دعوةٌ لا يستطيع التلميذ تلبيتها بعد
                تقييد النشر — فالزرّ مخفيّ عنه. النصّ يتبع الصلاحية. */}
            <p className="mt-3 text-sm text-text-muted">
              {loadError
                ? "تعذّر تحميل المكتبة — أعد فتح الصفحة."
                : search
                ? `لا نتائج لـ «${search}»`
                : canPublish
                  ? "لا مصادر بعد — كن أوّل من يضيف!"
                  : "لا مصادر بعد. يضيفها الأساتذة والمشرفون."}
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {filtered.map((e) => (
              <LibEntryCard key={e.id} e={e} highlighted={e.id === sharedId} uid={user.uid} isAdmin={profile?.role === "admin"}
                isTeacher={profile?.role === "teacher"} myUid={user.uid} myName={user.displayName || "تلميذ"}
                onDelete={() => { if (confirm("حذف؟")) { void remove(ref(rtdb, `library/${e.id}`)); if (e.isPaid) { void removePaidFileUrl(e.id); void removeBrief("library", e.id); } } }} />
            ))}
          </div>
        )}
        {briefFor && <BriefEditorSheet type="library" id={briefFor.id} title={briefFor.title} open onClose={() => setBriefFor(null)} />}
        {showAdd && canPublish && (
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={() => setShowAdd(false)}>
            <div className="w-full max-w-md rounded-2xl bg-surface p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-bold">📚 إضافة مصدر جديد</h3>
                <button onClick={() => setShowAdd(false)} className="text-text-muted hover:text-danger"><FontAwesomeIcon icon={faXmark} className="h-5 w-5" /></button>
              </div>
              <div className="space-y-3">
                {[
                  { label: "المادة *", field: "subject", type: "select" },
                  { label: "العنوان *", field: "title", placeholder: "ملخّص الحدود والاستمرارية" },
                  { label: "الفصل / الوحدة", field: "chapter", placeholder: "الفصل 1 — المشتقات" },
                  { label: "رابط الملف *", field: "fileUrl", placeholder: "Google Drive أو رابط PDF مباشر..." },
                  { label: "وصف مختصر", field: "description", placeholder: "محتوى المصدر..." },
                ].map(({ label, field, type, placeholder }) => (
                  <div key={field}>
                    <label className="mb-1 block text-sm font-semibold">{label}</label>
                    {type === "select" ? (
                      <select value={(form as any)[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                        className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary">
                        {SUBJECTS.filter((s) => s.id !== "all").map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    ) : (
                      <input value={(form as any)[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} placeholder={placeholder}
                        className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
                    )}
                  </div>
                ))}

                {/* خيار المحتوى المدفوع (للأستاذ والأدمن فقط) */}
                {canSell && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-bold">
                        <FontAwesomeIcon icon={faLock} className="h-3.5 w-3.5 text-amber-500" />
                        محتوى مدفوع
                      </span>
                      <button type="button" onClick={() => setForm({ ...form, isPaid: !form.isPaid })}>
                        <FontAwesomeIcon icon={form.isPaid ? faToggleOn : faToggleOff} className={`h-7 w-7 ${form.isPaid ? "text-amber-500" : "text-text-muted"}`} />
                      </button>
                    </label>
                    {form.isPaid && (
                      <div className="mt-3">
                        <label className="mb-1 block text-xs font-semibold text-text-muted">السعر بالدينار الجزائري</label>
                        <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}
                          placeholder="2000" min="1"
                          className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
                        <p data-app-hide className="mt-1.5 text-[11px] leading-relaxed text-text-muted">يدفع التلميذ بالبطاقة الذهبية أو CIB (من 75 دج فما فوق) أو بالتحويل عبر بريد الجزائر، ويُفتح له الملفّ بعد تأكّد الدفع.</p>
                        <p data-app-only className="mt-1.5 text-[11px] leading-relaxed text-text-muted">يُفتح هذا المصدر بكود دخول.</p>
                      </div>
                    )}
                  </div>
                )}
                {formErr && <p className="text-xs text-danger">{formErr}</p>}
                <button onClick={addEntry} disabled={adding || !form.title.trim() || !form.fileUrl.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-gradient-primary py-3 text-sm font-bold text-white disabled:opacity-50">
                  {adding && <FontAwesomeIcon icon={faSpinner} className="h-4 w-4 animate-spin" />}
                  {adding ? "جارٍ الإضافة..." : "إضافة المصدر"}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </AppShell>
  );
}

/* بطاقة مصدر — تدعم المحتوى المدفوع بالقفل والكود */
/* بطاقة العنصر مكوّن مستقلّ، فتقرأ سجلّ المواد بنفسها بدل تمريره
   عبر خاصيّة — القائمة حيّة والقارئ واحد. */
function LibEntryCard({ e, uid, isAdmin, isTeacher, myUid, myName, highlighted, onDelete }: {
  e: LibEntry; uid: string; isAdmin: boolean; isTeacher: boolean; myUid: string; myName: string; highlighted?: boolean; onDelete: () => void;
}) {
  const siteSubjects = useSiteSubjects();
  const SUBJECTS = [
    { id: "all", label: "الكل" },
    ...siteSubjects.map((x) => ({ id: x.id, label: x.name })),
  ];
  const { settings } = useSiteSettings();
  const [hasAccess, setHasAccess] = useState(false);
  const [showBuy, setShowBuy] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const [briefV, setBriefV] = useState(0);
  const [showGen, setShowGen] = useState(false);
  const [genCode, setGenCode] = useState("");
  const [genBusy, setGenBusy] = useState(false);
  const isOwnerOrAdmin = e.uploaderId === myUid || isAdmin;
  const locked = !!e.isPaid && !hasAccess && !isOwnerOrAdmin;
  const [showRate, setShowRate] = useState(false);
  /* التعديل داخل البطاقة لا في نافذة: المستخدم يرى ما يُعدّله في سياقه،
     والنافذة تقطعه عن بقيّة القائمة بلا فائدة هنا. */
  const [editing, setEditing] = useState(false);
  const [showSeo, setShowSeo] = useState(false);
  const [draft, setDraft] = useState({ title: e.title, chapter: e.chapter, description: e.description ?? "", fileUrl: e.fileUrl });
  const [saving, setSaving] = useState(false);
  const [editErr, setEditErr] = useState("");
  /* رابط المدفوع من العقدة المحميّة — لا يصل إلّا لمن يحقّ له. والسجلّات
     القديمة التي لم تُنقل بعد تبقى على رابطها حتى ينقلها الأدمن. */
  const [privUrl, setPrivUrl] = useState<string | null>(null);
  const fileUrl = e.isPaid ? (privUrl || e.fileUrl || "") : e.fileUrl;

  async function saveEdit() {
    const t = draft.title.trim(), u = draft.fileUrl.trim();
    if (!t || !u) { setEditErr("العنوان والرابط مطلوبان."); return; }
    setSaving(true);
    setEditErr("");
    try {
      // نُحدّث الحقول المسموح بها فقط — لا نمسّ المالك ولا تاريخ الإضافة
      await update(ref(rtdb, `library/${e.id}`), {
        title: t.slice(0, 200),
        chapter: draft.chapter.trim().slice(0, 120),
        description: draft.description.trim().slice(0, 600),
        fileUrl: e.isPaid ? "" : u,
        fileType: guessType(u),
        updatedAt: Date.now(),
      });
      if (e.isPaid) await setPaidFileUrl(e.id, u);
      else notifyLibrarySeo(e.id);
      setEditing(false);
    } catch {
      setEditErr("تعذّر الحفظ — راجع صلاحيات قاعدة البيانات.");
    } finally { setSaving(false); }
  }

  async function doGenerate() {
    setGenBusy(true);
    try {
      const c = await createAccessCode({
        itemType: "library", itemId: e.id, itemTitle: e.title,
        price: e.price ?? 0, ownerId: e.uploaderId, ownerName: e.uploaderName, createdBy: myUid,
      });
      setGenCode(c);
    } catch { /* تجاهل */ } finally { setGenBusy(false); }
  }

  useEffect(() => {
    if (!e.isPaid) return;
    const unsub = listenHasAccess(uid, "library", e.id, setHasAccess);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [uid, e.id, e.isPaid]);

  useEffect(() => {
    if (!e.isPaid || locked) { setPrivUrl(null); return; }
    const unsub = listenPaidFileUrl(e.id, setPrivUrl);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [e.id, e.isPaid, locked]);

  const icon = e.fileType === "pdf" ? faFilePdf : e.fileType === "link" ? faLink : faFileLines;
  const color = e.fileType === "pdf" ? "text-danger" : e.fileType === "link" ? "text-primary" : "text-text-muted";

  return (
    <div className={`rounded-xl border bg-surface p-4 transition ${
      highlighted ? "border-primary ring-2 ring-primary/25"
        : locked ? "border-amber-400/30"
        : "border-border hover:border-primary/30 hover:shadow-glass"
    }`}>
      {highlighted && (
        <p className="mb-2 rounded-lg bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
          🔗 هذا هو الملخّص المشارَك معك
        </p>
      )}
      <div className="flex items-start gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-border ${locked ? "text-amber-500" : color}`}>
          <FontAwesomeIcon icon={locked ? faLock : icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{subjectLabel(SUBJECTS, e.subject)}</span>
            {e.chapter && <span className="rounded-full bg-border px-2 py-0.5 text-[10px] text-text-muted">{e.chapter}</span>}
            {e.isPaid && (
              <span className="flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                <FontAwesomeIcon icon={faLock} className="h-2.5 w-2.5" /> <span data-buy-hide>{e.price} دج</span><span data-buy-only>مدفوع</span>
              </span>
            )}
          </div>
          <h3 className="mt-1 font-semibold">{e.title}</h3>
          {e.description && <p className="mt-0.5 text-xs text-text-muted line-clamp-2">{e.description}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <p className="text-[11px] text-text-muted">
              بواسطة{" "}
              <Link href={`/u/${e.uploaderId}`} className="font-semibold text-primary hover:underline">
                {e.uploaderName}
              </Link>{" "}
              · {timeAgo(e.createdAt)}
            </p>
            {e.isPaid && <ContentRatingBadge itemId={e.id} showEmpty />}
            <ReportLinkButton itemId={e.id} itemTitle={e.title} url={locked ? "" : fileUrl} subject={subjectLabel(SUBJECTS, e.subject)} />
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          {editing && isOwnerOrAdmin && (
        <div className="mt-3 space-y-2 rounded-xl border border-[var(--bz-blue-100)] bg-[var(--bz-blue-050)] p-3">
          <p className="text-[11px] font-extrabold text-[var(--bz-blue-700)]">تعديل الملخّص</p>
          <input value={draft.title} onChange={(ev) => setDraft({ ...draft, title: ev.target.value })}
            placeholder="العنوان"
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm font-bold outline-none focus:border-[var(--bz-blue)]" />
          <input value={draft.chapter} onChange={(ev) => setDraft({ ...draft, chapter: ev.target.value })}
            placeholder="الوحدة / الفصل"
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm outline-none focus:border-[var(--bz-blue)]" />
          <textarea value={draft.description} onChange={(ev) => setDraft({ ...draft, description: ev.target.value })}
            rows={2} placeholder="وصف مختصر (اختياري)"
            className="w-full resize-y rounded-lg border border-border bg-surface px-2.5 py-2 text-sm outline-none focus:border-[var(--bz-blue)]" />
          <input value={draft.fileUrl} onChange={(ev) => setDraft({ ...draft, fileUrl: ev.target.value })}
            dir="ltr" placeholder="رابط الملفّ"
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 font-mono text-xs outline-none focus:border-[var(--bz-blue)]" />
          {editErr && <p className="text-[11px] font-bold text-danger">{editErr}</p>}
          <div className="flex gap-2">
            <button onClick={saveEdit} disabled={saving}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--bz-blue)] py-2 text-xs font-bold text-white disabled:opacity-50">
              <FontAwesomeIcon icon={faCheck} className="h-3 w-3" />
              {saving ? "..." : "حفظ التعديل"}
            </button>
            <button onClick={() => { setEditing(false); setDraft({ title: e.title, chapter: e.chapter, description: e.description ?? "", fileUrl: e.fileUrl }); }}
              className="rounded-lg border border-border px-3 py-2 text-xs font-bold text-text-muted">
              إلغاء
            </button>
          </div>
        </div>
      )}

      {locked ? (
            <button onClick={() => setShowBuy(true)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-gradient-primary px-3 py-2 text-xs font-bold text-white hover:opacity-90">
              تفاصيل
            </button>
          ) : (
            fileUrl ? (
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-lg bg-gradient-primary px-3 py-2 text-xs font-bold text-white hover:opacity-90">فتح</a>
            ) : (
              <span className="flex items-center gap-1.5 rounded-lg bg-border px-3 py-2 text-xs font-bold text-text-muted">
                <FontAwesomeIcon icon={faSpinner} className="h-3 w-3 animate-spin" />
              </span>
            )
          )}
          {isOwnerOrAdmin && (
            <button onClick={() => { setEditing((v) => !v); setEditErr(""); setDraft((d) => ({ ...d, fileUrl: fileUrl })); }}
              title="تعديل الملخّص"
              className="grid h-8 w-full place-items-center rounded-lg text-text-muted hover:bg-primary/10 hover:text-primary">
              <FontAwesomeIcon icon={faPen} className="h-3.5 w-3.5" />
            </button>
          )}
          {isAdmin && !e.isPaid && (
            <button onClick={() => setShowSeo(true)}
              title="صفحة عامّة في Google"
              className="grid h-8 w-full place-items-center rounded-lg text-text-muted hover:bg-primary/10 hover:text-primary">
              <FontAwesomeIcon icon={faGlobe} className="h-3.5 w-3.5" />
            </button>
          )}
          {isOwnerOrAdmin && (
            <button onClick={onDelete} className="grid h-8 w-full place-items-center rounded-lg text-text-muted hover:bg-danger/10 hover:text-danger">
              <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
            </button>
          )}
          <ShareButton
            target={{ path: e.isPaid ? sellPath("library", e.id) : `/library?item=${e.id}`, title: e.title }}
            compact
            className="grid h-8 w-full place-items-center rounded-lg text-text-muted transition hover:bg-primary/10 hover:text-primary"
          />
          {e.isPaid && !locked && (
            <button onClick={() => setShowRate(true)}
              title="التقييم والآراء"
              className="grid h-8 w-full place-items-center rounded-lg bg-amber-400/15 text-amber-600 hover:bg-amber-400/25">
              <FontAwesomeIcon icon={faStar} className="h-3.5 w-3.5" />
            </button>
          )}
          {e.isPaid && isOwnerOrAdmin && (
            <button onClick={() => setShowBrief(true)}
              title="نبذة للمشتري" aria-label="نبذة للمشتري"
              className="grid h-8 w-full place-items-center rounded-lg text-text-muted hover:bg-primary/10 hover:text-primary">
              <FontAwesomeIcon icon={faFileLines} className="h-3.5 w-3.5" />
            </button>
          )}
          {e.isPaid && isOwnerOrAdmin && (
            <button onClick={() => setShowGen(true)}
              title="توليد كود دخول"
              className="grid h-8 w-full place-items-center rounded-lg bg-amber-400/15 text-amber-600 hover:bg-amber-400/25">
              <FontAwesomeIcon icon={faKey} className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {showSeo && isAdmin && <LibrarySeoEditor entryId={e.id} entryTitle={e.title} onClose={() => setShowSeo(false)} />}

      {/* تقييم المحتوى المدفوع — للمشتري وحده */}
      {e.isPaid && myUid && (
        <ContentRatingSheet
          itemId={e.id}
          itemTitle={e.title}
          uid={myUid}
          name={myName}
          isAdmin={isAdmin}
          open={showRate}
          onClose={() => setShowRate(false)}
        />
      )}

      {/* تفاصيل المدفوع: ماذا تشتري، ثمّ كيف تدفع */}
      {locked && (
        <BottomSheet open={showBuy} onClose={() => setShowBuy(false)} title="تفاصيل الملخّص" maxHeight="90vh">
          <div className="space-y-4 pb-3">
            <PriceHead title={e.title} by={e.uploaderName} anchor={`buy-${e.id}`}
              price={<p className="bz-gate-price">{(e.price ?? 0).toLocaleString("en-US")} <small>دج</small></p>} />
            <BriefBody type="library" id={e.id} about={e.description} teacher={{ uid: e.uploaderId, name: e.uploaderName }}
              facts={[
                { icon: "book", label: "المادّة", value: subjectLabel(SUBJECTS, e.subject) },
                ...(e.chapter ? [{ icon: "layers" as const, label: "الوحدة", value: e.chapter }] : []),
                { icon: "file", label: "النوع", value: e.fileType === "pdf" ? "ملفّ PDF" : e.fileType === "doc" ? "ملفّ Word" : "رابط" },
                { icon: "timer", label: "أُضيف", value: new Date(e.createdAt).toLocaleDateString("ar-DZ-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }) },
              ]} />
            <div className="bz-buy-card" id={`buy-${e.id}`}>
              <PurchaseOptions itemType="library" itemId={e.id} title={e.title} price={e.price ?? 0} uid={uid} onDone={() => setShowBuy(false)} action="افتح"
                note="يُفتح الملفّ فور تأكّد الدفع ويبقى في حسابك." />
            </div>
          </div>
        </BottomSheet>
      )}
      {e.isPaid && isOwnerOrAdmin && (
        <>
          <BriefReminder id={e.id} version={briefV} onOpen={() => setShowBrief(true)} />
          <BriefEditorSheet type="library" id={e.id} title={e.title} open={showBrief} onClose={() => setShowBrief(false)} onSaved={() => setBriefV((v) => v + 1)} />
        </>
      )}

      {/* لوحة توليد الأكواد (للأستاذ/الأدمن) */}
      {showGen && (
        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold">🔑 توليد كود دخول لتلميذ</p>
            <button onClick={() => { setShowGen(false); setGenCode(""); }} className="text-text-muted hover:text-danger">
              <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
            </button>
          </div>
          {genCode ? (
            <div>
              <p className="text-[11px] text-text-muted">أعطِ هذا الكود للتلميذ بعد الدفع (يُستخدم مرّة واحدة):</p>
              <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-surface p-2">
                <code className="flex-1 text-center text-sm font-extrabold tracking-wider text-primary" dir="ltr">{genCode}</code>
                <button onClick={() => navigator.clipboard?.writeText(genCode)} className="rounded bg-primary/10 px-2 py-1 text-[11px] font-bold text-primary">نسخ</button>
              </div>
              <button onClick={() => setGenCode("")} className="mt-2 w-full rounded-lg border border-border py-1.5 text-xs font-semibold text-text-muted">توليد كود آخر</button>
            </div>
          ) : (
            <button onClick={doGenerate} disabled={genBusy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary py-2 text-xs font-bold text-white disabled:opacity-50">
              {genBusy ? <FontAwesomeIcon icon={faSpinner} className="h-3.5 w-3.5 animate-spin" /> : <FontAwesomeIcon icon={faKey} className="h-3.5 w-3.5" />}
              توليد كود جديد ({e.price} دج)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* لصاحب الملخّص المدفوع بلا نبذة: التلميذ يرى عندها اسماً وسعراً فقط */
function BriefReminder({ id, version, onOpen }: { id: string; version: number; onOpen: () => void }) {
  const brief = useBrief("library", id, version);
  if (brief !== null) return null;
  return (
    <button type="button" onClick={onOpen} className="mt-3 w-full rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2.5 text-start text-[12px] font-bold leading-relaxed text-primary">
      أضف نبذة وصفحات للمعاينة: التلميذ يراها قبل أن يدفع.
    </button>
  );
}
