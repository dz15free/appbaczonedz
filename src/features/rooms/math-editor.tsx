"use client";

import { useState } from "react";
import { MATH_GROUPS, MathText, hasMath, insertAtCursor, mathDir } from "@/features/rooms/use-katex";

/* ════════════════════════════════════════════════════════════
   محرّر نصّ بمعادلات — التحدّي في الغرفة (السؤال والحلّ)

   • اللصق: ما يُنسخ من صفحة معادلاتها منسّقة (ChatGPT، ويكيبيديا، درس
     بـ KaTeX أو MathML) يصل في الحافظة HTML فيه مصدر LaTeX؛ نأخذه ونضعه
     بين $…$ بدل نسخة الحروف المبعثرة. وLaTeX المجرّد يُكتشف عند العرض.
   • الاتّجاه: من اليمين متى كان في النصّ حرف عربيّ، ولو بدأ بمعادلة.
   • المعاينة تحت الحقل مباشرة، متى كان في النصّ معادلة.
════════════════════════════════════════════════════════════ */

const BLOCK = new Set(["P", "DIV", "LI", "TR", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE"]);

function texOf(math: Element): string | null {
  const ann = math.querySelector('annotation[encoding="application/x-tex"], annotation[encoding="TeX"]');
  const tex = (ann?.textContent || math.getAttribute("alttext") || "").trim();
  if (!tex) return null;
  /* ويكيبيديا تلفّ كلّ معادلة بـ {\displaystyle …} */
  const m = tex.match(/^\{\\displaystyle\s*([\s\S]*)\}$/);
  return (m ? m[1] : tex).replace(/\\displaystyle\s*/g, "").trim();
}

/** HTML الحافظة ← نصّ بمعادلات $…$، أو null إن لم يكن فيه معادلات منسّقة */
export function clipboardMathToText(html: string): string | null {
  if (!/<math|katex|mwe-math|application\/x-tex/i.test(html)) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const maths = [...doc.querySelectorAll("math")];
  if (!maths.length) return null;
  let found = false;
  for (const math of maths) {
    const tex = texOf(math);
    const display = math.getAttribute("display") === "block" || !!math.closest(".katex-display");
    /* الحاوية كلّها تُستبدل: فيها نسخة مرئية من المعادلة ستتكرّر وإلّا */
    const box = math.closest(".katex-display, .katex, .mwe-math-element, mjx-container") ?? math;
    const text = tex ? (display ? `$$${tex}$$` : `$${tex}$`) : (math.textContent ?? "");
    if (tex) found = true;
    box.replaceWith(doc.createTextNode(text));
  }
  if (!found) return null;
  doc.querySelectorAll("br").forEach((b) => b.replaceWith(doc.createTextNode("\n")));
  doc.querySelectorAll("script, style").forEach((el) => el.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    if (BLOCK.has(el.tagName)) el.append(doc.createTextNode("\n"));
  });
  return (doc.body.textContent ?? "").replace(/ /g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export function MathEditor({
  value, onChange, taRef, placeholder, rows = 5, autoFocus, previewLabel = "معاينة",
}: {
  value: string;
  onChange: (v: string) => void;
  taRef: React.RefObject<HTMLTextAreaElement | null>;
  placeholder?: string;
  rows?: number;
  autoFocus?: boolean;
  previewLabel?: string;
}) {
  const [group, setGroup] = useState(MATH_GROUPS[0].id);
  const items = MATH_GROUPS.find((g) => g.id === group)?.items ?? [];

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData("text/html");
    if (!html) return;
    const text = clipboardMathToText(html);
    if (!text) return;
    e.preventDefault();
    insertAtCursor(e.currentTarget, { insert: text }, onChange);
  }

  return (
    <div className="bz-matheditor">
      <textarea
        ref={taRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onPaste={onPaste}
        placeholder={placeholder}
        rows={rows}
        dir={mathDir(value)}
        autoFocus={autoFocus}
        spellCheck={false}
        className="mt-1.5 w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary"
      />

      {/* مجموعات الرموز */}
      <div className="mt-2 rounded-xl border border-border bg-background/60 p-1.5">
        <div role="tablist" className="bz-math-tabs flex gap-1 overflow-x-auto pb-1">
          {MATH_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              onClick={() => setGroup(g.id)}
              className={`shrink-0 rounded-lg px-3 py-2 text-[13px] font-bold transition ${
                group === g.id ? "bg-[var(--bz-blue)] text-white" : "text-text-muted hover:bg-primary/10 hover:text-primary"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="mt-1 flex flex-wrap gap-1" dir="ltr">
          {items.map((sn) => (
            <button
              key={sn.label}
              type="button"
              /* لا يأخذ التركيز من الحقل: المؤشّر يبقى حيث كان */
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { if (taRef.current) insertAtCursor(taRef.current, sn, onChange); }}
              title={sn.title ?? sn.insert.slice(1, -1)}
              className="grid h-10 min-w-10 place-items-center rounded-lg bg-border px-2 text-[14.5px] font-bold text-text-primary transition hover:bg-primary/10 hover:text-primary active:scale-90"
            >
              {sn.label}
            </button>
          ))}
        </div>
      </div>

      {hasMath(value) && (
        <div className="mt-2 rounded-xl border border-border bg-background p-3">
          <p className="mb-1 text-[13px] font-bold text-text-muted">{previewLabel}</p>
          <MathText text={value} className="text-sm leading-relaxed text-text-primary" />
        </div>
      )}
    </div>
  );
}
