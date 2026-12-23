import { CHALK_FONT } from "@/features/whiteboard/night";
import { paperLine, paperLines } from "@/features/whiteboard/rich";
import type { NotebookPage } from "@/features/rooms/qism/notebook";

/* ════════════════════════════════════════════════════════════
   ورقة الكرّاس — A4 مسطّرة بهامش أحمر، كما في كرّاس التلميذ

   ملاحظاته على السطور، وتحتها ما نسخه من السبورة. السبورة تُقلب إلى حبر
   على ورق أبيض: تُقرأ أوضح، ولا تُفرغ خرطوشة الطابعة.
   ════════════════════════════════════════════════════════════ */

export const A4_W = 1240, A4_H = 1754;
const RULE = 54, TOP = 250, LEFT = 70, RIGHT = A4_W - 176, WIDE = RIGHT - LEFT, BOTTOM = A4_H - 96;
const INK = "#1F2A6B", RED = "#E58A8A", MUT = "#6B7299", PX = 31;

export interface SheetInfo { room: string; subject?: string; student?: string }

const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.onload = () => ok(i); i.onerror = () => ok(null);
  i.src = src;
});
const dayText = (t: number) => new Date(t).toLocaleDateString("ar-DZ", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeText = (t: number) => new Date(t).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" });

/** السبورة حبراً على ورق، بلا الفراغ الذي حول الكتابة */
function inkOf(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const cx = c.getContext("2d", { willReadFrequently: true })!;
  cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, w, h), p = d.data;
  /* بطاقة أو خانة ملوّنة: قلبها يجعلها سوداء، فتبقى السبورة بألوانها */
  let solid = 0;
  for (let y = 8; y < h - 8; y += 16) for (let x = 8; x < w - 8; x += 16) {
    let all = true;
    for (const [a, b] of [[0, 0], [-7, 0], [7, 0], [0, -7], [0, 7], [-5, -5], [5, 5]]) { const k = ((y + b) * w + x + a) * 4; if (Math.max(p[k], p[k + 1]) < 150) { all = false; break; } }
    if (all) solid++;
  }
  if (solid > 5) return c;
  const BG = [27, 35, 88];
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let k = 0; k < p.length; k += 4) {
    const s = [0, 1, 2].map((j) => Math.max(0, ((p[k + j] - BG[j]) * 255) / (255 - BG[j])));
    const mx = Math.max(s[0], s[1], s[2]), mn = Math.min(s[0], s[1], s[2]);
    if (mx < 34) { p[k] = p[k + 1] = p[k + 2] = 255; continue; }
    const a = Math.min(1, (mx - 34) / 150), n = k / 4, x = n % w, y = (n / w) | 0;
    if (a > 0.4) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    /* لون الطباشير نفسه أغمق: الأبيض حبر كحليّ، والأصفر بنّيّ، والأزرق أزرق */
    const grey = mx - mn < 40;
    for (let j = 0; j < 3; j++) { const ink = grey ? [31, 42, 107][j] : Math.max(0, (s[j] - mn) * (150 / Math.max(1, mx - mn))); p[k + j] = Math.round(255 - (255 - ink) * a); }
  }
  cx.putImageData(d, 0, 0);
  if (x1 <= x0) return c;
  const m = 22; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w, x1 + m); y1 = Math.min(h, y1 + m);
  const o = document.createElement("canvas");
  o.width = x1 - x0; o.height = y1 - y0;
  o.getContext("2d")!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

