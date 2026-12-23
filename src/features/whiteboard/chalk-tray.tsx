"use client";

import { useEffect, useRef, useState } from "react";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";
import { toChalk } from "@/features/whiteboard/night";

/* ════════════════════════════════════════════════════════════
   حافّة الطباشير — أدوات السبورة الليلية

   الحافّة صفٌّ حقيقيّ تحت السبورة لا شريط يطفو فوقها: لا يُحجب سطر
   كُتب أسفل اللوح. والظاهر دائماً ما يحتاجه الأستاذ كلّ دقيقة
   (الطباشير، الممحاة، المسطرة، المدوّر، الألواح)، والباقي في «المزيد».
   ════════════════════════════════════════════════════════════ */

type ToolId = "pen" | "highlighter" | "line" | "arrow" | "rect" | "ellipse" | "text" | "note" | "arc" | "angle" | "eraser" | "select";

const CHALK_NAMES: Record<string, string> = {
  "#111827": "طباشير أبيض", "#f59e0b": "طباشير أصفر", "#2563eb": "طباشير أزرق",
  "#ef4444": "طباشير أحمر", "#16a34a": "طباشير بنّي", "#8b5cf6": "طباشير بنفسجي",
};
const MAIN = ["#111827", "#f59e0b", "#2563eb", "#ef4444"];

const MORE: { id: ToolId; label: string; glyph: GlyphName }[] = [
  { id: "arrow", label: "سهم", glyph: "arrow" },
  { id: "rect", label: "إطار", glyph: "rect" },
  { id: "ellipse", label: "دائرة", glyph: "circle" },
  { id: "angle", label: "منقلة", glyph: "angle" },
  { id: "highlighter", label: "تظليل", glyph: "marker" },
  { id: "note", label: "بطاقة", glyph: "note" },
];

/** زرّ خاصّ بمادّة الغرفة */
export interface TrayQuick { id: string; label: string; glyph: GlyphName; on?: boolean; run: () => void }

export interface ChalkTrayProps {
  quick?: TrayQuick[];
  tool: string | null;
  onTool: (t: ToolId) => void;
  colors: string[];
  color: string;
  onColor: (c: string) => void;
  size: number;
  sizes: number[];
  onSize: (s: number) => void;
  textSizes: number[];
  textSize: number;
  onTextSize: (s: number) => void;
  symbolsOpen: boolean;
  onSymbols: () => void;
  smart: boolean;
  onSmart: () => void;
  grid: boolean;
  onGrid: () => void;
  onUndo: () => void;
  onRedo: () => void;
  /** تنظيف اللوح أو الألواح كلّها. غائب لمن ليس له ذلك */
  onClear?: (all: boolean) => void;
  page: number;
  pages: number;
  onPage: (n: number) => void;
  onAddPage: () => void;
  kitOpen?: boolean;
  onToggleKit?: () => void;
  zoomed: boolean;
  onZoom: () => void;
  tall: boolean;
}

