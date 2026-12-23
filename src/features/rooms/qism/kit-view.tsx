"use client";

import { useEffect, useRef } from "react";
import { toChalk, CHALK_FONT, BOARD_REF_W, type KitShape } from "@/features/whiteboard/night";
import { drawTable } from "@/features/whiteboard/rich";
import { drawMath, looksLikeMath } from "@/features/whiteboard/math-render";

/* صورة مصغّرة لرسم جاهز، بألوان السبورة نفسها: يرى الأستاذ ما سيُضاف قبل أن يضيفه */
export function KitView({ shapes, crop, className = "q-kv" }: { shapes: KitShape[] | null; crop?: boolean; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current, cx = c?.getContext("2d");
    if (!c || !cx) return;
    const draw = () => {
      const d = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      c.width = w * d; c.height = h * d;
      if (!shapes?.length) return;
      /* لوح 16×9 كامل، أو مقصوص على الرسم وحده */
      let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
      if (crop) {
        x0 = y0 = Infinity; x1 = y1 = -Infinity;
        for (const s of shapes) for (const p of s.points) {
          x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
          x1 = Math.max(x1, p.x + (s.kind === "text" ? 0.05 : 0)); y1 = Math.max(y1, p.y + (s.kind === "text" ? 0.06 : 0));
        }
        x0 -= 0.02; y0 -= 0.03; x1 += 0.02; y1 += 0.03;
      }
      const W = 1600, H = 900;
      const k = Math.min((w * d) / ((x1 - x0) * W), (h * d) / ((y1 - y0) * H));
      const ox = (w * d - (x1 - x0) * W * k) / 2 - x0 * W * k, oy = (h * d - (y1 - y0) * H * k) / 2 - y0 * H * k;
      const X = (v: number) => ox + v * W * k, Y = (v: number) => oy + v * H * k;
      const U = (W * k) / BOARD_REF_W;
      cx.lineCap = "round"; cx.lineJoin = "round";
      for (const s of shapes) {
        if (s.kind === "table") { cx.save(); cx.translate(ox, oy); cx.scale(U, U); drawTable(cx, { points: s.points, size: s.size ?? 2.6, text: s.text }, true); cx.restore(); continue; }
        const col = toChalk(s.color), [a, b] = s.points;
        cx.strokeStyle = col; cx.fillStyle = col;
        cx.lineWidth = Math.max(d * 0.9, (s.size ?? 3) * U);
        if (s.kind === "text" && s.text) {
          const px = (s.size ?? 3) * 8 * U;
          /* أصغر من أن يُقرأ: سطر مكانه، كي يُعرف أنّ هنا كتابة */
          if (px < 4 * d) { cx.globalAlpha = 0.6; cx.fillRect(X(a.x), Y(a.y) + px * 0.35, Math.max(5 * d, s.text.length * px * 0.42), Math.max(d, px * 0.4)); cx.globalAlpha = 1; continue; }
          if (looksLikeMath(s.text)) drawMath(cx, s.text, X(a.x), Y(a.y), px);
          else { cx.font = `700 ${px}px ${CHALK_FONT}`; cx.textBaseline = "top"; cx.textAlign = "left"; cx.direction = /[\u0600-\u06FF]/.test(s.text) ? "rtl" : "ltr"; cx.fillText(s.text, X(a.x), Y(a.y)); }
          continue;
        }
        cx.beginPath();
        if (s.kind === "rect" && b) cx.rect(X(a.x), Y(a.y), X(b.x) - X(a.x), Y(b.y) - Y(a.y));
        else if (s.kind === "ellipse" && b) cx.ellipse((X(a.x) + X(b.x)) / 2, (Y(a.y) + Y(b.y)) / 2, Math.abs(X(b.x) - X(a.x)) / 2, Math.abs(Y(b.y) - Y(a.y)) / 2, 0, 0, 7);
        else s.points.forEach((p, i) => (i ? cx.lineTo(X(p.x), Y(p.y)) : cx.moveTo(X(p.x), Y(p.y))));
        cx.stroke();
        if (s.kind === "arrow" && b) {
          const t = Math.atan2(Y(b.y) - Y(a.y), X(b.x) - X(a.x)), l = Math.max(4 * d, 11 * U);
          cx.beginPath();
          for (const q of [-0.45, 0.45]) { cx.moveTo(X(b.x), Y(b.y)); cx.lineTo(X(b.x) - l * Math.cos(t + q), Y(b.y) - l * Math.sin(t + q)); }
          cx.stroke();
        }
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    document.fonts?.ready.then(draw).catch(() => {});
    return () => ro.disconnect();
  }, [shapes, crop]);
  return <canvas ref={cv} className={className} aria-hidden="true" />;
}
