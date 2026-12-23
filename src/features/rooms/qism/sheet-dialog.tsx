"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { pdfOf } from "@/lib/pdf";
import { saveFile, type SaveResult } from "@/lib/save-image";
import { fileName } from "@/features/rooms/qism/board-page";
import { Glyph } from "@/features/rooms/qism/glyph";
import type { NotebookPage } from "@/features/rooms/qism/notebook";
import { A4_H, A4_W, drawSheets, type SheetInfo } from "@/features/rooms/qism/sheet";

const bytesOf = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
function base64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* ── ورقة الكرّاس كما ستُحفظ وتُطبع ── */
export function SheetDialog({ info, notes, pages, onClose }: { info: SheetInfo; notes: string; pages: NotebookPage[]; onClose: () => void }) {
  const [ink, setInk] = useState(true);
  const [sheets, setSheets] = useState<string[] | null>(null);
  const [bad, setBad] = useState(false);
  const [i, setI] = useState(0);
  const src = useRef({ info, notes, pages });

  useEffect(() => {
    let off = false;
    setSheets(null); setBad(false);
    drawSheets(src.current.info, src.current.notes, src.current.pages, ink)
      .then((s) => { if (!off) { setSheets(s); setI((k) => Math.min(k, s.length - 1)); } })
      .catch(() => { if (!off) setBad(true); });
    return () => { off = true; };
  }, [ink]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);

  const told = (r: SaveResult, what: string) => {
    if (r === "saved") toast.success(`${what} في التنزيلات`);
    else if (r === "old-app") toast.info("حدّث التطبيق من Google Play لحفظ الورقة في هاتفك.");
    else if (r === "failed") toast.error("لم تُحفظ الورقة. أعد المحاولة.");
  };
  const savePdf = async () => {
    if (!sheets) return;
    const pdf = pdfOf(sheets.map((s) => ({ jpeg: bytesOf(s), w: A4_W, h: A4_H })), `كرّاسي، ${info.room}`);
    told(await saveFile(`data:application/pdf;base64,${base64(pdf)}`, fileName(Date.now(), "pdf")), "ملفّ PDF");
  };
  const saveImg = async () => { if (sheets) told(await saveFile(sheets[i], fileName(Date.now(), "jpg")), "الصورة"); };

  const n = sheets?.length ?? 0;
  return (
    <div className="q-nb-big q-sheet" role="dialog" aria-modal="true" aria-label="ورقة الكرّاس">
      <div className="q-nb-sheet">
        <div className="q-sheet-top">
          <strong>ورقة الكرّاس</strong>
          {pages.length > 0 && (
            <div className="q-sheet-look" role="group" aria-label="شكل السبورة في الورقة">
              <button type="button" aria-pressed={ink} onClick={() => setInk(true)}>حبر على ورق</button>
              <button type="button" aria-pressed={!ink} onClick={() => setInk(false)}>ألوان السبورة</button>
            </div>
          )}
          <button type="button" className="q-x" aria-label="إغلاق" onClick={onClose}><Glyph name="x" /></button>
        </div>
        <div className="q-sheet-page">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {sheets ? <img src={sheets[i]} alt={`الورقة ${i + 1}`} /> : <p role="status">{bad ? "تعذّر تجهيز الورقة في هذا الجهاز." : "نجهّز الورقة…"}</p>}
        </div>
        {n > 1 && (
          <div className="q-sheet-nav">
            <button type="button" className="q-btn" disabled={i === 0} onClick={() => setI(i - 1)}>السابقة</button>
            <span>{i + 1} من {n}</span>
            <button type="button" className="q-btn" disabled={i === n - 1} onClick={() => setI(i + 1)}>التالية</button>
          </div>
        )}
        <div className="q-nb-acts">
          <button type="button" className="q-btn q-primary" disabled={!sheets} onClick={() => void savePdf()}><Glyph name="save" />{n > 1 ? "حفظ الأوراق PDF" : "حفظ PDF"}</button>
          <button type="button" className="q-btn q-soft" disabled={!sheets} onClick={() => void saveImg()}><Glyph name="image" />{n > 1 ? "حفظ هذه الورقة صورة" : "حفظ كصورة"}</button>
        </div>
      </div>
    </div>
  );
}
