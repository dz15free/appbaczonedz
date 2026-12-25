"use client";

import { useEffect, useState } from "react";
import { ref, onValue, set } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { parseRoomRoles, ROOM_ROLE_DEFAULTS, type RoomRoleConfig } from "@/features/rooms/use-room-roles";
import { AppBannerFields, bannerProblem, bannerToSave, parseBanner, BANNER_DEFAULTS, type BannerConfig } from "@/features/admin/app-banner-box";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMobileScreenButton, faScrewdriverWrench, faCodeBranch, faToggleOn,
  faToggleOff, faHouse, faArrowUp, faArrowDown, faEye, faEyeSlash,
  faBullhorn, faFloppyDisk, faPeopleRoof, faRectangleAd,
} from "@fortawesome/free-solid-svg-icons";

/* ════════════════════════════════════════════════════════════
   تطبيق الهاتف — `settings/app`

   يقرؤه تطبيق Android حيّاً (lib/domain/models/app_config.dart)
   فيتغيّر عند الجميع دون تحديث في المتجر. القاعدة هناك: **غياب أيّ
   قيمة = الوضع العاديّ**، فعقدة فارغة لا توقف شيئاً.

   `settings` قراءته عامّة وكتابته للمدير وحده (القواعد الحالية)،
   فلا قاعدة جديدة.
════════════════════════════════════════════════════════════ */

const FEATURES = [
  { id: "rooms", label: "الغرف", hint: "التبويب والغرف المباشرة وإنشاء غرفة" },
  { id: "community", label: "المجتمع والمنشورات", hint: "التبويب وصندوق الكتابة والمنشورات في الرئيسية" },
  { id: "messages", label: "الرسائل الخاصّة", hint: "قائمة الرسائل والمحادثات" },
  { id: "groups", label: "المجموعات", hint: "المجموعات وشريطها في الرئيسية" },
  { id: "library", label: "المكتبة", hint: "المكتبة وزرّها في الأدوات" },
  { id: "focus", label: "التركيز", hint: "مؤقّت التركيز وزرّه في الأدوات" },
  { id: "khabbasha", label: "الخبّاشة", hint: "المساعدة في التطبيق (الموقع لا يتأثّر)" },
  { id: "khabbashaReplies", label: "ردود الخبّاشة في المجتمع", hint: "تردّ آليّاً على منشورات الأسئلة — الموقع والتطبيق معاً (كلّ ردّ طلب للنموذج)" },
] as const;

const SECTIONS = [
  { id: "friendsLive", label: "أصدقاؤك في غرفة" },
  { id: "study", label: "الحوليات / التدريس" },
  { id: "tools", label: "الأدوات" },
  { id: "feed", label: "المنشورات" },
  { id: "groups", label: "المجموعات" },
] as const;

const ADS = [
  { id: "banner", label: "اللافتات", hint: "أسفل الرئيسية وتقدّمي والمزيد" },
  { id: "interstitial", label: "الفاصل", hint: "بعد النتيجة وبعد جلسة التركيز" },
  { id: "appOpen", label: "إعلان الفتح", hint: "عند فتح التطبيق والعودة إليه" },
  { id: "rewarded", label: "بمكافأة", hint: "يختاره التلميذ مقابل يوم بلا إعلانات" },
] as const;

type FeatureId = (typeof FEATURES)[number]["id"];
type SectionId = (typeof SECTIONS)[number]["id"];
type AdId = (typeof ADS)[number]["id"];

interface AppConfig {
  minVersion: string;
  latestVersion: string;
  maintenance: boolean;
  maintenanceMessage: string;
  features: Record<FeatureId, boolean>;
  homeOrder: SectionId[];
  hiddenSections: Partial<Record<SectionId, boolean>>;
  ads: { enabled: boolean } & Record<AdId, boolean>;
  rooms: RoomRoleConfig;
  banner: BannerConfig;
}

const DEFAULTS: AppConfig = {
  minVersion: "",
  latestVersion: "",
  maintenance: false,
  maintenanceMessage: "",
  features: Object.fromEntries(FEATURES.map((f) => [f.id, true])) as Record<FeatureId, boolean>,
  homeOrder: SECTIONS.map((s) => s.id),
  hiddenSections: {},
  ads: { enabled: true, banner: true, interstitial: true, appOpen: true, rewarded: true },
  rooms: ROOM_ROLE_DEFAULTS,
  banner: BANNER_DEFAULTS,
};

const VERSION = /^\d+(\.\d+)*$/;

