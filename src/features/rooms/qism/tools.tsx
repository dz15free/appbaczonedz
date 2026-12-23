"use client";

import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";

/* أدوات الحصّة: كلّ أداة باسمها وبجملة تقول ماذا يحدث حين تُضغط */

export interface ToolItem { g: GlyphName; t: string; d: string; on?: boolean; badge?: number; run: () => void }
export interface ToolGroup { t: string; items: (ToolItem | false | null | undefined)[] }

export function Tools({ groups }: { groups: ToolGroup[] }) {
  return (
    <div className="q-tools">
      {groups.map((g) => {
        const items = g.items.filter(Boolean) as ToolItem[];
        if (!items.length) return null;
        return (
          <section key={g.t}>
            <h3>{g.t}</h3>
            <div>
              {items.map((x) => (
                <button key={x.t} type="button" onClick={x.run} aria-pressed={x.on}>
                  <Glyph name={x.g} />
                  <span><strong>{x.t}</strong>{x.d}</span>
                  {x.badge ? <b>{x.badge}</b> : null}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
