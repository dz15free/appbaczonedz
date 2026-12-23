"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { authHeader } from "@/lib/firebase/auth-header";
import { copyText, saveFile } from "@/lib/save-image";
import { Glyph } from "@/features/rooms/qism/glyph";
import type { NotebookPage } from "@/features/rooms/qism/notebook";

const two = (n: number) => String(n).padStart(2, "0");
/** اسم الملفّ بالتاريخ والساعة: يُعثر عليه في الهاتف، ولا يغطّي حفظٌ على سابقه */
export function fileName(at: number, ext = "jpg"): string {
  const d = new Date(at);
  return `BacZone-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext}`;
}

export async function savePage(p: NotebookPage): Promise<void> {
  const r = await saveFile(p.img, fileName(p.at));
  /* داخل التطبيق يقول التطبيق نفسه أين حُفظت */
  if (r === "saved") toast.success("حُفظت الصورة في التنزيلات");
  else if (r === "old-app") toast.info("حدّث التطبيق من Google Play لحفظ الصور في هاتفك.");
  else if (r === "failed") toast.error("لم تُحفظ الصورة. أعد المحاولة.");
}

/* ── صفحة من الكرّاس: الصورة، ونصّها الذي يُنسخ ── */
export function BoardPage({ page, onClose, onChange, onNotes }: { page: NotebookPage; onClose: () => void; onNotes: (t: string) => void; onChange: (p: Pick<NotebookPage, "text" | "hand" | "auto">) => void }) {
  const [busy, setBusy] = useState(false);
  const old = page.text === undefined;
  /* صفحة نُسخت قبل هذه الميزة: لا نصّ محفوظ معها، فتُقرأ صورتها كلّها */
  const source = page.hand ?? (old ? page.img : null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);

  const readHand = async () => {
    if (!source || busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/ocr-math", { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeader()) }, body: JSON.stringify({ image: source, mode: "board" }) });
      const j = (await r.json()) as { text?: string; error?: string };
      if (!r.ok || !j.text) { toast.error(j.error ?? "لم نقرأ خطّ اليد. أعد المحاولة."); return; }
      onChange({ text: [page.text, j.text].filter(Boolean).join("\n"), hand: undefined, auto: true });
    } catch { toast.error("تعذّر الاتّصال. أعد المحاولة."); } finally { setBusy(false); }
  };
  const copy = async () => {
    if (await copyText(page.text ?? "")) toast.success("نُسخ النصّ. الصقه أينما تريد.");
    else toast.error("لم يُنسخ النصّ. حدّده بإصبعك ثمّ انسخه.");
  };

  return (
    <div className="q-nb-big" role="dialog" aria-modal="true" aria-label="صفحة من الكرّاس">
      <div className="q-nb-sheet">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={page.img} alt="صورة السبورة" />
        <div className="q-nb-text">
          {page.text
            ? <label><span>نصّ السبورة</span><textarea value={page.text} onChange={(e) => onChange({ text: e.target.value, hand: page.hand, auto: page.auto })} rows={Math.min(9, page.text.split("\n").length + 1)} /></label>
            : <p>{old ? "لا نصّ محفوظ مع هذه الصفحة. نقرأه من الصورة إن أردت." : source ? "الكتابة هنا بخطّ اليد. نقرأها لتصير نصّاً تنسخه." : "لا كتابة في هذه الصفحة. يمكنك حفظ الصورة."}</p>}
          {page.text && page.hand && <p>على السبورة أيضاً كتابة بخطّ اليد ليست في هذا النصّ.</p>}
          {page.auto && <p className="q-nb-warn">خطّ اليد قُرئ آليّاً، فراجعه مع الصورة. وخذ الآيات والأحاديث من المصحف والكتاب المدرسيّ.</p>}
        </div>
        <div className="q-nb-acts">
          {page.text && <button type="button" className="q-btn q-primary" onClick={() => void copy()}><Glyph name="note" />نسخ النصّ</button>}
          {page.text && <button type="button" className="q-btn" onClick={() => onNotes(page.text!)}><Glyph name="book" />إضافة إلى ملاحظاتي</button>}
          {source && <button type="button" className={`q-btn${page.text ? "" : " q-primary"}`} disabled={busy} onClick={() => void readHand()}><Glyph name="pen" />{busy ? "نقرأ الخطّ…" : "قراءة خطّ اليد"}</button>}
          <button type="button" className="q-btn q-soft" onClick={() => void savePage(page)}><Glyph name="save" />حفظ الصورة</button>
          <button type="button" className="q-btn" onClick={onClose}><Glyph name="x" />إغلاق</button>
        </div>
      </div>
    </div>
  );
}