export async function drawSheets(info: SheetInfo, notes: string, pages: NotebookPage[], ink: boolean): Promise<string[]> {
  await Promise.all([`700 30px ${CHALK_FONT}`, `600 26px ${CHALK_FONT}`].map((f) => document.fonts.load(f, "كرّاس abc 123").catch(() => [])));
  const done: HTMLCanvasElement[] = [];
  let cx!: CanvasRenderingContext2D, y = 0;
  const day = dayText(pages[0]?.at ?? Date.now());
  const write = (t: string, x: number, at: number, px: number, color: string, align: CanvasTextAlign = "right", max?: number, weight = 700) => {
    cx.font = `${weight} ${px}px ${CHALK_FONT}`;
    cx.direction = "rtl"; cx.textAlign = align; cx.textBaseline = "alphabetic"; cx.fillStyle = color;
    let s = t;
    if (max) while (s.length > 3 && cx.measureText(s).width > max) s = `${s.slice(0, -2).trimEnd()}…`;
    cx.fillText(s, x, at);
  };
  const turn = () => {
    const c = document.createElement("canvas");
    c.width = A4_W; c.height = A4_H;
    cx = c.getContext("2d")!;
    done.push(c);
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, A4_W, A4_H);
    const first = done.length === 1;
    y = first ? TOP : 120;
    cx.fillStyle = "#D5DCF3";
    for (let l = y; l <= BOTTOM; l += RULE) cx.fillRect(0, l, A4_W, 2);
    cx.fillStyle = RED; cx.fillRect(RIGHT + 26, 0, 3, A4_H);
    if (first) {
      write(info.room, RIGHT, 98, 42, INK, "right", WIDE);
      write([info.subject, day].filter(Boolean).join("، "), RIGHT, 154, 27, MUT, "right", WIDE, 600);
      if (info.student) write(info.student, RIGHT, 202, 27, MUT, "right", WIDE, 600);
    }
  };
  turn();

  if (notes.trim()) {
    for (const l of paperLines(notes.trim(), PX, WIDE)) {
      const rows = Math.max(1, Math.ceil((l.h - 6) / RULE));
      if (y + rows * RULE > BOTTOM) turn();
      paperLine(cx, l, LEFT, y + rows * RULE - (l.math ? (rows * RULE + l.h) / 2 : PX * 1.28), WIDE, PX, INK);
      y += rows * RULE;
    }
    y += RULE;
  }

  for (const p of pages) {
    const img = await load(p.img);
    if (!img) continue;
    const body = ink && !p.from ? inkOf(img) : img;
    const w0 = "naturalWidth" in body ? body.naturalWidth : body.width, h0 = "naturalHeight" in body ? body.naturalHeight : body.height;
    /* قياس واحد لكلّ السبورات: حرف الأستاذ لا يكبر هنا ويصغر هناك */
    const k = p.from ? Math.min(WIDE / w0, (BOTTOM - 120 - RULE * 2) / h0) : Math.min(ink ? (WIDE / img.naturalWidth) * 1.25 : WIDE, WIDE / w0, 1050 / h0);
    const w = w0 * k, h = h0 * k, rows = Math.ceil((h + 20) / RULE);
    if (y + (rows + 1) * RULE > BOTTOM + 8 && y > (done.length === 1 ? TOP : 120)) turn();
    const d = dayText(p.at);
    write(`من ${p.from ?? "السبورة"}، ${d === day ? "" : `${d}، `}${timeText(p.at)}`, RIGHT, y + RULE - 14, 23, MUT, "right", WIDE, 600);
    y += RULE;
    const box = rows * RULE, x = LEFT + (WIDE - w) / 2, top = y + (box - h) / 2;
    if (ink || p.from) { cx.fillStyle = "#fff"; cx.fillRect(0, y + 2, RIGHT + 25, box - 2); }
    cx.drawImage(body, x, top, w, h);
    if (body instanceof HTMLImageElement) { cx.strokeStyle = "#C5CCE6"; cx.lineWidth = 3; cx.strokeRect(x, top, w, h); }
    y += box;
  }

  return done.map((c, i) => {
    cx = c.getContext("2d")!;
    cx.fillStyle = "#fff"; cx.fillRect(0, BOTTOM + 14, RIGHT + 25, A4_H - BOTTOM);
    write("baczone.app", LEFT, A4_H - 42, 23, MUT, "left", undefined, 600);
    if (done.length > 1) write(`${i + 1} من ${done.length}`, RIGHT, A4_H - 42, 23, MUT, "right", undefined, 600);
    const out = c.toDataURL("image/jpeg", 0.86);
    c.width = c.height = 0;
    return out;
  });
}
