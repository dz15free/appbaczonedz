"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBullhorn, faCalendarDay, faCircleArrowUp, faTriangleExclamation, faXmark, type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";

/* ════════════════════════════════════════════════════════════
   بانر التطبيق — `settings/app/banner`

   رسالة واحدة أعلى رئيسية تطبيق Android، من الإصدار 1.1.9 فما فوق.
   يقرؤها `AppBanner` في lib/domain/models/app_config.dart، والمعاينة
   هنا بألوانه وترتيبه. تعديل النصّ يعطيه معرّفاً جديداً، فيعود
   للظهور عند من أغلق السابق.
════════════════════════════════════════════════════════════ */

export type BannerKind = "news" | "event" | "update" | "alert";
export type BannerAudience = "all" | "student" | "teacher";

export interface BannerConfig {
  on: boolean;
  id: string;
  kind: BannerKind;
  title: string;
  body: string;
  actionLabel: string;
  /** مسار داخليّ (‎/rooms‎) أو رابط https؛ «تحديث» يفتح المتجر دائماً */
  actionLink: string;
  dismissible: boolean;
  audience: BannerAudience;
  /** لـ«تحديث»: يراه من إصداره أقدم من هذا */
  belowVersion: string;
  /** 0 = بلا نهاية */
  endAt: number;
}

export const BANNER_DEFAULTS: BannerConfig = {
  on: false, id: "", kind: "news", title: "", body: "", actionLabel: "", actionLink: "",
  dismissible: true, audience: "all", belowVersion: "", endAt: 0,
};

const KINDS: { id: BannerKind; label: string; icon: IconDefinition; bg: string; fg: string }[] = [
  { id: "news", label: "خبر", icon: faBullhorn, bg: "#EEF0FF", fg: "#2B31C9" },
  { id: "event", label: "موعد", icon: faCalendarDay, bg: "#F3EDFF", fg: "#6D3BD6" },
  { id: "update", label: "تحديث", icon: faCircleArrowUp, bg: "#2B31C9", fg: "#FFFFFF" },
  { id: "alert", label: "تنبيه", icon: faTriangleExclamation, bg: "#FFF4DC", fg: "#8A5A00" },
];
const AUDIENCE: { id: BannerAudience; label: string }[] = [
  { id: "all", label: "الجميع" }, { id: "student", label: "التلاميذ" }, { id: "teacher", label: "الأساتذة" },
];
const VERSION = /^\d+(\.\d+)*$/;

export function parseBanner(raw: unknown): BannerConfig {
  if (!raw || typeof raw !== "object") return BANNER_DEFAULTS;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    on: r.on === true,
    id: str(r.id),
    kind: KINDS.find((k) => k.id === r.kind)?.id ?? "news",
    title: str(r.title),
    body: str(r.body),
    actionLabel: str(r.actionLabel),
    actionLink: str(r.actionLink),
    dismissible: r.dismissible !== false,
    audience: AUDIENCE.find((a) => a.id === r.audience)?.id ?? "all",
    belowVersion: str(r.belowVersion),
    endAt: typeof r.endAt === "number" ? r.endAt : 0,
  };
}

/** أوّل خطأ يمنع الحفظ، أو null. البانر المطفأ لا يُفحص. */
export function bannerProblem(b: BannerConfig): string | null {
  if (!b.on) return null;
  if (!b.title.trim()) return "اكتب عنوان البانر.";
  if (b.kind === "update") return VERSION.test(b.belowVersion.trim()) ? null : "اكتب رقم الإصدار الجديد في البانر، مثل 1.1.9.";
  const link = b.actionLink.trim();
  if (b.actionLabel.trim() && !link) return "للزرّ نصّ بلا رابط.";
  if (link && !/^(\/(?!\/)|https:\/\/)\S*$/.test(link)) return "رابط البانر يبدأ بـ / لصفحة من المنصّة، أو بـ https:// لغيرها.";
  if (link && !b.actionLabel.trim()) return "اكتب نصّ زرّ البانر.";
  if (b.endAt && b.endAt < Date.now()) return "تاريخ نهاية البانر مضى.";
  return null;
}

/** ما يُحفظ. `was` لنعرف هل تغيّر ما يقرؤه الناس. */
export function bannerToSave(b: BannerConfig, was: BannerConfig): BannerConfig {
  const next: BannerConfig = {
    ...b,
    title: b.title.trim().slice(0, 80), body: b.body.trim().slice(0, 240),
    actionLabel: b.actionLabel.trim().slice(0, 24), actionLink: b.kind === "update" ? "" : b.actionLink.trim().slice(0, 500),
    belowVersion: b.kind === "update" ? b.belowVersion.trim() : "",
  };
  const said = (x: BannerConfig) => JSON.stringify([x.kind, x.title, x.body, x.belowVersion, x.actionLink]);
  return { ...next, id: next.id && was.on === next.on && said(was) === said(next) ? next.id : `b${Date.now()}` };
}

