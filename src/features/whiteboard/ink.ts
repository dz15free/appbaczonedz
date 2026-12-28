/* ════════════════════════════════════════════════════════════
   خطّ اليد — من نقاط متفرّقة إلى خطّ أملس

   كان القلم يصل نقاطه بخطوط مستقيمة، فتظهر الحروف مكسّرة حين تسرع اليد.
   الرسمة الحرّة تحمل الآن `f: 1` وتُرسم منحنى يمرّ بنقاطها. وما بلا `f`
   (المثلّث المضبوط، الرسوم الجاهزة، المنحنيات) يبقى أضلاعاً حادّة كما كان.
   المسافات هنا بوحدة اللوح المرجعيّ (1100 عرضاً)، فلا يهمّ مقاس الشاشة.
   ════════════════════════════════════════════════════════════ */

export interface InkPoint { x: number; y: number }

export const INK_W = 1100;
export const INK_H = INK_W * 9 / 16;
/** أقصر حركة تُسجَّل: أصغر من ذلك رجفة، أو درج بكسلات */
export const INK_STEP = 2.4;

export const inkDist = (a: InkPoint, b: InkPoint) => Math.hypot((a.x - b.x) * INK_W, (a.y - b.y) * INK_H);

/** جيب تمام زاوية الانعطاف عند b: 1 = على استقامة، 0 = زاوية قائمة */
function turn(a: InkPoint, b: InkPoint, c: InkPoint): number {
  const ux = (b.x - a.x) * INK_W, uy = (b.y - a.y) * INK_H, vx = (c.x - b.x) * INK_W, vy = (c.y - b.y) * INK_H;
  const n = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  return n < 1e-9 ? 1 : (ux * vx + uy * vy) / n;
}

/** يزيل رجفة اليد ودرج البكسلات بين النقاط المتقاربة، ولا يمسّ الزوايا */
export function tidy(raw: InkPoint[]): InkPoint[] {
  let pts = raw;
  for (let pass = 0; pass < 2; pass++) {
    const src = pts;
    pts = src.map((p, i) => {
      const a = src[i - 1], c = src[i + 1];
      if (!a || !c || inkDist(a, p) > 7 || inkDist(p, c) > 7 || turn(a, p, c) < 0.45) return p;
      return { x: (a.x + 2 * p.x + c.x) / 4, y: (a.y + 2 * p.y + c.y) / 4 };
    });
  }
  return pts;
}

/** أقلّ نقاط تعطي الخطّ نفسه: تصل أسرع إلى الهواتف وتستهلك أقلّ */
export function slim(raw: InkPoint[]): InkPoint[] {
  const pts = tidy(raw), n = pts.length;
  const round = (p: InkPoint) => ({ x: Math.round(p.x * 1e4) / 1e4, y: Math.round(p.y * 1e4) / 1e4 });
  if (n < 4) return pts.map(round);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    if (j - i < 2) continue;
    const a = pts[i], b = pts[j], dx = (b.x - a.x) * INK_W, dy = (b.y - a.y) * INK_H, len = Math.hypot(dx, dy);
    let far = 0, at = (i + j) >> 1;
    for (let k = i + 1; k < j; k++) {
      const px = (pts[k].x - a.x) * INK_W, py = (pts[k].y - a.y) * INK_H;
      const d = len < 1e-6 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / len;
      if (d > far) { far = d; at = k; }
    }
    if (far > 0.35 || len > 26 || len < 1e-6) { keep[at] = 1; stack.push([i, at], [at, j]); }
  }
  /* عند زاوية حادّة تبقى جارتاها، وإلّا انتفخ الضلع الطويل قبلها */
  const kept: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) kept.push(i);
  for (let k = 1; k < kept.length - 1; k++) {
    const i = kept[k];
    if (turn(pts[kept[k - 1]], pts[i], pts[kept[k + 1]]) < 0.9) { keep[i - 1] = 1; keep[i + 1] = 1; }
  }
  return pts.filter((_, i) => keep[i]).map(round);
}

/** يرسم المسار الأملس (Catmull–Rom مركزيّ): يمرّ بالنقاط كلّها ولا يلتفّ على نفسه */
export function traceInk(ctx: CanvasRenderingContext2D, pts: InkPoint[], w: number, h: number) {
  const X = (p: InkPoint) => p.x * w, Y = (p: InkPoint) => p.y * h, n = pts.length;
  ctx.moveTo(X(pts[0]), Y(pts[0]));
  if (n === 2) { ctx.lineTo(X(pts[1]), Y(pts[1])); return; }
  for (let i = 0; i < n - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1], p0 = pts[i - 1] ?? p1, p3 = pts[i + 2] ?? p2;
    const d1 = Math.sqrt(inkDist(p0, p1)), d2 = Math.sqrt(inkDist(p1, p2)), d3 = Math.sqrt(inkDist(p2, p3));
    if (d2 < 1e-4) continue;
    let ax = X(p1), ay = Y(p1), bx = X(p2), by = Y(p2);
    if (d1 > 1e-4) {
      const a = 2 * d1 * d1 + 3 * d1 * d2 + d2 * d2, k = 3 * d1 * (d1 + d2);
      ax = (d1 * d1 * X(p2) - d2 * d2 * X(p0) + a * X(p1)) / k; ay = (d1 * d1 * Y(p2) - d2 * d2 * Y(p0) + a * Y(p1)) / k;
    }
    if (d3 > 1e-4) {
      const b = 2 * d3 * d3 + 3 * d3 * d2 + d2 * d2, k = 3 * d3 * (d3 + d2);
      bx = (d3 * d3 * X(p1) - d2 * d2 * X(p3) + b * X(p2)) / k; by = (d3 * d3 * Y(p1) - d2 * d2 * Y(p3) + b * Y(p2)) / k;
    }
    ctx.bezierCurveTo(ax, ay, bx, by, X(p2), Y(p2));
  }
}

export function inkLength(pts: InkPoint[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += inkDist(pts[i - 1], pts[i]);
  return l;
}

/** أوّل `len` من المسار */
export function inkHead(pts: InkPoint[], len: number): InkPoint[] {
  const out = [pts[0]];
  for (let i = 1, left = len; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = inkDist(a, b);
    if (d >= left) { if (d > 1e-6) out.push({ x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d }); break; }
    left -= d;
    out.push(b);
  }
  return out;
}

/* النقاط في الطريق: أعداد صحيحة، وكلّ نقطة فرقٌ عن سابقتها — نحو 7 أحرف للنقطة */
export function packInk(pts: InkPoint[]): string {
  let px = 0, py = 0;
  return pts.map((p) => {
    const x = Math.round(p.x * 1e4), y = Math.round(p.y * 1e4), s = `${x - px},${y - py}`;
    px = x; py = y;
    return s;
  }).join(" ");
}
export function unpackInk(s: string): InkPoint[] {
  let x = 0, y = 0;
  const out: InkPoint[] = [];
  for (const part of s.split(" ")) {
    const [dx, dy] = part.split(",").map(Number);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;
    x += dx; y += dy;
    out.push({ x: x / 1e4, y: y / 1e4 });
  }
  return out;
}
