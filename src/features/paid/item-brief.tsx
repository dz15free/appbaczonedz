"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Icon, type IconName } from "@/components/ui/icon";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { toast } from "@/components/ui/toast";
import { StarRow, useContentRatings } from "@/features/community/content-rating";
import { RatingBadge, useTeacherRating } from "@/features/community/teacher-rating-ui";
import {
  BRIEF_MAX, cleanBrief, getBrief, imageToPage, pdfFirstPages, saveBrief,
  type BriefType, type PaidBrief,
} from "@/features/paid/paid-brief";

/* ════════════════════════════════════════════════════════════
   ما يراه المشتري قبل الدفع

   كلّ سطر حقيقيّ: ما كتبه الأستاذ، وما نعرفه من السجلّ (المادّة،
   الشعبة، المواعيد)، وتقييمات من اشترى فعلاً. وإن لم يكتب الأستاذ
   نبذة قلنا ذلك صراحةً بدل ملء الفراغ بكلام عامّ.
════════════════════════════════════════════════════════════ */

export interface BriefFact { icon: IconName; label: string; value: ReactNode }

export function useBrief(type: BriefType, id: string, version = 0) {
  const [brief, setBrief] = useState<PaidBrief | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void getBrief(type, id).then((b) => { if (alive) setBrief(b); });
    return () => { alive = false; };
  }, [type, id, version]);
  return brief;
}

export function BriefTeacher({ uid, name }: { uid: string; name: string }) {
  const { stats } = useTeacherRating(uid);
  return (
    <Link href={`/u/${uid}`} className="bz-brief-teacher">
      <LiveAvatar uid={uid} name={name} size="md" />
      <span className="min-w-0 flex-1">
        <b className="block truncate">{name}</b>
        <RatingBadge stats={stats} />
      </span>
      <span className="bz-brief-link">الملفّ الشخصي</span>
    </Link>
  );
}

