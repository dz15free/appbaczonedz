"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { getFullscreenHost } from "@/lib/fullscreen";
import { createPortal } from "react-dom";
import { useBoss } from "@/features/rooms/use-room-roles";

/* تلميحات أوّل مرّة: تشير إلى العنصر نفسه في مكانه، أيّاً كان الجهاز.
   ما ليس ظاهراً على هذه الشاشة يُتخطّى. */

export interface Tip { at: string; title: string; text: string }

export const TIPS: Record<"host" | "guest" | "peers", Tip[]> = {
  host: [
    { at: "tray", title: "أدوات الكتابة", text: "اختر لون الطباشير واكتب بيدك أو بالفأرة. الممحاة والمسطرة والمدوّر بجانبها." },
    { at: "kit", title: "حقيبة المادّة", text: "جدول تغيّرات، منحنى، دارة، خطّ زمني... تضغط على الرسم فيظهر جاهزاً في السبورة." },
    { at: "steps", title: "مراحل الحصّة", text: "اضغط على «شرح» أو «تمرين» حين تبدأه: تظهر ساعة بالوقت الباقي، عندك وعند التلاميذ." },
    { at: "desks", title: "تلاميذك أمامك", text: "اليد الصفراء تعني أنّ التلميذ يريد الكلام. اضغط عليه لتعطيه الكلمة." },
    { at: "pulse", title: "هل فهم الجميع؟", text: "الأزرق للذين فهموا، والأصفر للذين يريدون إعادة الشرح. تعرف متى تعيد الشرح دون أن تسأل." },
    { at: "tools", title: "أدوات الحصّة", text: "فيديو، ملفّات، شاشتك، تمرين مباشر، استطلاع، مؤقّت، وامتحان تجريبي بمواضيع 2008–2026." },
    { at: "halqa", title: "الجلسة في الأخير", text: "تجلسون في حلقة وتتكلّمون بالدور: أسئلة، نقاش، أو نصائح." },
  ],
  guest: [
    { at: "hand", title: "تريد الكلام؟", text: "ارفع يدك. حين يعطيك الأستاذ الكلمة يصبح الميكروفون متاحاً لك." },
    { at: "stuck", title: "ما فهمتش نقطة؟", text: "يظهر اسمك عند الأستاذ فيعيد الشرح. اضغط «فهمت» حين تتّضح الفكرة." },
    { at: "rewind", title: "فاتك شيء؟", text: "يُعاد ما كُتب على السبورة أمامك كأنّه فيديو، عندك أنت فقط، والصوت يبقى مباشراً." },
    { at: "wall", title: "الكتابة صغيرة؟", text: "على الهاتف: ضغطتان على السبورة تكبّران المكان الذي تضغط عليه. أو أدر الهاتف لتملأ الشاشة." },
    { at: "mates", title: "من معك في القسم", text: "زملاؤك الحاضرون، ومن رفع يده، ومن يتكلّم الآن. اضغط لترى الجميع." },
    { at: "copy", title: "كرّاسك", text: "ضغطة واحدة تنسخ السبورة إلى كرّاسك، ومنه تحفظ ورقتك PDF أو صورة." },
  ],
  peers: [
    { at: "tray", title: "أدوات الكتابة", text: "اختر لوناً واكتب بيدك أو بالفأرة. والرسوم الجاهزة في الحقيبة." },
    { at: "desks", title: "أنت تعطي الإذن", text: "اضغط على زميلك لتعطيه الكلمة أو تسمح له بالكتابة. ولفتحهما للجميع: «الأدوات» ثمّ «الحاضرون»." },
    { at: "hand", title: "تريد الكلام أو الكتابة؟", text: "ارفع يدك، وصاحب الغرفة يعطيك الإذن." },
    { at: "stuck", title: "ما فهمتش نقطة؟", text: "يظهر اسمك عند صاحب الغرفة فيعيد الشرح. اضغط «فهمت» حين تتّضح الفكرة." },
    { at: "pulse", title: "هل فهمنا كلّنا؟", text: "سؤال سريع قبل الانتقال إلى النقطة التالية." },
    { at: "halqa", title: "الشرح بالدور", text: "تجلسون في حلقة، وكلّ واحد يشرح ما فهمه في وقته." },
  ],
};

const seenKey = (k: string) => `bz-qism-tips-${k}`;

export function useTips(kind: keyof typeof TIPS, ready: boolean) {
  const [i, setI] = useState(-1);
  useEffect(() => {
    if (!ready) return;
    let seen = true;
    try { seen = localStorage.getItem(seenKey(kind)) === "1"; } catch { /* بلا تخزين: لا تلميحات تتكرّر كلّ مرّة */ }
    if (seen) return;
    const t = window.setTimeout(() => setI(0), 1400);
    return () => window.clearTimeout(t);
  }, [kind, ready]);
  const stop = useCallback(() => {
    setI(-1);
    try { localStorage.setItem(seenKey(kind), "1"); } catch { /* لا بأس */ }
  }, [kind]);
  return { i, setI, stop, start: () => setI(0) };
}

const visible = (at: string): DOMRect | null => {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${at}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) return r;
  }
  return null;
};

export function Tips({ kind, i, onGo, onStop }: { kind: keyof typeof TIPS; i: number; onGo: (i: number) => void; onStop: () => void }) {
  const list = TIPS[kind], boss = useBoss();
  const tip = list[i];
  const [box, setBox] = useState<DOMRect | null>(null);

  useLayoutEffect(() => {
    if (!tip) return;
    const place = () => {
      const r = visible(tip.at);
      if (r) { setBox(r); return; }
      const next = list.findIndex((t, k) => k > i && visible(t.at));
      if (next < 0) onStop(); else onGo(next);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [tip, i, list, onGo, onStop]);

  if (!tip || !box) return null;
  const W = Math.min(310, innerWidth - 24);
  const cx = box.left + box.width / 2;
  const left = Math.min(innerWidth - W - 12, Math.max(12, cx - W / 2));
  const below = box.top < 230;
  const last = !list.some((t, k) => k > i && visible(t.at));
  return createPortal(
    <>
      <div className="q-tip-ring" style={{ left: box.left - 5, top: box.top - 5, width: box.width + 10, height: box.height + 10 }} aria-hidden="true" />
      <div
        className="q-tip"
        role="dialog"
        aria-label={tip.title}
        style={{ width: W, left, ...(below ? { top: box.bottom + 16 } : { bottom: innerHeight - box.top + 16 }) }}
      >
        <i aria-hidden="true" style={{ left: Math.min(W - 34, Math.max(14, cx - left - 10)), ...(below ? { top: -8 } : { bottom: -8 }) }} />
        <strong>{tip.title}</strong>
        <p>{tip.text.replaceAll("الأستاذ", boss)}</p>
        <div>
          <button type="button" className="q-tip-skip" onClick={onStop}>تخطّي</button>
          <button type="button" className="q-tip-ok" onClick={() => (last ? onStop() : onGo(i + 1))}>{last ? "ابدأ" : "التالي"}</button>
        </div>
      </div>
    </>,
    getFullscreenHost() ?? document.body,
  );
}
