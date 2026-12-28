"use client";

import type { ReactNode } from "react";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";

/* ════════════════════════════════════════════════════════════
   شريط ملء الشاشة

   كانت السبورة تمتلئ وحدها: التلميذ لا يرى «هل فهمت؟» ولا يرفع يده، والأستاذ
   يفقد الميكروفون والدردشة. الآن تمتلئ الغرفة كلّها، وما يُحتاج أثناء الشرح
   يقف عموداً في الهامش الذي تتركه سبورة 16:9 بجانبها — لا يأخذ منها شيئاً.
   ════════════════════════════════════════════════════════════ */

export interface DockItem {
  id: string; g: GlyphName; t: string; name?: string;
  on?: boolean; off?: boolean; badge?: number; tone?: "mic" | "hand" | "out"; pop?: ReactNode; run: () => void;
}

export function FocusDock({ items }: { items: (DockItem | false | null | undefined)[] }) {
  return (
    <nav className="q-dock" aria-label="أدوات الشاشة الكاملة">
      {(items.filter(Boolean) as DockItem[]).map((x) => (
        <span key={x.id} data-id={x.id}>
          <button type="button" aria-label={x.name} title={x.name ?? x.t} aria-pressed={x.on} disabled={x.off} data-tone={x.tone} onClick={x.run}>
            <Glyph name={x.g} size={22} /><em>{x.t}</em>
            {!!x.badge && <b className="q-badge" key={x.badge}>{x.badge > 99 ? "99+" : x.badge}</b>}
          </button>
          {x.pop}
        </span>
      ))}
    </nav>
  );
}