export function BriefBody({ type, id, facts, about, teacher, includes, children }: {
  type: BriefType; id: string; facts: BriefFact[];
  /** وصف قديم كُتب في السجلّ نفسه، يُعرض إن لم توجد نبذة */
  about?: string;
  teacher: { uid: string; name: string };
  includes?: { icon: IconName; label: string }[];
  children?: ReactNode;
}) {
  const brief = useBrief(type, id);
  const { list, count, avg } = useContentRatings(id);
  const [zoom, setZoom] = useState<string | null>(null);
  const text = brief?.about || about;
  const empty = brief !== undefined && !text && !brief?.points?.length && !brief?.images?.length;
  const all = brief?.pages ? [...facts, { icon: "page" as IconName, label: "الحجم", value: `${brief.pages} صفحة` }] : facts;
  const said = list.filter((r) => r.comment).slice(0, 2);

  return (
    <div className="bz-brief">
      {brief === undefined ? (
        <div className="space-y-2" aria-hidden="true">
          {["w-full", "w-11/12", "w-2/3"].map((w) => <div key={w} className={`h-3.5 animate-pulse rounded bg-border ${w}`} />)}
        </div>
      ) : (
        <>
          {text && <section><h3>نبذة</h3><p className="bz-brief-about" dir="auto">{text}</p></section>}
          {!!brief?.images?.length && (
            <section>
              <h3>{type === "library" ? "تصفّح قبل الشراء" : "من داخل الحصّة"}</h3>
              <div className="bz-brief-pages">
                {brief.images.map((src, i) => (
                  <button key={i} type="button" onClick={() => setZoom(src)} aria-label={`كبّر الصورة ${i + 1}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`معاينة ${i + 1}`} loading="lazy" />
                    <span>{type === "library" ? `معاينة ${i + 1}${brief.pages ? ` من ${brief.pages}` : ""}` : `صورة ${i + 1}`}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {!!brief?.points?.length && (
            <section>
              <h3>{type === "library" ? "ماذا ستجد فيه" : "ماذا ستستفيد"}</h3>
              <ul className="bz-brief-points">
                {brief.points.map((p, i) => <li key={i}><Icon name="check" size={15} /><span dir="auto">{p}</span></li>)}
              </ul>
            </section>
          )}
          {empty && (
            <p className="bz-brief-none">
              لم يكتب صاحب المحتوى نبذة بعد. اسأله من ملفّه الشخصي، أو راسل الإدارة قبل أن تدفع.
            </p>
          )}
        </>
      )}

      {children}

      <section>
        <h3>التفاصيل</h3>
        <dl className="bz-brief-facts">
          {all.map((f) => (
            <div key={f.label}><Icon name={f.icon} size={17} /><dt>{f.label}</dt><dd><bdi>{f.value}</bdi></dd></div>
          ))}
        </dl>
      </section>

      {!!includes?.length && (
        <section>
          <h3>أدوات الغرفة</h3>
          <ul className="bz-brief-tools">{includes.map((x) => <li key={x.label}><Icon name={x.icon} size={15} />{x.label}</li>)}</ul>
        </section>
      )}

      <section>
        <h3>الأستاذ</h3>
        <BriefTeacher uid={teacher.uid} name={teacher.name} />
      </section>

      {count > 0 && (
        <section>
          <h3>آراء من اشترى</h3>
          <p className="flex items-center gap-2 text-[13px]"><StarRow value={avg} size="md" /><b>{avg.toFixed(1)}</b><span className="text-text-muted">({count})</span></p>
          {said.map((r) => <blockquote key={r.uid} dir="auto"><b>{r.name}</b>{r.comment}</blockquote>)}
        </section>
      )}

      {zoom && createPortal(
        <div className="bz-brief-zoom" role="dialog" aria-modal="true" aria-label="معاينة" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="معاينة مكبّرة" />
          <button type="button" aria-label="إغلاق المعاينة"><Icon name="close" size={20} /></button>
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ── للأستاذ: كتابة النبذة ── */
export function BriefEditorSheet({ type, id, title, open, onClose, onSaved }: {
  type: BriefType; id: string; title: string; open: boolean; onClose: () => void; onSaved?: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title="نبذة قبل الشراء" maxHeight="90vh">
      <BriefEditor type={type} id={id} title={title} onDone={() => { onSaved?.(); onClose(); }} />
    </BottomSheet>
  );
}

function BriefEditor({ type, id, title, onDone }: { type: BriefType; id: string; title: string; onDone: () => void }) {
  const [about, setAbout] = useState("");
  const [points, setPoints] = useState("");
  const [pages, setPages] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [state, setState] = useState<"load" | "ready" | "pages" | "save">("load");
  const [err, setErr] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    void getBrief(type, id).then((b) => {
      if (!alive) return;
      setAbout(b?.about ?? ""); setPoints((b?.points ?? []).join("\n"));
      setPages(b?.pages ? String(b.pages) : ""); setImages(b?.images ?? []);
      setState("ready");
    });
    return () => { alive = false; };
  }, [type, id]);

  async function pick(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setErr("");
    setState("pages");
    try {
      const out = [...images];
      for (const f of files) {
        const room = BRIEF_MAX.images - out.length;
        if (room <= 0) break;
        if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
          const r = await pdfFirstPages(f, Math.min(2, room));
          out.push(...r.images);
          setPages(String(r.pages));
        } else out.push(await imageToPage(f));
      }
      setImages(out);
    } catch { setErr("تعذّر قراءة الملفّ. جرّب صورة للصفحة الأولى بدله."); }
    setState("ready");
    if (file.current) file.current.value = "";
  }

  async function save() {
    setErr("");
    setState("save");
    try {
      await saveBrief(type, id, cleanBrief({ about, points: points.split("\n"), pages: Number(pages) || undefined, images }));
      toast.success("حُفظت النبذة. يراها التلميذ قبل الدفع.");
      onDone();
    } catch { setErr("تعذّر الحفظ. أعد المحاولة."); setState("ready"); }
  }

  if (state === "load") return <p className="py-10 text-center text-sm text-text-muted">جارٍ التحميل…</p>;
  return (
    <div className="bz-brief-edit">
      <p>هذا ما يراه التلميذ قبل أن يدفع ثمن «{title}». كلّما كان واضحاً زادت ثقته.</p>
      <label>
        <span>وصف قصير <i>{about.length}/{BRIEF_MAX.about}</i></span>
        <textarea rows={4} dir="auto" value={about} maxLength={BRIEF_MAX.about} onChange={(e) => setAbout(e.target.value)}
          placeholder={type === "room" ? "ماذا تراجعون في هذه الغرفة؟ كم حصّة في الأسبوع؟ لأيّ مستوى؟" : "ماذا يغطّي الملخّص؟ دروس أم تمارين محلولة؟"} />
      </label>
      <label>
        <span>ماذا يستفيد التلميذ؟ <i>نقطة في كلّ سطر، {BRIEF_MAX.points} على الأكثر</i></span>
        <textarea rows={5} dir="auto" value={points} onChange={(e) => setPoints(e.target.value)}
          placeholder={type === "room" ? "شرح الدوال الأسية من الصفر\nحلّ مواضيع بكالوريا سابقة\nتصحيح محاولات التلاميذ" : "كلّ القوانين في صفحة واحدة\n12 تمريناً محلولاً خطوة بخطوة"} />
      </label>
      {type === "library" && (
        <label>
          <span>عدد الصفحات</span>
          <input type="number" inputMode="numeric" min={1} max={2000} value={pages} onChange={(e) => setPages(e.target.value)} placeholder="24" />
        </label>
      )}
      <div>
        <span className="bz-brief-edit-t">{type === "library" ? "صفحات للمعاينة" : "صور من حصّة سابقة"} <i>{images.length}/{BRIEF_MAX.images}</i></span>
        <div className="bz-brief-shots">
          {images.map((src, i) => (
            <span key={i}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`معاينة ${i + 1}`} />
              <button type="button" aria-label={`احذف الصورة ${i + 1}`} onClick={() => setImages(images.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
            </span>
          ))}
          {images.length < BRIEF_MAX.images && (
            <button type="button" className="bz-brief-add" disabled={state === "pages"} onClick={() => file.current?.click()}>
              <Icon name="plus" size={18} />{state === "pages" ? "جارٍ التحضير…" : "أضف"}
            </button>
          )}
        </div>
        <input ref={file} type="file" hidden multiple accept={type === "library" ? "application/pdf,image/*" : "image/*"} onChange={(e) => void pick(e.target.files)} />
        {type === "library" && <small>اختر ملفّ PDF ونأخذ منه أوّل صفحتين فقط. الملفّ نفسه لا يُرفع ولا يراه أحد.</small>}
      </div>
      {err && <p role="alert" className="bz-code-err">{err}</p>}
      <button type="button" className="bz-buy-main" disabled={state !== "ready"} onClick={() => void save()}>{state === "save" ? "جارٍ الحفظ…" : "احفظ النبذة"}</button>
    </div>
  );
}