/** يقرأ كما يقرأ التطبيق: الغائب أو التالف ⇒ الافتراضيّ. */
function parse(raw: unknown): AppConfig {
  if (!raw || typeof raw !== "object") return DEFAULTS;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const feats = (r.features ?? {}) as Record<string, unknown>;
  const ads = (r.ads ?? {}) as Record<string, unknown>;
  const orderRaw = Array.isArray(r.homeOrder)
    ? r.homeOrder
    : r.homeOrder && typeof r.homeOrder === "object"
      ? Object.entries(r.homeOrder as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v)
      : [];
  const known = SECTIONS.map((s) => s.id) as string[];
  const order = orderRaw.filter((v, i, a): v is SectionId => typeof v === "string" && known.includes(v) && a.indexOf(v) === i);
  for (const s of SECTIONS) if (!order.includes(s.id)) order.push(s.id);
  return {
    minVersion: str(r.minVersion),
    latestVersion: str(r.latestVersion),
    maintenance: r.maintenance === true,
    maintenanceMessage: str(r.maintenanceMessage),
    features: Object.fromEntries(FEATURES.map((f) => [f.id, feats[f.id] !== false])) as Record<FeatureId, boolean>,
    homeOrder: order,
    hiddenSections: Object.fromEntries(
      SECTIONS.filter((s) => (r.hiddenSections as Record<string, unknown> | undefined)?.[s.id] === true).map((s) => [s.id, true]),
    ),
    ads: {
      enabled: ads.enabled !== false,
      banner: ads.banner !== false,
      interstitial: ads.interstitial !== false,
      appOpen: ads.appOpen !== false,
      rewarded: ads.rewarded !== false,
    },
    rooms: parseRoomRoles(r.rooms),
    banner: parseBanner(r.banner),
  };
}

function cmp(a: string, b: string) {
  const x = a.split("."), y = b.split(".");
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (Number(x[i]) || 0) - (Number(y[i]) || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} className="shrink-0">
      <FontAwesomeIcon icon={on ? faToggleOn : faToggleOff}
        className={`h-7 w-7 ${on ? "text-[var(--bz-blue)]" : "text-text-muted"}`} />
    </button>
  );
}

