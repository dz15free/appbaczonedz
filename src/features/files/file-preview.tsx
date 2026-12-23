"use client";

import "./file-preview.css";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { errorText } from "@/components/ui/toast";
import { getFullscreenHost } from "@/lib/fullscreen";
import { roomFileType } from "@/lib/room-file-types";
import { openDoc, type DocKind, type DocSource } from "@/features/rooms/doc-source";
import { fileLinks } from "@/features/rooms/room-file-client";
import { Glyph } from "@/features/rooms/qism/glyph";

/* عارض هادئ لملفّ مرفوع عندنا (مجموعة، ورقة تلميذ): صفحات تحت بعضها،
   بلا مغادرة الصفحة. عارض القسم (doc-view) لما يُعرض على الجميع. */

const kindOf = (name: string): DocKind | "video" | "audio" | null => {
  const t = roomFileType(name);
  return !t ? null : t.view !== "doc" ? t.view : t.ext === "docx" ? "docx" : null;
};

/** صفحة تُرسم حين تقترب من الشاشة: مئة صفحة لا تُرسم دفعة واحدة */
function Page({ doc, p, width }: { doc: DocSource; p: number; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(1.414);
  useEffect(() => { let off = false; doc.size(p).then((z) => { if (!off) setRatio(z.h / z.w); }).catch(() => {}); return () => { off = true; }; }, [doc, p]);
  useEffect(() => {
    const el = box.current;
    if (!el || !width) return;
    let off = false;
    const o = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      const w = doc.text ? width : Math.min(2400, width * Math.min(3, Math.max(2, window.devicePixelRatio || 1)));
      doc.draw(p, w).then((n) => { if (!off) el.replaceChildren(n); }).catch(() => {});
    }, { root: el.closest(".bz-fp-body"), rootMargin: "800px 0px" });
    o.observe(el);
    return () => { off = true; o.disconnect(); };
  }, [doc, p, width]);
  return <div className="bz-fp-page" ref={box} role="img" aria-label={`الصفحة ${p}`} style={{ width, height: width * ratio }} />;
}

export function FilePreview({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const kind = kindOf(name);
  const [link, setLink] = useState<{ url: string; download: string } | null>(null);
  const [doc, setDoc] = useState<DocSource | null>(null);
  const [bad, setBad] = useState("");
  const [again, setAgain] = useState(0);
  const [width, setWidth] = useState(0);
  const body = useRef<HTMLDivElement>(null), shut = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let off = false, got: DocSource | null = null;
    setLink(null); setDoc(null); setBad("");
    (async () => {
      const l = await fileLinks(id);
      if (off) return;
      setLink(l);
      if (!kind || kind === "video" || kind === "audio") return;
      const d = await openDoc(kind, l.url).catch(() => { throw new Error("لم يُعرض الملفّ هنا. نزّله لتفتحه في جهازك."); });
      if (off) d.close(); else { got = d; setDoc(d); }
    })().catch((e) => { if (!off) setBad(errorText(e, "لم يُفتح الملفّ.")); });
    return () => { off = true; got?.close(); };
  }, [id, kind, again]);

  useEffect(() => {
    const el = body.current!, was = document.activeElement as HTMLElement | null;
    const read = () => setWidth(Math.min(1000, el.clientWidth - 24));
    const o = new ResizeObserver(read);
    o.observe(el); read();
    shut.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", key, true);
    return () => { o.disconnect(); window.removeEventListener("keydown", key, true); was?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div className="bz-fp" role="dialog" aria-modal="true" aria-label={name} dir="rtl">
      <header>
        <button ref={shut} type="button" className="bz-fp-b" onClick={onClose} aria-label="إغلاق الملفّ"><Glyph name="x" /></button>
        <strong><bdi>{name}</bdi></strong>
        {link && <a className="bz-fp-b" href={link.download} download={name} target="_blank" rel="noopener noreferrer" aria-label="تنزيل الملفّ"><Glyph name="save" size={19} /><span>تنزيل</span></a>}
      </header>
      <div className="bz-fp-body" ref={body}>
        {bad ? <div className="bz-fp-msg" role="alert"><p>{bad}</p><button type="button" className="bz-fp-b" onClick={() => setAgain((n) => n + 1)}>إعادة المحاولة</button></div>
          : link && kind === "video" ? <video src={link.url} controls playsInline preload="metadata" />
          : link && kind === "audio" ? <audio src={link.url} controls preload="metadata" />
          : link && !kind ? <div className="bz-fp-msg"><p>هذا النوع من الملفّات يُفتح في جهازك بعد تنزيله.</p></div>
          : doc ? Array.from({ length: doc.pages }, (_, i) => <Page key={i} doc={doc} p={i + 1} width={width} />)
          : <div className="bz-fp-msg"><i /><p>نفتح الملفّ…</p></div>}
      </div>
    </div>,
    getFullscreenHost(),
  );
}
