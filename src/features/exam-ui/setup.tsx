"use client";

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMinus, faPlus } from "@fortawesome/free-solid-svg-icons";
import { durationText } from "@/features/exam-ui/parts";

export function PickDuration({ official, value, onChange }: { official: number; value: number; onChange: (v: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const set = (v: number) => { setTyped(null); onChange(Math.max(5, Math.min(600, v))); };
  const quick = [...new Set([official, 60, 90, 120])].filter((m) => m <= official || m === 60);
  return (
    <>
      <div className="ex-chips" role="group" aria-label="مدّة الامتحان">
        {quick.map((m) => <button key={m} type="button" aria-pressed={value === m} onClick={() => set(m)}>{m === official ? `الرسمية: ${durationText(m)}` : durationText(m)}</button>)}
      </div>
      <div className="ex-dur">
        <button type="button" className="ex-btn" onClick={() => set(value - 5)} disabled={value <= 5} aria-label="أنقص خمس دقائق"><FontAwesomeIcon icon={faMinus} /></button>
        <label>
          <input inputMode="numeric" aria-label="المدّة بالدقائق" value={typed ?? String(value)}
            onChange={(e) => { const t = toLatin(e.target.value).replace(/\D/g, "").slice(0, 3); setTyped(t); if (Number(t) >= 1) onChange(Math.min(600, Number(t))); }} onBlur={() => setTyped(null)} />
          <span>دقيقة</span>
        </label>
        <button type="button" className="ex-btn" onClick={() => set(value + 5)} disabled={value >= 600} aria-label="زد خمس دقائق"><FontAwesomeIcon icon={faPlus} /></button>
      </div>
    </>
  );
}

/** لوحات المفاتيح العربية تكتب ٠-٩ والفاصلة العربية */
export const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[٫،,]/g, ".");
