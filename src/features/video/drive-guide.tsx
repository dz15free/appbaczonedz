"use client";

import "./drive-guide.css";
import { useEffect, useRef, useState } from "react";
import { checkDriveLink, driveIdOf } from "@/features/rooms/room-file-client";

/* ════════════════════════════════════════════════════════════
   فيديو من Google Drive: الشرح ومكان اللصق في مكان واحد

   الفيديو لا يُرفع إلى تخزيننا (ROOM_VIDEO_UPLOAD في room-file-types.ts)،
   فهذا طريقه. الخطأ الشائع رابطٌ لم يُفتح للجميع: يراه الأستاذ لأنّه
   صاحبه، ولا يراه التلاميذ. لذلك نفحص الرابط قبل إضافته.
   ════════════════════════════════════════════════════════════ */

export function DriveMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 87.3 78" className={className} aria-hidden="true">
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5A9 9 0 0 0 0 53h27.5z" fill="#00ac47" />
      <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z" fill="#ea4335" />
      <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  );
}

const PRIVATE = "هذا الرابط لك وحدك، ولن يفتح عند التلاميذ. ارجع إلى الخطوة 2 واختر «أيّ شخص لديه الرابط»، ثمّ أعد المحاولة.";
const MISSING = "لم نجد هذا الملفّ في Drive. انسخ الرابط من جديد: قد يكون ناقصاً.";

export function DriveGuide({ onAdd, cta, busyText, note, name: suggested = "", askName = false, onClose }: {
  onAdd: (d: { url: string; driveId: string; name: string }) => void | Promise<void>;
  cta: string; busyText: string;
  /** لماذا فُتح الشرح (اختار فيديو من جهازه مثلاً) */
  note?: string;
  name?: string; askName?: boolean; onClose?: () => void;
}) {
  const [link, setLink] = useState("");
  const [name, setName] = useState(suggested);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const off = useRef(false);
  useEffect(() => { off.current = false; return () => { off.current = true; }; }, []);

  async function add() {
    if (busy) return;
    const url = link.trim(), driveId = driveIdOf(url);
    if (!url) { setErr("ألصق رابط الفيديو أوّلاً."); return; }
    if (!driveId) { setErr("هذا ليس رابط ملفّ من Google Drive. افتح الفيديو في Drive، ثمّ «مشاركة» و«نسخ الرابط»."); return; }
    setErr(""); setBusy(true);
    const seen = await checkDriveLink(driveId);
    if (off.current) return;
    if (seen.state === "private" || seen.state === "missing") { setErr(seen.state === "private" ? PRIVATE : MISSING); setBusy(false); return; }
    /* الامتداد من Drive نفسه: منه تعرف القائمة أنّه فيديو (أو PDF) وإن سمّاه صاحبه «حلّ التمرين» */
    const ext = /\.[a-z0-9]{2,5}$/i.exec(seen.name ?? "")?.[0] ?? ".mp4";
    const said = (name.trim() || seen.name || "فيديو الدرس").slice(0, 130);
    try { await onAdd({ url, driveId, name: askName ? (/\.[a-z0-9]{2,5}$/i.test(said) ? said : said + ext) : said.replace(/\.[a-z0-9]{2,5}$/i, "") }); }
    catch (e) { if (!off.current) setErr((e as Error).message || "لم يُضف الفيديو. أعد المحاولة."); }
    if (!off.current) setBusy(false);
  }

  return (
    <section className="bz-dg" aria-labelledby="bz-dg-h">
      <header>
        <DriveMark className="bz-dg-mark" />
        <h3 id="bz-dg-h">أضف فيديو من Google Drive</h3>
        {onClose && <button type="button" className="bz-dg-x" onClick={onClose}>رجوع</button>}
        <p>{note ?? "ارفع الفيديو في Drive، اجعله عامّاً، ثمّ ألصق رابطه هنا."}</p>
      </header>

      <ol>
        <li>
          <b>ارفع الفيديو</b>
          <span>في Google Drive اضغط «جديد» ثمّ «تحميل ملفّ»، واختر الفيديو من جهازك.</span>
          <a className="bz-dg-ui bz-dg-go" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer">افتح Google Drive</a>
        </li>
        <li>
          <b>اجعله عامّاً (Public)</b>
          <span>اضغط ⋮ بجانب الفيديو ثمّ «مشاركة». تحت «الوصول العام» اختر:</span>
          <em className="bz-dg-ui">أيّ شخص لديه الرابط</em>
        </li>
        <li>
          <b>انسخ الرابط</b>
          <span>من النافذة نفسها اضغط:</span>
          <em className="bz-dg-ui">نسخ الرابط</em>
        </li>
      </ol>

      <form onSubmit={(e) => { e.preventDefault(); void add(); }}>
        {askName && (
          <label className="bz-dg-name">
            <span>اسم الفيديو عند التلاميذ</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={140} placeholder="مثال: حلّ التمرين الأوّل" />
          </label>
        )}
        <label>
          <span>رابط الفيديو</span>
          <input value={link} onChange={(e) => { setLink(e.target.value); setErr(""); }} onFocus={(e) => e.target.select()} dir="ltr" inputMode="url" autoComplete="off"
            placeholder="https://drive.google.com/…" aria-invalid={err ? true : undefined} aria-describedby={err ? "bz-dg-err" : undefined} />
        </label>
        <button type="submit" disabled={busy}>{busy ? busyText : cta}</button>
        {err && <p id="bz-dg-err" className="bz-dg-err" role="alert">{err}</p>}
      </form>

      <p className="bz-dg-tip">
        فيديو Drive يشغّله كلّ تلميذ بنفسه. ليبدأ عند الجميع في اللحظة نفسها، ضعه في YouTube «غير مدرج» وافتحه من «الفيديو».
        والفيديو الجديد في Drive قد يحتاج بضع دقائق قبل أن يفتح.
      </p>
    </section>
  );
}
