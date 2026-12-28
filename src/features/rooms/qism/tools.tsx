"use client";

import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";

/* ════════════════════════════════════════════════════════════
   أدوات الحصّة

   كانت قائمة واحدة طويلة، ثمّ شبكة أيقونات متشابهة: كلّ شيء بالوزن نفسه.
   والأستاذ أثناء الشرح يبحث عن نوع الفعل قبل اسمه. فلكلّ نوع شكله:
   • board: سبورة صغيرة، وعليها ما يراه القسم الآن بلون الطباشير.
   • cards: ما يُطلب من التلاميذ، باسمه وجملة تقول ماذا يحدث.
   • rows: إعدادات القسم، سطور هادئة وحالتها بجانبها.
   • pills: ما يخصّ هذا الجهاز وحده.
   ════════════════════════════════════════════════════════════ */

export interface ToolItem {
  g: GlyphName; t: string; d: string; on?: boolean; badge?: number;
  /** حالة قصيرة تُكتب بجانب الاسم في السطور */
  now?: string;
  /** لون الطباشير على البطاقة */
  c?: "blue" | "amber" | "coral" | "navy";
  /** أوّل ما يُحتاج: بعرض القائمة كلّه */
  lead?: boolean;
  run: () => void;
}
export interface ToolGroup { t: string; look?: "board" | "cards" | "rows" | "pills"; items: (ToolItem | false | null | undefined)[] }

export function Tools({ groups }: { groups: ToolGroup[] }) {
  return (
    <div className="q-tools">
      {groups.map((g) => {
        const items = g.items.filter(Boolean) as ToolItem[], look = g.look ?? "cards";
        if (!items.length) return null;
        return (
          <section key={g.t}>
            <h3>{g.t}</h3>
            <div data-look={look} data-n={items.length}>
              {items.map((x) => (
                <button key={x.t} type="button" onClick={x.run} aria-pressed={x.on} title={look === "cards" ? undefined : x.d} data-c={x.c} data-lead={x.lead || undefined}>
                  <i><Glyph name={x.g} size={look === "board" ? 25 : look === "cards" ? 22 : 20} /></i>
                  <strong>{x.t}</strong>
                  {look === "cards" && <small>{x.d}</small>}
                  {look === "rows" && x.now && <em>{x.now}</em>}
                  {x.badge ? <b>{x.badge > 99 ? "99+" : x.badge}</b> : null}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
