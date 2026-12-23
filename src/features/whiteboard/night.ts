/* ════════════════════════════════════════════════════════════
   السبورة الليلية — ألوان وقواعد مشتركة

   الأشكال تُخزَّن بالألوان القديمة نفسها (#111827 …)، والتحويل إلى
   طباشير يقع عند الرسم وحده. فالسبورة الواحدة تُقرأ صحيحة في الغرفة
   القديمة وفي الجديدة، ولا يحتاج شيء إلى ترحيل.
   ════════════════════════════════════════════════════════════ */

export const NIGHT = {
  board: "#1B2358",
  frame: "#C5CCE6",
  grid:
    "linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px)",
} as const;

export const CHALK_FONT = '"Playpen Sans Arabic", "Cairo", "IBM Plex Sans Arabic", system-ui, sans-serif';

/** عرض اللوح المرجعي: مقاسات الخطّ والقلم تُحسب نسبةً إليه */
export const BOARD_REF_W = 1100;

const CHALK: Record<string, string> = {
  "#111827": "#F4F5FF",
  "#131722": "#F4F5FF",
  "#000000": "#F4F5FF",
  "#ef4444": "#FF9B8A",
  "#2563eb": "#8FC7FF",
  "#f59e0b": "#FFD66B",
  "#16a34a": "#E8C9A0",
  "#8b5cf6": "#D9C2FF",
};

/** لون طباشير مقروء على الأزرق الليلي، مهما كان اللون الأصليّ */
export function toChalk(color: string | undefined): string {
  if (!color) return "#F4F5FF";
  const known = CHALK[color.toLowerCase()];
  if (known) return known;
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum > 0.6) return color;
  const up = (c: number) => Math.round(c + (255 - c) * 0.62);
  return `rgb(${up(r)},${up(g)},${up(b)})`;
}

export interface KitPoint { x: number; y: number }

/** قطعة من رسم جاهز — بأنواع السبورة نفسها، وبإحداثيات اللوح (0..1) */
export interface KitShape {
  kind: "pen" | "line" | "arrow" | "rect" | "ellipse" | "text" | "table" | "note";
  points: KitPoint[];
  color?: string;
  size?: number;
  text?: string;
}

export interface BoardApi {
  insert: (shapes: KitShape[]) => void;
  /** يكتب معادلة في أوّل سطر فارغ، تحت آخر معادلة كُتبت */
  write: (text: string) => void;
  /** يستبدل نصّ عنصر موجود (تعديل معادلة) */
  replace: (id: string, text: string) => void;
  /** بطاقة جديدة في الجزء الظاهر، والكتابة فيها مباشرة */
  card: () => void;
  /** صورة اللوح الحاليّ (JPEG) */
  snapshot: () => string | null;
  /** عناصر اللوح الظاهر: منها يُؤخذ نصّه كما كُتب */
  shapes: () => KitShape[];
  rewind: () => void;
  live: () => void;
  page: number;
  isEmpty: () => boolean;
}