const local = (ms: number) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");

export function AppBannerFields({ value: b, onChange }: { value: BannerConfig; onChange: (b: BannerConfig) => void }) {
  const put = (p: Partial<BannerConfig>) => onChange({ ...b, ...p });
  const input = "h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-[var(--bz-blue)]";
  const label = "block text-xs font-semibold text-text-muted";
  const chip = (on: boolean) => `min-h-[38px] rounded-full border px-4 text-xs font-bold ${on ? "border-[var(--bz-blue)] bg-[var(--bz-blue-050)] text-[var(--bz-blue-700)]" : "border-border"}`;
  const update = b.kind === "update";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="نوع البانر">
        {KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={b.kind === k.id} className={chip(b.kind === k.id)}
            onClick={() => put(k.id === "update" && !b.title
              ? { kind: k.id, title: "حدّث التطبيق", body: "نسخة جديدة على Google Play. التحديث مجّاني، وبياناتك تبقى كما هي.", dismissible: true }
              : { kind: k.id })}>
            <FontAwesomeIcon icon={k.icon} className="ml-1.5 h-3 w-3" />{k.label}
          </button>
        ))}
      </div>
      <label className={label}>العنوان
        <input value={b.title} maxLength={80} onChange={(e) => put({ title: e.target.value })} className={`${input} mt-1 text-text-primary`} placeholder="حصّة تاريخ مجّانية هذا المساء" />
      </label>
      <label className={label}>التفاصيل (اختياري)
        <textarea value={b.body} maxLength={240} rows={2} onChange={(e) => put({ body: e.target.value })}
          className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-text-primary outline-none focus:border-[var(--bz-blue)]" />
      </label>
      {update ? (
        <label className={label}>رقم الإصدار الجديد. يراه من عنده إصدار أقدم، ويختفي وحده بعد التحديث
          <input value={b.belowVersion} dir="ltr" onChange={(e) => put({ belowVersion: e.target.value })} className={`${input} mt-1 text-text-primary`} placeholder="مثال: 1.1.9" />
        </label>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>نصّ الزرّ (اختياري)
            <input value={b.actionLabel} maxLength={24} onChange={(e) => put({ actionLabel: e.target.value })} className={`${input} mt-1 text-text-primary`} placeholder="شاهد الموعد" />
          </label>
          <label className={label}>ما يفتحه الزرّ
            <input value={b.actionLink} dir="ltr" onChange={(e) => put({ actionLink: e.target.value })} className={`${input} mt-1 text-text-primary`} placeholder="/rooms" />
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="من يراه">
        <span className="text-xs font-semibold text-text-muted">يراه</span>
        {AUDIENCE.map((a) => <button key={a.id} type="button" aria-pressed={b.audience === a.id} className={chip(b.audience === a.id)} onClick={() => put({ audience: a.id })}>{a.label}</button>)}
      </div>
      <div className="grid items-end gap-3 sm:grid-cols-2">
        <label className={label}>ينتهي في (فارغ = حتى تطفئه)
          <input type="datetime-local" value={local(b.endAt)} onChange={(e) => put({ endAt: e.target.value ? new Date(e.target.value).getTime() : 0 })} className={`${input} mt-1 text-text-primary`} />
        </label>
        <label className="flex min-h-[40px] items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={b.dismissible} onChange={(e) => put({ dismissible: e.target.checked })} className="h-4 w-4 accent-[var(--bz-blue)]" />
          يمكن إغلاقه
        </label>
      </div>
      <div>
        <p className={label}>المعاينة كما تظهر في الهاتف</p>
        <div className="mt-2 rounded-2xl bg-background p-3"><BannerPreview b={b} /></div>
      </div>
    </div>
  );
}

function BannerPreview({ b }: { b: BannerConfig }) {
  const k = KINDS.find((x) => x.id === b.kind)!;
  const action = b.kind === "update" ? "حدّث الآن" : b.actionLabel.trim();
  const solid = b.kind === "update";
  return (
    <div className="mx-auto flex max-w-[360px] gap-3 rounded-[20px] p-4" style={{ background: k.bg, color: solid ? "#fff" : "#12162E" }}>
      <FontAwesomeIcon icon={k.icon} className="mt-1 h-5 w-5 shrink-0" style={{ color: k.fg }} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-extrabold leading-6">{b.title.trim() || "عنوان البانر"}</p>
        {b.body.trim() && <p className="mt-0.5 break-words text-[13px] leading-6 opacity-85">{b.body}</p>}
        {action && <span className="mt-3 inline-block rounded-full px-4 py-2 text-xs font-extrabold" style={solid ? { background: "#fff", color: "#2B31C9" } : { background: k.fg, color: "#fff" }}>{action}</span>}
      </div>
      {b.dismissible && <FontAwesomeIcon icon={faXmark} className="mt-1 h-4 w-4 shrink-0 opacity-60" />}
    </div>
  );
}