export function ChalkTray(p: ChalkTrayProps) {
  const [more, setMore] = useState(false), [wipe, setWipe] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!more && !wipe) return;
    const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setMore(false); setWipe(false); } };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setMore(false); setWipe(false); } };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [more, wipe]);

  const writing = p.tool === "pen" || p.tool === "line" || p.tool === "arrow" || p.tool === "rect" || p.tool === "ellipse" || p.tool === "arc" || p.tool === "angle" || p.tool === "text" || p.tool === "highlighter";
  const main = p.colors.filter((c) => MAIN.includes(c)).sort((a, b) => MAIN.indexOf(a) - MAIN.indexOf(b));
  const extra = p.colors.filter((c) => !MAIN.includes(c));

  const Tool = ({ id, label, glyph, big }: { id: ToolId; label: string; glyph: GlyphName; big?: boolean }) => (
    <button type="button" className={`bz-tr-btn${big ? " bz-tr-big" : ""}`} aria-pressed={p.tool === id} onClick={() => p.onTool(id)}>
      <Glyph name={glyph} /><span>{label}</span>
    </button>
  );

  const Chalk = ({ c }: { c: string }) => (
    <button
      type="button"
      className="bz-chalk"
      aria-label={CHALK_NAMES[c] ?? "طباشير"}
      aria-pressed={p.color === c && writing}
      onClick={() => p.onColor(c)}
    >
      <i style={{ background: toChalk(c) }} />
    </button>
  );

  return (
    <div className="bz-tray" role="toolbar" aria-label="حافّة الطباشير" ref={box} data-tour="tray">
      <div className="bz-tray-row">
        {main.map((c) => <Chalk key={c} c={c} />)}
        <button type="button" className="bz-duster" aria-label="الممحاة" aria-pressed={p.tool === "eraser"} onClick={() => p.onTool("eraser")}><i /></button>
        <i className="bz-tr-sep" aria-hidden="true" />
        {p.quick?.map((q) => (
          <button key={q.id} type="button" className="bz-tr-btn bz-tr-q" aria-pressed={!!q.on} onClick={q.run} data-tour={q.id === "eq" ? "eq" : undefined}>
            {q.glyph === "fx" ? <b className="bz-tr-fx" dir="ltr">f(x)</b> : <Glyph name={q.glyph} />}<span>{q.label}</span>
          </button>
        ))}
        <Tool big id="line" label="مسطرة" glyph="ruler" />
        <Tool big id="arc" label="مدوّر" glyph="compass" />
        <Tool id="text" label="كتابة" glyph="text" />
        <Tool id="select" label="اختيار" glyph="pointer" />
        <button type="button" className="bz-tr-btn" onClick={p.onUndo} aria-label="تراجع"><Glyph name="undo" /></button>
        {p.onClear && (
          <button type="button" className="bz-tr-btn bz-tr-wipe" aria-label="تنظيف السبورة" title="تنظيف السبورة" aria-expanded={wipe} onClick={() => { setMore(false); setWipe((o) => !o); }}><Glyph name="broom" /><span>تنظيف</span></button>
        )}
        <button type="button" className="bz-tr-btn" aria-expanded={more} onClick={() => { setWipe(false); setMore((o) => !o); }}><Glyph name="more" /><span>المزيد</span></button>
        {p.onToggleKit && (
          <button type="button" className="bz-tr-btn bz-tr-kit" aria-pressed={!!p.kitOpen} onClick={p.onToggleKit} data-tour="kit">
            <Glyph name="bag" /><span>الحقيبة</span>
          </button>
        )}
        <span className="bz-tr-gap" />
        {p.tall && (
          <button type="button" className="bz-tr-btn" onClick={p.onZoom} aria-label={p.zoomed ? "السبورة كاملة" : "كبّر السبورة"}>
            <Glyph name="full" />
          </button>
        )}
        <div className="bz-tr-pages" role="group" aria-label="الألواح">
          {Array.from({ length: p.pages }, (_, i) => (
            <button key={i} type="button" aria-label={`اللوح ${i + 1}`} aria-current={i === p.page || undefined} onClick={() => p.onPage(i)}><i>{i + 1}</i></button>
          ))}
          <button type="button" aria-label="لوح جديد" onClick={p.onAddPage}><Glyph name="plus" /></button>
        </div>
      </div>

      {wipe && p.onClear && (
        <div className="bz-tray-more bz-wipe" role="dialog" aria-label="تنظيف السبورة">
          <b>تنظيف السبورة</b>
          <p>يُمسح المكتوب عند الجميع. زرّ «تراجع» يُرجعه.</p>
          <button type="button" className="bz-tm-clear" onClick={() => { setWipe(false); p.onClear!(p.pages < 2); }}>{p.pages < 2 ? "تنظيف السبورة كاملة" : `تنظيف اللوح ${p.page + 1} فقط`}</button>
          {p.pages > 1 && <button type="button" className="bz-tm-clear" onClick={() => { setWipe(false); p.onClear!(true); }}>تنظيف كلّ الألواح ({p.pages})</button>}
          <button type="button" className="bz-tm-keep" onClick={() => setWipe(false)}>إلغاء</button>
        </div>
      )}

      {more && (
        <div className="bz-tray-more">
          <div className="bz-tm-grid">
            {([{ id: "line", label: "مسطرة", glyph: "ruler", small: true }, { id: "arc", label: "مدوّر", glyph: "compass", small: true }, ...MORE] as ((typeof MORE)[number] & { small?: boolean })[]).map((m) => (
              <button key={m.id} type="button" className={m.small ? "bz-tm-small" : undefined} aria-pressed={p.tool === m.id} onClick={() => { p.onTool(m.id); setMore(false); }}>
                <Glyph name={m.glyph} /><span>{m.label}</span>
              </button>
            ))}
            <button type="button" aria-pressed={p.symbolsOpen} onClick={() => { p.onSymbols(); setMore(false); }}><Glyph name="fx" /><span>رموز</span></button>
            <button type="button" onClick={p.onRedo}><Glyph name="redo" /><span>إعادة</span></button>
            <button type="button" aria-pressed={p.grid} onClick={p.onGrid}><Glyph name="table" /><span>شبكة</span></button>
          </div>
          <div className="bz-tm-line">
            <b>الألوان</b>
            {extra.map((c) => <Chalk key={c} c={c} />)}
          </div>
          <div className="bz-tm-line">
            <b>{p.tool === "text" ? "حجم الكتابة" : "سُمك الطباشير"}</b>
            {p.tool === "text"
              ? p.textSizes.map((z, i) => (
                <button key={z} type="button" className="bz-tm-dot" aria-label={`حجم ${i + 1}`} aria-pressed={p.textSize === z} onClick={() => p.onTextSize(z)}>
                  <span style={{ fontSize: 13 + i * 4 }}>أ</span>
                </button>
              ))
              : p.sizes.map((z, i) => (
                <button key={z} type="button" className="bz-tm-dot" aria-label={`سُمك ${i + 1}`} aria-pressed={p.size === z} onClick={() => p.onSize(z)}>
                  <i style={{ width: 22, height: z + 1 }} />
                </button>
              ))}
          </div>
          <label className="bz-tm-line">
            <input type="checkbox" checked={p.smart} onChange={p.onSmart} />
            <span>تعديل الأشكال المرسومة باليد تلقائياً</span>
          </label>
        </div>
      )}
    </div>
  );
}
