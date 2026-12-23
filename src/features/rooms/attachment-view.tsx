"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
/* 🐛 كان `document.body` ثابتاً — وهو غير مرئي داخل ملء الشاشة
   الحقيقي: العنصر الممتلئ في الطبقة العليا، وكل ما ليس داخله لا
   يُرسم. `getFullscreenHost` تُعيد الطبقة الصحيحة في الحالتين. */
import { getFullscreenHost } from "@/lib/fullscreen";
import { Icon } from "@/components/ui/icon";
import { errorText } from "@/components/ui/toast";
import type { ChallengeAttachment } from "@/features/rooms/challenge";
import { fileLinks, uploadIdOf } from "@/features/rooms/room-file-client";

const FilePreview = dynamic(() => import("@/features/files/file-preview").then((m) => m.FilePreview), { ssr: false });

/* ════════════════════════════════════════════════════════════
   عارض مرفقات التحدّي

   الصورة **معاينة مضبوطة** لا صورة خام: صورة هاتف حديث 4000 بكسل عرضاً
   داخل بطاقة تكسر التخطيط وتُبطئ الصفحة. نحدّ الارتفاع ونملأ العرض،
   والضغط يفتحها بحجمها الكامل.

   والمستند **لا يُحمَّل داخل البطاقة**: عارض PDF في مساحة صغيرة على
   الهاتف عبء بلا فائدة — بطاقة واضحة تفتحه في تبويب أنفع.
════════════════════════════════════════════════════════════ */

/** رابط الفتح في تبويب: صيغة العرض لا صيغة المصغّرة */
function openUrl(u: string): string {
  const m = u.startsWith("https://drive.google.com/") ? u.match(/[?&]id=([^&]+)/) : null;
  return m ? `https://drive.google.com/file/d/${m[1]}/view` : u;
}

export function AttachmentView({
  att, compact = false,
}: {
  att: ChallengeAttachment;
  /** داخل قائمة الأستاذ: ارتفاع أقلّ حتى تبقى الحلول قابلة للمسح بالعين */
  compact?: boolean;
}) {
  const [zoom, setZoom] = useState(false);
  /* المرفوع عندنا (`bz:<id>`): رابطه مؤقّت، ويعطيه الخادم لمن له الحقّ.
     القديم: رابط Drive كما هو */
  const id = uploadIdOf(att.url);
  const [src, setSrc] = useState(id ? "" : att.url);
  const [bad, setBad] = useState("");
  const [again, setAgain] = useState(0);
  useEffect(() => {
    setBad("");
    if (!id) { setSrc(att.url); return; }
    let off = false;
    setSrc("");
    fileLinks(id).then((l) => { if (!off) setSrc(l.url); }).catch((e) => { if (!off) setBad(errorText(e, "لم يُفتح الملفّ.")); });
    return () => { off = true; };
  }, [id, att.url, again]);

  // Escape يغلق — أسرع من البحث عن زرّ الإغلاق
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(false); };
    window.addEventListener("keydown", onKey);
    // نمنع تمرير الصفحة خلف الصورة المكبّرة
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [zoom]);

  if (bad || !src) {
    return (
      <button type="button" className="bz-att-file w-full text-start" disabled={!bad} onClick={() => setAgain((n) => n + 1)}>
        <span className="bz-att-file-icon"><Icon name={att.kind === "image" ? "image" : "file"} size={16} /></span>
        <span className="min-w-0 flex-1" role={bad ? "alert" : undefined}>
          <span className="block truncate text-[12.5px] font-bold">{att.name}</span>
          <span className="block text-[12px] text-[var(--bz-ink-3)]">{bad ? `${bad} اضغط لإعادة المحاولة.` : "نفتح الملفّ…"}</span>
        </span>
      </button>
    );
  }

  if (att.kind !== "image" && id) return (
    <>
      <button type="button" className="bz-att-file w-full text-start" onClick={() => setZoom(true)}>
        <span className="bz-att-file-icon"><Icon name="file" size={16} /></span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-[12.5px] font-bold">{att.name}</span>
          <span className="block text-[12px] text-[var(--bz-ink-3)]">اضغط لفتح الملفّ</span>
        </span>
      </button>
      {zoom && <FilePreview id={id} name={att.name} onClose={() => setZoom(false)} />}
    </>
  );
  if (att.kind !== "image") {
    return (
      <a href={openUrl(src)} target="_blank" rel="noreferrer" className="bz-att-file">
        <span className="bz-att-file-icon"><Icon name="file" size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-bold">{att.name}</span>
          <span className="block text-[10.5px] text-[var(--bz-ink-3)]">اضغط للفتح في تبويب جديد</span>
        </span>
        <Icon name="download" size={14} className="shrink-0 text-[var(--bz-ink-3)]" />
      </a>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setZoom(true)}
        className={`bz-att-img ${compact ? "is-compact" : ""}`}
        aria-label={`تكبير ${att.name}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={att.name} loading="lazy"
          onError={(e) => { if (id) setBad("لم تظهر الصورة."); else e.currentTarget.style.display = "none"; }} />
        <span className="bz-att-zoom"><Icon name="expand" size={13} /> تكبير</span>
      </button>

      {zoom && typeof document !== "undefined" && createPortal(
        <div className="bz-att-lightbox" onClick={() => setZoom(false)} role="dialog" aria-modal="true">
          <button className="bz-att-close" onClick={() => setZoom(false)} aria-label="إغلاق">
            <Icon name="close" size={18} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={att.name} onClick={(e) => e.stopPropagation()} />
          <a href={openUrl(src)} target="_blank" rel="noreferrer" className="bz-att-open"
            onClick={(e) => e.stopPropagation()}>
            فتح الأصل
          </a>
        </div>,
        getFullscreenHost(),
      )}
    </>
  );
}