function Box({ icon, title, hint, children }: { icon: typeof faHouse; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--bz-blue-050)] text-[var(--bz-blue-700)]">
          <FontAwesomeIcon icon={icon} className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-bold">{title}</p>
          {hint && <p className="text-xs text-text-muted">{hint}</p>}
        </div>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {hint && <p className="text-xs text-text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function AppConfigEditor() {
  const [saved, setSaved] = useState<AppConfig | null>(null);
  const [draft, setDraft] = useState<AppConfig>(DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => onValue(ref(rtdb, "settings/app"), (snap) => {
    const c = parse(snap.val());
    setSaved(c);
    setDraft(c);
  }), []);

  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(draft);
  const minBad = draft.minVersion !== "" && !VERSION.test(draft.minVersion.trim());
  const latestBad = draft.latestVersion !== "" && !VERSION.test(draft.latestVersion.trim());
  const minAboveLatest = !minBad && !latestBad && draft.minVersion && draft.latestVersion
    && cmp(draft.minVersion.trim(), draft.latestVersion.trim()) > 0;

  async function save() {
    if (minBad || latestBad) { setMsg({ kind: "err", text: "رقم الإصدار يُكتب هكذا: 1.1.0" }); return; }
    const wrong = bannerProblem(draft.banner);
    if (wrong) { setMsg({ kind: "err", text: wrong }); return; }
    if (draft.maintenance && !saved?.maintenance
      && !confirm("تفعيل الصيانة يُخفي التطبيق عن كل التلاميذ (أنت تدخل لأنّك مدير). متابعة؟")) return;
    if (draft.minVersion && draft.minVersion !== saved?.minVersion
      && !confirm(`كل من إصداره أقدم من ${draft.minVersion} لن يدخل حتى يحدّث من المتجر. تأكّد أنّ هذا الإصدار منشور فعلاً في Google Play. متابعة؟`)) return;
    setBusy(true);
    setMsg(null);
    try {
      await set(ref(rtdb, "settings/app"), {
        ...(draft.minVersion.trim() ? { minVersion: draft.minVersion.trim() } : {}),
        ...(draft.latestVersion.trim() ? { latestVersion: draft.latestVersion.trim() } : {}),
        maintenance: draft.maintenance,
        maintenanceMessage: draft.maintenanceMessage.trim().slice(0, 300),
        features: draft.features,
        homeOrder: draft.homeOrder,
        hiddenSections: draft.hiddenSections,
        ads: draft.ads,
        rooms: {
          showRole: draft.rooms.showRole,
          teacherLabel: draft.rooms.teacherLabel.trim().slice(0, 20) || ROOM_ROLE_DEFAULTS.teacherLabel,
          studentLabel: draft.rooms.studentLabel.trim().slice(0, 20) || ROOM_ROLE_DEFAULTS.studentLabel,
        },
        banner: bannerToSave(draft.banner, saved?.banner ?? BANNER_DEFAULTS),
        updatedAt: Date.now(),
      });
      setMsg({ kind: "ok", text: "حُفظ. يصل إلى التطبيقات المفتوحة خلال ثوانٍ." });
    } catch {
      setMsg({ kind: "err", text: "تعذّر الحفظ. تحقّق من الاتصال وأنّك مدير." });
    } finally {
      setBusy(false);
    }
  }

  function move(i: number, d: -1 | 1) {
    const order = [...draft.homeOrder];
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    setDraft({ ...draft, homeOrder: order });
  }

  if (!saved) return <p className="py-8 text-center text-sm text-text-muted">جارٍ التحميل…</p>;

  const input = "h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-[var(--bz-blue)]";

  return (
    <div className="space-y-3 pb-24">
      <div className="rounded-2xl border border-border bg-surface p-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <FontAwesomeIcon icon={faMobileScreenButton} className="h-4 w-4 text-[var(--bz-blue)]" />
          تطبيق Android
        </p>
        <p className="mt-1 text-xs leading-relaxed text-text-muted">
          ما تحفظه هنا يتغيّر في التطبيق عند الجميع خلال ثوانٍ، بلا تحديث في المتجر.
          والتطبيق يحفظ آخر إعدادات وصلته، فتبقى نافذة حتى بلا إنترنت.
        </p>
      </div>

      <Box icon={faRectangleAd} title="بانر الرئيسية" hint="رسالة أعلى رئيسية التطبيق: تحديث، خبر، موعد أو تنبيه. يظهر في الإصدار 1.1.9 وما بعده.">
        <Row label="إظهار البانر" hint={draft.banner.on ? "يظهر في التطبيق بعد الحفظ" : "مطفأ"}>
          <Toggle on={draft.banner.on} label="إظهار البانر"
            onClick={() => setDraft({ ...draft, banner: { ...draft.banner, on: !draft.banner.on } })} />
        </Row>
        {draft.banner.on && <AppBannerFields value={draft.banner} onChange={(banner) => setDraft({ ...draft, banner })} />}
      </Box>

      <Box icon={faScrewdriverWrench} title="الصيانة" hint="رسالة بدل التطبيق عند الجميع، إلّا المدير">
        <Row label="وضع الصيانة" hint={draft.maintenance ? "مفعّل: التلاميذ يرون الرسالة وحدها" : "متوقّف"}>
          <Toggle on={draft.maintenance} label="وضع الصيانة"
            onClick={() => setDraft({ ...draft, maintenance: !draft.maintenance })} />
        </Row>
        <textarea value={draft.maintenanceMessage} rows={2} maxLength={300}
          onChange={(e) => setDraft({ ...draft, maintenanceMessage: e.target.value })}
          placeholder="اختياري — مثلاً: نعود الساعة 8 مساءً بإذن الله"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-[var(--bz-blue)]" />
      </Box>

      <Box icon={faCodeBranch} title="الإصدارات" hint="اكتب أرقاماً منشورة فعلاً في Google Play (تجدها في Play Console)">
        <label className="block text-xs font-semibold text-text-muted">أقدم إصدار مسموح (ما دونه يُطلب منه التحديث ولا يدخل)</label>
        <input value={draft.minVersion} dir="ltr" placeholder="فارغ = لا حدّ"
          onChange={(e) => setDraft({ ...draft, minVersion: e.target.value })} className={input} />
        <label className="block text-xs font-semibold text-text-muted">أحدث إصدار (ما دونه يرى بطاقة «إصدار جديد متاح»)</label>
        <input value={draft.latestVersion} dir="ltr" placeholder="فارغ = لا تنبيه"
          onChange={(e) => setDraft({ ...draft, latestVersion: e.target.value })} className={input} />
        {(minBad || latestBad) && <p className="text-xs font-semibold text-danger">يُكتب الإصدار هكذا: 1.1.0</p>}
        {minAboveLatest && <p className="text-xs font-semibold text-[var(--bz-amber)]">الأدنى أعلى من الأحدث — تحقّق من الرقمين.</p>}
      </Box>

      <Box icon={faToggleOn} title="الميزات" hint="إيقاف ميزة يعرض «متوقّفة مؤقّتاً» مكانها ويُخفي أزرارها. الحاسبة تعمل دائماً.">
        {FEATURES.map((f) => (
          <Row key={f.id} label={f.label} hint={f.hint}>
            <Toggle on={draft.features[f.id]} label={f.label}
              onClick={() => setDraft({ ...draft, features: { ...draft.features, [f.id]: !draft.features[f.id] } })} />
          </Row>
        ))}
      </Box>

      <Box icon={faHouse} title="ترتيب الرئيسية" hint="الرأس وصندوق الكتابة ثابتان فوق؛ هذه الأقسام تحتهما.">
        {draft.homeOrder.map((id, i) => {
          const s = SECTIONS.find((x) => x.id === id)!;
          const hidden = !!draft.hiddenSections[id];
          return (
            <div key={id} className={`flex items-center gap-2 rounded-lg border border-border px-3 py-2 ${hidden ? "opacity-50" : ""}`}>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--bz-blue-050)] text-[11px] font-extrabold text-[var(--bz-blue-700)]">{i + 1}</span>
              <span className="flex-1 text-sm font-semibold">{s.label}</span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="أعلى"
                className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-30">
                <FontAwesomeIcon icon={faArrowUp} className="h-3 w-3" />
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === draft.homeOrder.length - 1} aria-label="أسفل"
                className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-30">
                <FontAwesomeIcon icon={faArrowDown} className="h-3 w-3" />
              </button>
              <button type="button" aria-label={hidden ? "إظهار" : "إخفاء"}
                onClick={() => setDraft({ ...draft, hiddenSections: { ...draft.hiddenSections, [id]: !hidden } })}
                className="grid h-8 w-8 place-items-center rounded-md border border-border">
                <FontAwesomeIcon icon={hidden ? faEyeSlash : faEye} className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </Box>

      <Box icon={faBullhorn} title="إعلانات التطبيق (AdMob)" hint="الإيقاف فوريّ عند الجميع — مثلاً أيّام الامتحان أو عند تنبيه من Google.">
        <Row label="كل الإعلانات" hint={draft.ads.enabled ? "مفعّلة حسب الأنواع أدناه" : "موقوفة كلّها"}>
          <Toggle on={draft.ads.enabled} label="كل الإعلانات"
            onClick={() => setDraft({ ...draft, ads: { ...draft.ads, enabled: !draft.ads.enabled } })} />
        </Row>
        <div className={draft.ads.enabled ? "space-y-2.5" : "pointer-events-none space-y-2.5 opacity-40"}>
          {ADS.map((a) => (
            <Row key={a.id} label={a.label} hint={a.hint}>
              <Toggle on={draft.ads[a.id]} label={a.label}
                onClick={() => setDraft({ ...draft, ads: { ...draft.ads, [a.id]: !draft.ads[a.id] } })} />
            </Row>
          ))}
        </div>
      </Box>

      <Box icon={faPeopleRoof} title="الغرف" hint="صفة صاحب الغرفة بجانب اسمه — في البطاقات ورأس الغرفة، في الموقع والتطبيق.">
        <Row label="إظهار صفة صاحب الغرفة" hint={draft.rooms.showRole ? `«${draft.rooms.teacherLabel}» أو «${draft.rooms.studentLabel}» بجانب الاسم` : "الاسم وحده"}>
          <Toggle on={draft.rooms.showRole} label="إظهار صفة صاحب الغرفة"
            onClick={() => setDraft({ ...draft, rooms: { ...draft.rooms, showRole: !draft.rooms.showRole } })} />
        </Row>
        <div className={draft.rooms.showRole ? "grid gap-2.5 sm:grid-cols-2" : "pointer-events-none grid gap-2.5 opacity-40 sm:grid-cols-2"}>
          {([["teacherLabel", "اسم الأستاذ", "أستاذ"], ["studentLabel", "اسم التلميذ", "تلميذ"]] as const).map(([k, label, ph]) => (
            <label key={k} className="block rounded-lg border border-border px-3 py-2.5">
              <span className="text-xs font-semibold text-text-muted">{label}</span>
              <input value={draft.rooms[k]} maxLength={20} placeholder={ph}
                onChange={(e) => setDraft({ ...draft, rooms: { ...draft.rooms, [k]: e.target.value } })}
                className="mt-1 w-full bg-transparent text-sm font-bold outline-none" />
            </label>
          ))}
        </div>
      </Box>

      {/* شريط حفظ ثابت يظهر حين يتغيّر شيء */}
      <div className="sticky bottom-3 z-10 flex items-center gap-3 rounded-xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur">
        <p className={`flex-1 text-xs font-semibold ${msg?.kind === "err" ? "text-danger" : "text-text-muted"}`}>
          {msg?.text ?? (dirty ? "تغييرات غير محفوظة" : "كل شيء محفوظ")}
        </p>
        {dirty && (
          <button type="button" onClick={() => { setDraft(saved); setMsg(null); }}
            className="rounded-md border border-border px-3 py-2 text-xs font-bold text-text-muted">
            تراجع
          </button>
        )}
        <button type="button" onClick={() => void save()} disabled={busy || !dirty}
          className="flex items-center gap-2 rounded-md bg-[var(--bz-blue)] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">
          <FontAwesomeIcon icon={faFloppyDisk} className="h-3.5 w-3.5" />
          {busy ? "جارٍ الحفظ…" : "حفظ"}
        </button>
      </div>
    </div>
  );
}
