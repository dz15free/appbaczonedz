/* أغلفة المقالات — رسوم أصليّة للمنصّة، لا صور لطرف ثالث.
   كلّ مقال له رسم من موضوعه، والمنحنيات محسوبة لا مرسومة باليد.
   التشغيل: node scripts/blog-covers.mjs [اسم…]  ← يكتب public/blog/art/*.webp */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const W = 1200, H = 630, INK = "#12163A", BLUE = "#3044E0", TINT = "#E3E8FF", AMB = "#FFC24B";
const T = {
  night: { a: "#12163A", b: "#232A6E", fg: "#FFFFFF", ac: AMB, ac2: "#8FA0FF", soft: "#4A56B0", card: "#FFFFFF", on: INK },
  blue: { a: "#3044E0", b: "#2231A8", fg: "#FFFFFF", ac: AMB, ac2: "#C9D2FF", soft: "#6B7BF0", card: "#FFFFFF", on: INK },
  light: { a: "#F3F5FF", b: "#D9E0FF", fg: INK, ac: BLUE, ac2: "#E59A00", soft: "#AEB9F2", card: "#FFFFFF", on: INK },
  amber: { a: "#FFD583", b: "#FFBE3D", fg: INK, ac: BLUE, ac2: "#FFFFFF", soft: "#D99A1E", card: "#FFFFFF", on: INK },
};
const f1 = (n) => Math.round(n * 10) / 10;
const path = (pts, close) => "M" + pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L") + (close ? "Z" : "");
const L = (x1, y1, x2, y2, c, w = 6, x = "") => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${x}/>`;
const P = (d, c, w = 8, fill = "none", x = "") => `<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C = (x, y, r, fill, s = "none", w = 0, e = "") => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fill}" stroke="${s}" stroke-width="${w}" ${e}/>`;
const R = (x, y, w, h, r, fill, s = "none", sw = 0, e = "") => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${r}" fill="${fill}" stroke="${s}" stroke-width="${sw}" ${e}/>`;
const X = (x, y, t, size, c, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" font-family="${o.f ?? "Georgia"}" font-size="${size}" fill="${c}" text-anchor="${o.a ?? "middle"}" font-weight="${o.w ?? 400}" font-style="${o.i ? "italic" : "normal"}">${t}</text>`;
const N = (x, y, t, s, c, o = {}) => X(x, y, t, s, c, { f: "Arial", w: 700, ...o });
const arrow = (x1, y1, x2, y2, c, w = 8, h = 26) => {
  const a = Math.atan2(y2 - y1, x2 - x1), q = (d) => [x2 - h * Math.cos(a + d), y2 - h * Math.sin(a + d)];
  return L(x1, y1, x2 - h * 0.6 * Math.cos(a), y2 - h * 0.6 * Math.sin(a), c, w) + `<path d="${path([[x2, y2], q(0.45), q(-0.45)], true)}" fill="${c}"/>`;
};
/* معلم: أصله (ox,oy) ووحدته (ux,uy) بالبكسل */
const axes = (ox, oy, ux, uy, x0, x1, y0, y1) => {
  const p = (x, y) => [ox + x * ux, oy - y * uy];
  return {
    p,
    draw: (c, w = 5) => arrow(...p(x0, 0), ...p(x1, 0), c, w, 20) + arrow(...p(0, y0), ...p(0, y1), c, w, 20),
    curve: (g, a, b, n = 160) => { const o = []; for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; o.push(p(x, g(x))); } return o; },
  };
};
const dash = 'stroke-dasharray="4 16"';
const sheet = (x, y, w, h, t, rot = 0, inner = "") => `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})">${R(x + 10, y + 14, w, h, 22, INK, "none", 0, 'opacity=".16"')}${R(x, y, w, h, 22, t.card)}${inner}</g>`;
const lines = (x, y, w, n, gap, c, short = [n - 1]) => Array.from({ length: n }, (_, i) => L(x, y + i * gap, x + (short.includes(i) ? w * 0.6 : w), y + i * gap, c, 9)).join("");
const check = (x, y, s, c, w = 12) => P(`M${x - s} ${y}l${s * 0.75} ${s * 0.75}l${s * 1.35} ${-s * 1.6}`, c, w);
const cross = (x, y, s, c, w = 12) => L(x - s, y - s, x + s, y + s, c, w) + L(x + s, y - s, x - s, y + s, c, w);

const A = {
  /* ── رياضيات ── */
  modulo: ["night", (t) => {
    const n = 7, cx = 600, cy = 315, r = 215, q = (k) => [cx + r * Math.sin((2 * Math.PI * k) / n), cy - r * Math.cos((2 * Math.PI * k) / n)];
    let s = C(cx, cy, r, "none", t.soft, 5);
    for (let k = 0; k < n; k++) { const a = q((3 * k) % n), b = q((3 * k + 3) % n); s += L(...a, ...b, t.ac, 6); }
    for (let k = 0; k < n; k++) s += C(...q(k), 42, k ? t.card : t.ac) + N(q(k)[0], q(k)[1] + 15, k, 42, t.on);
    return s + X(215, 330, "a ≡ b [7]", 58, t.fg, { i: 1 }) + X(985, 330, "+3", 74, t.ac, { i: 1 });
  }],
  space: ["light", (t) => {
    const o = [430, 500], e = (x, y, z) => [o[0] + x * 300 + y * 150, o[1] - z * 280 - y * 95], v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map((k) => e(...k));
    const E = (a, b, h) => L(...v[a], ...v[b], h ? t.soft : t.fg, h ? 5 : 7, h ? 'stroke-dasharray="4 14"' : "");
    const m = [(v[0][0] + v[2][0] + v[5][0]) / 3, (v[0][1] + v[2][1] + v[5][1]) / 3], n = v[7], k = 0.62;
    return E(0, 3, 1) + E(3, 2, 1) + E(3, 7, 1) + `<path d="${path([v[0], v[2], v[5]], true)}" fill="${t.ac}" opacity=".28"/>` + P(path([v[0], v[2], v[5]], true), t.ac, 6)
      + E(0, 1) + E(1, 2) + E(4, 5) + E(5, 6) + E(6, 7) + E(7, 4) + E(0, 4) + E(1, 5) + E(2, 6)
      + arrow(...m, m[0] + (n[0] - m[0]) * k, m[1] + (n[1] - m[1]) * k, t.ac2, 10, 32) + C(...m, 9, t.ac2)
      + X(195, 300, "ax + by", 50, t.fg, { i: 1 }) + X(195, 362, "+ cz + d = 0", 50, t.fg, { i: 1 }) + X(m[0] - 95, m[1] - 60, "n", 58, t.ac2, { i: 1, w: 700 }) + arrow(m[0] - 113, m[1] - 108, m[0] - 75, m[1] - 108, t.ac2, 4, 12);
  }],
  integral: ["blue", (t) => {
    const g = (x) => 0.12 * (x - 1) * (x - 4) * (x - 6.5) + 2.6, a = axes(330, 520, 98, 92, -0.8, 7.9, -0.5, 4.7), c = a.curve(g, 0.35, 7.3), z = [a.p(1.4, 0), ...a.curve(g, 1.4, 5.6), a.p(5.6, 0)];
    return `<path d="${path(z, true)}" fill="${t.ac}" opacity=".9"/>` + a.draw(t.ac2) + P(path(c), t.fg, 11) + L(...a.p(1.4, 0), ...a.p(1.4, g(1.4)), t.fg, 5) + L(...a.p(5.6, 0), ...a.p(5.6, g(5.6)), t.fg, 5)
      + X(a.p(1.4, 0)[0], 568, "a", 42, t.fg, { i: 1 }) + X(a.p(5.6, 0)[0], 568, "b", 42, t.fg, { i: 1 }) + X(160, 400, "∫", 290, t.fg);
  }],
  expln: ["night", (t) => {
    const a = axes(560, 400, 88, 88, -4.4, 5.2, -2.3, 3.9);
    return a.draw(t.soft) + L(...a.p(-2.1, -2.1), ...a.p(3.7, 3.7), t.soft, 5, dash) + P(path(a.curve(Math.exp, -4, Math.log(3.75))), t.ac, 12) + P(path(a.curve(Math.log, Math.exp(-2.25), 5)), t.ac2, 12)
      + C(...a.p(0, 1), 12, t.fg) + C(...a.p(1, 0), 12, t.fg) + X(445, 130, "eˣ", 88, t.ac, { i: 1 }) + X(960, 205, "ln x", 74, t.ac2, { i: 1 });
  }],
  complex: ["light", (t) => {
    const a = axes(560, 400, 92, 92, -3.2, 4.6, -1.9, 3.7), z = [2.4, 2.1], m = Math.hypot(...z), th = Math.atan2(z[1], z[0]), arc = Array.from({ length: 30 }, (_, i) => a.p(1.05 * Math.cos((th * i) / 29), 1.05 * Math.sin((th * i) / 29)));
    return C(...a.p(0, 0), m * 92, "none", t.soft, 4, dash) + a.draw(t.fg) + L(...a.p(z[0], 0), ...a.p(...z), t.ac2, 6, dash) + L(...a.p(0, z[1]), ...a.p(...z), t.ac2, 6, dash)
      + P(path(arc), t.ac2, 7) + arrow(...a.p(0, 0), ...a.p(...z), t.ac, 11, 34) + C(...a.p(...z), 15, t.ac)
      + X(a.p(...z)[0] + 165, a.p(...z)[1] - 18, "z = a + ib", 56, t.ac, { i: 1 }) + X(a.p(1.35, 0.38)[0] + 12, a.p(0, 0.42)[1] + 12, "θ", 46, t.ac2, { i: 1 }) + X(a.p(z[0], 0)[0], 448, "a", 44, t.fg, { i: 1 }) + X(528, a.p(0, z[1])[1] + 14, "b", 44, t.fg, { i: 1 }) + X(190, 130, "i² = −1", 58, t.fg, { i: 1 });
  }],
  sequence: ["blue", (t) => {
    /* u(n+1) = √(2 u(n) + 3)، تتقارب إلى 3 */
    const g = (x) => Math.sqrt(2 * x + 3), a = axes(330, 540, 150, 122, -0.4, 4.3, -0.2, 4.15), w = []; let u = 0.15; w.push(a.p(u, 0));
    const u0 = u; for (let i = 0; i < 6; i++) { const v = g(u); w.push(a.p(u, v), a.p(v, v)); u = v; }
    return a.draw(t.ac2) + L(...a.p(0, 0), ...a.p(3.9, 3.9), t.soft, 6) + P(path(a.curve(g, 0, 4)), t.fg, 10) + P(path(w), t.ac, 7) + L(...a.p(3, 0), ...a.p(3, 3), t.ac2, 4, dash) + C(...a.p(3, 3), 14, t.ac)
      + X(a.p(u0, 0)[0] + 24, 588, "u₀", 42, t.ac, { i: 1 }) + X(a.p(3, 0)[0], 588, "ℓ", 46, t.fg, { i: 1 }) + X(170, 250, "uₙ₊₁", 58, t.fg, { i: 1 }) + X(170, 318, "= f(uₙ)", 54, t.fg, { i: 1 });
  }],
  probability: ["amber", (t) => {
    const r = [150, 315], b = [[470, 180], [470, 450]], e = [[830, 100], [830, 255], [830, 375], [830, 530]], col = [t.ac, t.ac2];
    let s = b.map((p) => L(...r, ...p, t.fg, 7)).join("") + e.map((p, i) => L(...b[i >> 1], ...p, t.fg, 7)).join("") + C(...r, 18, t.fg);
    s += b.map((p, i) => C(...p, 46, col[i], t.fg, 6)).join("") + e.map((p, i) => C(...p, 40, col[i % 2], t.fg, 6)).join("");
    const lab = [[295, 212, "3/5"], [295, 448, "2/5"], [640, 112, "1/2"], [640, 262, "1/2"], [640, 384, "3/4"], [640, 532, "1/4"]];
    s += lab.map(([x, y, q]) => X(x, y, q, 42, t.fg, { w: 700 })).join("");
    return s + [["3/10", 115], ["3/10", 270], ["3/10", 390], ["1/10", 545]].map(([q, y]) => X(985, y, q, 46, t.fg)).join("");
  }],
  ln: ["blue", (t) => {
    const a = axes(400, 370, 118, 118, -0.8, 5.9, -2, 2.6);
    return a.draw(t.ac2) + L(...a.p(-0.55, -1.55), ...a.p(3.2, 2.2), t.soft, 6, 'stroke-dasharray="18 14"') + P(path(a.curve(Math.log, Math.exp(-1.95), 5.6)), t.ac, 13)
      + C(...a.p(1, 0), 13, t.fg) + C(...a.p(Math.E, 1), 13, t.fg) + L(...a.p(Math.E, 0), ...a.p(Math.E, 1), t.ac2, 4, dash) + L(...a.p(0, 1), ...a.p(Math.E, 1), t.ac2, 4, dash)
      + X(a.p(1, 0)[0] + 22, 422, "1", 42, t.fg) + X(a.p(Math.E, 0)[0], 422, "e", 44, t.fg, { i: 1 }) + X(200, 345, "ln", 150, t.fg, { i: 1 });
  }],
  exp: ["light", (t) => {
    const a = axes(640, 480, 118, 118, -3.6, 3.4, -0.7, 3.7);
    return a.draw(t.fg) + L(...a.p(-1.6, -0.6), ...a.p(2.35, 3.35), t.soft, 7, 'stroke-dasharray="18 14"') + P(path(a.curve(Math.exp, -3.4, Math.log(3.6))), t.ac, 13) + C(...a.p(0, 1), 14, t.ac2) + C(...a.p(1, Math.E), 14, t.ac2) + L(...a.p(1, 0), ...a.p(1, Math.E), t.ac2, 5, dash) + L(...a.p(0, Math.E), ...a.p(1, Math.E), t.ac2, 5, dash)
      + X(a.p(1, 0)[0], 530, "1", 42, t.fg) + X(608, a.p(0, Math.E)[1] + 14, "e", 46, t.fg, { i: 1 }) + X(608, a.p(0, 1)[1] - 4, "1", 42, t.fg) + X(270, 270, "eˣ", 170, t.ac, { i: 1 });
  }],
  maths: ["night", (t) => {
    const A1 = [340, 500], B = [860, 500], Cc = [340, 130];
    let s = `<path d="${path([A1, B, Cc], true)}" fill="${t.ac}"/><path d="${path([[420, 430], [640, 430], [420, 273]], true)}" fill="${t.a}"/>`;
    for (let i = 1; i < 13; i++) s += L(340 + i * 38, 500, 340 + i * 38, i % 5 ? 482 : 470, t.on, 4);
    s += C(850, 210, 135, "none", t.ac2, 7) + C(850, 210, 10, t.fg) + L(850, 210, 850 + 135 * Math.cos(-0.6), 210 + 135 * Math.sin(-0.6), t.fg, 7);
    return s + X(880, 165, "r", 46, t.fg, { i: 1 }) + X(1010, 440, "π r²", 66, t.fg, { i: 1 }) + X(200, 330, "√x", 84, t.ac2, { i: 1 });
  }],

  /* ── فيزياء وكيمياء ── */
  acid: ["light", (t) => {
    const g = (v) => 3 + 1.6 * (v / 10) + 6.2 / (1 + Math.exp(-(v - 10) * 1.9)), a = axes(500, 535, 32, 36, -0.5, 18.6, -0.4, 13);
    const s = a.draw(t.fg) + P(path(a.curve(g, 0, 17)), t.ac, 12), e = a.p(10, g(10));
    return s + L(e[0], 535, ...e, t.ac2, 5, dash) + L(500, e[1], ...e, t.ac2, 5, dash) + C(...e, 14, t.ac2) + X(e[0] + 48, e[1] + 14, "E", 46, t.ac2, { w: 700 }) + X(456, 120, "pH", 48, t.fg, { w: 700 })
      + R(212, 60, 46, 250, 8, "#fff", t.fg, 6) + R(215, 150, 40, 157, 4, t.ac) + L(235, 310, 235, 350, t.fg, 7) + L(205, 328, 265, 328, t.fg, 9) + C(235, 382, 9, t.ac)
      + P("M205 400V440L130 545Q120 566 146 566H324Q350 566 340 545L265 440V400", t.fg, 7, "#fff") + `<path d="M168 492H302L336 548Q342 562 324 562H146Q128 562 134 548Z" fill="${t.ac2}" opacity=".75"/>`;
  }],
  kepler: ["night", (t) => {
    const a = 400, e = 0.6, b = a * Math.sqrt(1 - e * e) * 0.72, cx = 600, cy = 320, fx = cx - a * e, M = (E) => E - e * Math.sin(E);
    const inv = (m) => { let E = m; for (let i = 0; i < 60; i++) E = m + e * Math.sin(E); return E; };
    /* قطاعان بالمساحة نفسها: فرق M متساوٍ. الحضيض عند E = π هنا */
    const sec = (E0, dm) => { const m0 = M(E0), o = [[fx, cy]]; for (let i = 0; i <= 40; i++) { const E = inv(m0 + (dm * i) / 40); o.push([cx - a * Math.cos(E), cy - b * Math.sin(E)]); } return `<path d="${path(o, true)}" fill="${t.ac}" opacity=".85"/>`; };
    let s = [[140, 90], [260, 540], [1050, 110], [960, 545], [700, 70], [1120, 400], [80, 330]].map(([x, y]) => C(x, y, 4, t.ac2)).join("");
    const dm = 0.42; s += sec(-0.62, dm) + sec(Math.PI - 0.13, dm) + `<ellipse cx="${cx}" cy="${cy}" rx="${a}" ry="${f1(b)}" fill="none" stroke="${t.ac2}" stroke-width="6"/>`;
    const q = inv(M(Math.PI - 0.13) + dm), pl = [cx - a * Math.cos(q), cy - b * Math.sin(q)];
    return s + C(fx, cy, 52, t.ac, t.a, 8) + C(...pl, 26, t.fg) + X(640, 475, "T² / a³ = k", 60, t.fg, { i: 1 });
  }],
  kinetics: ["blue", (t) => {
    const a = axes(560, 530, 68, 82, -0.3, 7.6, -0.3, 5.2), g = (x) => 4.2 * (1 - Math.exp(-0.62 * x)), sl = (x) => 4.2 * 0.62 * Math.exp(-0.62 * x), x0 = 1.15;
    return a.draw(t.ac2) + L(...a.p(0, 4.2), ...a.p(7.2, 4.2), t.soft, 5, dash) + P(path(a.curve(g, 0, 7.1)), t.fg, 12) + L(...a.p(-0.1, g(x0) - 1.25 * sl(x0)), ...a.p(2.75, g(x0) + 1.6 * sl(x0)), t.ac, 8) + C(...a.p(x0, g(x0)), 13, t.ac)
      + X(516, 140, "x", 52, t.fg, { i: 1 }) + X(1066, 578, "t", 50, t.fg, { i: 1 })
      + P("M245 95V255L115 490Q95 535 145 535H425Q475 535 455 490L325 255V95", t.fg, 9, "rgba(255,255,255,.1)") + L(225, 95, 345, 95, t.fg, 11) + `<path d="M166 400H404L450 492Q466 529 424 529H146Q104 529 120 492Z" fill="${t.ac}"/>`
      + C(240, 460, 18, "#fff") + C(320, 430, 12, "#fff") + C(300, 490, 14, "#fff") + C(262, 350, 13, t.ac2) + C(305, 300, 9, t.ac2);
  }],
  rc: ["amber", (t) => {
    const c = t.fg, a = axes(700, 520, 72, 330, -0.3, 6, -0.08, 1.35), g = (x) => 1 - Math.exp(-x);
    return P("M330 150H130V280M130 340V500H470V360M470 300V150H440", c, 8) + R(330, 122, 110, 56, 8, t.card, c, 8) + L(80, 280, 180, 280, c, 9) + L(105, 340, 155, 340, c, 16) + L(415, 300, 525, 300, t.ac, 13) + L(415, 360, 525, 360, t.ac, 13)
      + X(385, 105, "R", 52, c, { i: 1 }) + X(568, 345, "C", 54, t.ac, { i: 1 }) + X(48, 325, "E", 52, c, { i: 1 })
      + a.draw(c) + L(...a.p(0, 1), ...a.p(5.6, 1), t.soft, 6, dash) + P(path(a.curve(g, 0, 5.6)), t.ac, 13) + L(...a.p(0, 0), ...a.p(1.15, 1.15), t.card, 7) + L(...a.p(1, 0), ...a.p(1, 1), c, 5, dash) + C(...a.p(1, g(1)), 12, c) + X(a.p(1, 0)[0], 572, "τ = RC", 44, c, { i: 1 });
  }],
  newton: ["light", (t) => {
    const al = (25 * Math.PI) / 180, A0 = [200, 520], B0 = [1000, 520], top = [1000, 520 - 800 * Math.tan(al)], u = [Math.cos(al), -Math.sin(al)], n = [-Math.sin(al), -Math.cos(al)], m = [A0[0] + 470 * u[0], A0[1] + 470 * u[1]], q = (a, b) => [m[0] + a * u[0] + b * n[0], m[1] + a * u[1] + b * n[1]], G = q(0, 55), k = 215;
    const Rn = [G[0] + k * Math.cos(al) * n[0], G[1] + k * Math.cos(al) * n[1]];
    return `<path d="${path([A0, B0, top], true)}" fill="${t.soft}"/>` + `<path d="${path([q(-80, 0), q(80, 0), q(80, 110), q(-80, 110)], true)}" fill="${t.ac}"/>`
      + arrow(...G, G[0], G[1] + k, t.fg, 10, 32) + arrow(...G, ...Rn, t.fg, 10, 32) + arrow(...G, G[0] - k * Math.sin(al) * u[0] * 1.9, G[1] - k * Math.sin(al) * u[1] * 1.9, t.ac2, 10, 32) + C(...G, 11, "#fff")
      + X(G[0] + 44, G[1] + k - 8, "P", 54, t.fg, { i: 1, w: 700 }) + X(Rn[0] - 48, Rn[1] + 24, "R", 54, t.fg, { i: 1, w: 700 }) + X(G[0] - 185, G[1] + 40, "a", 56, t.ac2, { i: 1, w: 700 })
      + P(path(Array.from({ length: 16 }, (_, i) => [200 + 130 * Math.cos((al * i) / 15), 520 - 130 * Math.sin((al * i) / 15)])), t.fg, 5) + X(368, 502, "α", 44, t.fg, { i: 1 }) + X(235, 170, "ΣF = m·a", 68, t.fg, { i: 1 });
  }],
  decay: ["night", (t) => {
    const a = axes(500, 530, 140, 400, -0.15, 4.4, -0.05, 1.16), g = (x) => Math.pow(2, -x); let s = a.draw(t.soft);
    for (const k of [1, 2, 3]) s += L(...a.p(k, 0), ...a.p(k, g(k)), t.ac2, 5, dash) + L(...a.p(0, g(k)), ...a.p(k, g(k)), t.ac2, 5, dash);
    s += P(path(a.curve(g, 0, 4.15)), t.ac, 13); for (const k of [0, 1, 2, 3]) s += C(...a.p(k, g(k)), 13, t.fg);
    s += X(454, 145, "N₀", 44, t.fg, { i: 1 }) + X(446, 344, "N₀/2", 40, t.fg, { i: 1 }) + X(a.p(1, 0)[0], 580, "t½", 44, t.fg, { i: 1 }) + X(a.p(2, 0)[0], 580, "2t½", 44, t.fg, { i: 1 });
    const c = [220, 330]; [[0, 0], [44, 8], [-42, 14], [20, -42], [-24, -40], [22, 46], [-22, 50], [62, -34], [-62, -26]].forEach(([x, y], i) => { s += C(c[0] + x, c[1] + y, 32, i % 2 ? t.ac : t.ac2, t.a, 5); });
    return s + arrow(145, 235, 85, 150, t.fg, 6, 22) + arrow(300, 250, 350, 175, t.fg, 6, 22) + arrow(215, 435, 215, 525, t.fg, 6, 22);
  }],
  physics: ["blue", (t) => {
    const o = [600, 90], l = 390, q = (d) => [o[0] + l * Math.sin((d * Math.PI) / 180), o[1] + l * Math.cos((d * Math.PI) / 180)]; let s = L(400, 90, 800, 90, t.fg, 14);
    for (let x = 420; x <= 780; x += 40) s += L(x, 84, x + 24, 58, t.ac2, 5);
    const arc = []; for (let d = -38; d <= 38; d += 2) arc.push(q(d)); s += P(path(arc), t.soft, 6, "none", 'stroke-dasharray="4 18"') + L(...o, ...q(0), t.soft, 5, dash);
    for (const d of [-38, -20, 0, 20]) s += L(...o, ...q(d), t.ac2, 3, 'opacity=".45"') + C(...q(d), 40, t.ac2, "none", 0, 'opacity=".35"');
    return s + L(...o, ...q(38), t.fg, 7) + C(...q(38), 50, t.ac) + X(640, 232, "θ", 48, t.fg, { i: 1 }) + X(215, 260, "T₀ = 2π√(ℓ/g)", 52, t.fg, { i: 1 });
  }],

  /* ── علوم ── */
  protein: ["light", (t) => {
    /* AUG AAA GGC UUU → Met Lys Gly Phe */
    const cod = ["AUG", "AAA", "GGC", "UUU", "UAA"], aa = ["Met", "Lys", "Gly", "Phe"], x0 = 150, w = 180, y = 455; let s = `<ellipse cx="600" cy="365" rx="285" ry="165" fill="${t.soft}"/><ellipse cx="600" cy="500" rx="245" ry="72" fill="${t.ac}" opacity=".85"/>` + R(90, y - 14, 1020, 28, 14, t.fg);
    cod.forEach((c, i) => { const x = x0 + i * w; s += R(x, y - 34, 164, 68, 16, i === 4 ? t.ac2 : t.card, t.fg, 5) + N(x + 82, y + 16, c, 44, t.on, { f: "Consolas" }); });
    const pos = [[250, 170], [392, 120], [540, 150], [682, 210]];
    s += P(path(pos), t.fg, 9) + L(682, 210, 772, 385, t.fg, 8); pos.forEach((p, i) => { s += C(...p, 58, i ? AMB : BLUE, t.fg, 5) + N(p[0], p[1] + 13, aa[i], 36, i ? INK : "#fff"); });
    return s + P("M740 335Q772 300 804 335L804 390H740Z", t.fg, 6, "#fff") + N(772, 378, "AAA", 28, t.on, { f: "Consolas" });
  }],
  dna: ["blue", (t) => {
    let s = ""; const A1 = [], B = [], y = 315, r = 150; for (let x = 60; x <= 1140; x += 6) { const k = ((x - 60) / 1080) * 4.5 * Math.PI; A1.push([x, y + r * Math.sin(k)]); B.push([x, y - r * Math.sin(k)]); }
    const cs = [AMB, "#fff", "#C9D2FF", "#8FA0FF"]; let j = 0;
    for (let x = 84; x <= 1130; x += 40) { const k = ((x - 60) / 1080) * 4.5 * Math.PI, h = r * Math.sin(k); if (Math.abs(h) < 26) continue; const p = j++ % 2; s += L(x, y + h, x, y, cs[p ? 0 : 2], 13) + L(x, y - h, x, y, cs[p ? 1 : 3], 13); }
    return s + P(path(A1), t.fg, 17) + P(path(B), t.ac, 17);
  }],

  /* ── فلسفة ولغات وإنسانيّات ── */
  dialectic: ["amber", (t) => C(455, 315, 205, t.ac) + C(745, 315, 205, t.card) + `<path d="M600 170A205 205 0 0 1 600 460A205 205 0 0 1 600 170Z" fill="${t.fg}"/>`
    + X(375, 350, "+", 130, "#fff", { w: 700 }) + X(825, 350, "−", 130, t.fg, { w: 700 }) + X(600, 358, "=", 120, t.ac2, { w: 700 })],
  philosophy: ["night", (t) => L(600, 130, 600, 500, t.fg, 13) + `<path d="M470 520H730L700 480H500Z" fill="${t.fg}"/>` + L(300, 210, 900, 150, t.ac, 14) + C(600, 180, 24, t.ac)
    + L(300, 210, 215, 390, t.ac2, 5) + L(300, 210, 385, 390, t.ac2, 5) + L(900, 150, 815, 330, t.ac2, 5) + L(900, 150, 985, 330, t.ac2, 5)
    + `<path d="M195 390H405Q390 470 300 470Q210 470 195 390Z" fill="${t.ac2}"/><path d="M795 330H1005Q990 410 900 410Q810 410 795 330Z" fill="${t.ac2}"/>`
    + X(300, 372, "؟", 130, t.ac, { f: "Arial", w: 700 }) + X(900, 314, "!", 120, t.fg, { w: 700 })],
  writing: ["light", (t) => sheet(330, 65, 480, 500, t, -4, X(400, 165, "Dear friend,", 54, t.ac, { i: 1, a: "start" }) + X(400, 250, "First,", 42, t.on, { a: "start", w: 700 }) + L(545, 238, 740, 238, "#C6CEF5", 9) + L(400, 285, 700, 285, "#C6CEF5", 9) + X(400, 355, "Moreover,", 42, t.on, { a: "start", w: 700 }) + L(650, 343, 740, 343, "#C6CEF5", 9) + L(400, 390, 740, 390, "#C6CEF5", 9) + X(400, 460, "Finally,", 42, t.on, { a: "start", w: 700 }) + L(595, 448, 740, 448, "#C6CEF5", 9) + L(400, 495, 620, 495, "#C6CEF5", 9))
    + `<g transform="rotate(35 900 380)">${R(872, 170, 56, 300, 10, AMB)}${R(872, 140, 56, 50, 12, INK)}<path d="M872 470H928L900 535Z" fill="#fff"/><path d="M889 510H911L900 535Z" fill="${INK}"/></g>`],
  choose: ["amber", (t) => {
    const s = R(585, 90, 30, 480, 12, t.fg), sg = (y, d, c, i) => { const x = d > 0 ? 600 : 240, w = 360, e = d > 0 ? [[x - 60, y], [x + w - 60, y], [x + w + 10, y + 50], [x + w - 60, y + 100], [x - 60, y + 100]] : [[x + w + 60, y], [x + 60, y], [x - 10, y + 50], [x + 60, y + 100], [x + w + 60, y + 100]]; return `<path d="${path(e, true)}" fill="${c}"/>` + i(d > 0 ? 745 : 440, y + 50); };
    return s + sg(120, 1, t.ac, (x, y) => R(x - 12, y - 30, 24, 60, 5, "#fff") + R(x - 30, y - 12, 60, 24, 5, "#fff")) + sg(250, -1, t.card, (x, y) => X(x, y + 20, "&lt;/&gt;", 60, t.fg, { f: "Consolas", w: 700 })) + sg(380, 1, t.fg, (x, y) => P(`M${x - 40} ${y + 28}V${y - 5}L${x} ${y - 30}L${x + 40} ${y - 5}V${y + 28}M${x - 14} ${y + 28}V${y + 2}H${x + 14}V${y + 28}`, AMB, 8));
  }],
  arabic: ["amber", (t) => `<path d="M600 190Q420 110 190 160V500Q420 450 600 530Q780 450 1010 500V160Q780 110 600 190Z" fill="${t.card}"/>` + L(600, 190, 600, 530, t.soft, 6) + X(805, 390, "ض", 250, t.ac, { f: "Arial", w: 700 }) + L(265, 235, 530, 260, "#C6CEF5", 11) + L(265, 295, 530, 320, "#C6CEF5", 11) + L(265, 355, 530, 380, "#C6CEF5", 11) + L(400, 428, 530, 440, "#C6CEF5", 11)],
  languages: ["night", (t) => {
    const b = (x, y, w, h, c, tx, k, tail) => R(x, y, w, h, 40, c) + `<path d="${tail}" fill="${c}"/>` + X(x + w / 2, y + h / 2 + 24, tx, 72, k, { i: 1, w: 700 });
    return b(140, 95, 420, 170, t.ac, "Bonjour", INK, "M220 240V330L310 250Z") + b(650, 170, 400, 170, BLUE, "Hello", "#fff", "M960 320V410L870 330Z") + b(330, 375, 400, 170, "#fff", "¡Hola!", INK, "M650 520V600L560 530Z");
  }],
  history: ["light", (t) => {
    const c = [840, 270], r = 185; let s = C(...c, r, t.ac) + `<g fill="none" stroke="#fff" stroke-width="5" opacity=".75">` + [60, 125].map((x) => `<ellipse cx="${c[0]}" cy="${c[1]}" rx="${x}" ry="${r}"/>`).join("") + `</g>`;
    for (const d of [-0.55, 0, 0.55]) { const h = r * Math.sqrt(1 - d * d); s += L(c[0] - h, c[1] + d * r, c[0] + h, c[1] + d * r, "#fff", 5, 'opacity=".75"'); }
    s += P("M735 60A235 235 0 1 0 985 462", t.fg, 9) + L(840, 505, 840, 540, t.fg, 10) + L(760, 545, 920, 545, t.fg, 14);
    s += L(215, 90, 215, 545, t.fg, 9);
    [["1945", 140], ["1954", 270], ["1956", 380], ["1962", 500]].forEach(([y, v], i) => { s += C(215, v, i === 3 ? 24 : 18, i === 3 ? AMB : t.card, t.fg, 7) + N(275, v + 20, y, 58, i === 3 ? t.ac : t.fg, { a: "start" }); });
    return s;
  }],
  islamic: ["blue", (t) => {
    const star = (x, y, r, c, w) => { const o = []; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, k = i % 2 ? r * 0.7654 : r; o.push([x + k * Math.cos(a), y + k * Math.sin(a)]); } return P(path(o, true), c, w); };
    let s = `<g opacity=".55">`; for (let i = -1; i < 7; i++) for (let j = 0; j < 4; j++) s += star(60 + i * 216, -9 + j * 216, 108, t.soft, 5); s += `</g>`;
    return s + C(600, 315, 262, t.a) + star(600, 315, 240, t.ac, 11) + star(600, 315, 176, t.fg, 7) + star(600, 315, 104, t.ac, 7) + C(600, 315, 34, t.ac);
  }],

  /* ── منهجيّة ونفسيّة ── */
  start: ["light", (t) => {
    let s = R(270, 70, 660, 490, 34, t.card) + `<path d="M270 104Q270 70 304 70H896Q930 70 930 104V170H270Z" fill="${t.ac}"/>` + R(400, 40, 24, 70, 12, t.fg) + R(776, 40, 24, 70, 12, t.fg);
    for (let i = 0; i < 14; i++) { const c = 6 - (i % 7), x = 330 + c * 82, y = 265 + (i >= 7 ? 160 : 0), on = i < 3; s += R(x - 8, y - 50, 66, 100, 16, i === 0 ? AMB : on ? "#D5DCFF" : "#EEF1FF") + N(x + 25, y + 15, i + 1, 40, t.on); }
    return s;
  }],
  average: ["night", (t) => {
    let s = R(170, 55, 380, 520, 40, t.card) + R(205, 92, 310, 120, 18, t.a) + X(495, 178, "14.25", 82, t.ac, { f: "Consolas", a: "end", w: 700 });
    ["7", "8", "9", "×", "4", "5", "6", "÷", "1", "2", "3", "+", "0", ".", "=", ""].forEach((k, i) => { if (!k) return; const x = 205 + (i % 4) * 80, y = 238 + Math.floor(i / 4) * 80, op = i % 4 === 3 || k === "="; s += R(x, y, k === "=" ? 150 : 68, 66, 14, op ? BLUE : TINT) + N(x + (k === "=" ? 75 : 34), y + 46, k, 38, op ? "#fff" : INK); });
    return s + X(860, 270, "Σ (n × c)", 82, t.fg, { i: 1 }) + L(660, 315, 1060, 315, t.ac, 9) + X(860, 410, "Σ c", 82, t.fg, { i: 1 });
  }],
  tools: ["blue", (t) => {
    const b = (i, c, g) => { const x = 245 + (i % 3) * 250, y = 65 + Math.floor(i / 3) * 260; return R(x, y, 210, 220, 36, c) + g(x + 105, y + 110); };
    return b(0, "#fff", (x, y) => C(x, y, 62, "none", BLUE, 11) + L(x, y, x, y - 40, INK, 10) + L(x, y, x + 28, y + 14, INK, 10)) + b(1, AMB, (x, y) => [0, 1, 2].map((k) => R(x - 62 + k * 46, y + 55 - (k + 1) * 38, 32, (k + 1) * 38, 7, INK)).join("")) + b(2, INK, (x, y) => check(x - 10, y + 5, 46, AMB, 18))
      + b(3, INK, (x, y) => P(`M${x - 60} ${y + 45}L${x - 15} ${y - 5}L${x + 15} ${y + 20}L${x + 62} ${y - 45}`, "#C9D2FF", 13)) + b(4, "#fff", (x, y) => R(x - 58, y - 30, 90, 80, 12, "#AEB9F2") + R(x - 30, y - 55, 90, 80, 12, BLUE) + X(x + 15, y + 5, "?", 58, "#fff", { w: 700 })) + b(5, AMB, (x, y) => P(`M${x - 50} ${y - 58}H${x + 50}V${y + 58}L${x} ${y + 18}L${x - 50} ${y + 58}Z`, INK, 11, "#fff"));
  }],
  recall: ["night", (t) => {
    /* منحنى النسيان: كلّ مراجعة ترفع التذكّر وتُبطئ النسيان */
    const a = axes(170, 530, 90, 400, -0.2, 10.4, -0.05, 1.15), rv = [[0, 1.1], [1.6, 2.6], [4, 6], [7.2, 13]]; let s = a.draw(t.soft) + P(path(a.curve((x) => Math.exp(-x / 1.1), 0, 9.6)), t.ac2, 6, "none", 'stroke-dasharray="16 14"');
    rv.forEach(([x0, k], i) => { const e = i < 3 ? rv[i + 1][0] : 9.8, g = (x) => Math.exp(-(x - x0) / k); s += P(path(a.curve(g, x0, e, 60)), t.ac, 12); if (i < 3) s += L(...a.p(e, g(e)), ...a.p(e, 1), t.fg, 6, dash); s += C(...a.p(x0, 1), 17, t.fg); });
    return s;
  }],
  planner: ["amber", (t) => {
    let s = R(220, 75, 760, 480, 32, t.card); const c = [BLUE, INK, AMB, "#AEB9F2"];
    for (let d = 0; d < 6; d++) s += C(300 + d * 120, 128, 13, INK);
    const pl = [[0, 170, 120, 0], [0, 305, 80, 2], [0, 400, 110, 3], [1, 170, 80, 1], [1, 265, 130, 3], [1, 410, 100, 0], [2, 170, 150, 2], [2, 335, 90, 0], [3, 170, 100, 3], [3, 285, 100, 0], [3, 400, 110, 1], [4, 170, 90, 0], [4, 275, 130, 1], [4, 420, 90, 2], [5, 170, 200, 3]];
    return s + pl.map(([d, y, h, k]) => R(252 + d * 120, y, 96, h, 16, c[k])).join("") + check(720 + 180, 450, 36, BLUE, 14);
  }],
  sleep: ["night", (t) => [[180, 120], [300, 230], [150, 420], [560, 90], [640, 210], [1060, 110], [980, 230]].map(([x, y], i) => C(x, y, i % 2 ? 5 : 8, i % 3 ? t.ac2 : t.fg)).join("") + `<path d="M470 120A200 200 0 1 0 560 440A165 165 0 0 1 470 120Z" fill="${t.ac}"/>`
    + `<path d="M850 300C800 262 720 285 712 372C704 465 775 552 826 545C842 542 858 542 874 545C925 552 996 465 988 372C980 285 900 262 850 300Z" fill="${BLUE}"/>` + P("M850 300Q850 250 880 222", t.fg, 11) + `<path d="M880 262Q925 205 985 228Q945 280 880 262Z" fill="${t.ac2}"/>` + P("M752 370Q758 330 792 322", "#fff", 10, "none", 'opacity=".7"')],
  hard: ["light", (t) => {
    let s = ""; for (let i = 0; i < 6; i++) s += R(190 + i * 135, 500 - i * 66, 135, 70 + i * 66, 10, i === 5 ? AMB : i % 2 ? BLUE : "#5B6BEA");
    return s + L(932, 170, 932, 60, t.fg, 9) + `<path d="M936 62L1030 92L936 122Z" fill="${BLUE}"/>` + P("M257 460L392 394L527 328L662 262L797 196", t.fg, 8, "none", 'stroke-dasharray="4 20"') + C(257, 474, 24, t.fg);
  }],
  papers: ["blue", (t) => [["2024", -10, 160, 115], ["2025", 0, 430, 85]].map(([y, r, x, v]) => sheet(x, v, 300, 420, t, r, N(x + 150, v + 90, y, 64, BLUE) + lines(x + 45, v + 145, 210, 6, 42, "#C6CEF5", [2, 5]))).join("") + sheet(705, 95, 320, 440, t, 10, R(705, 95, 320, 130, 22, AMB) + N(865, 185, "2026", 76, INK) + lines(750, 285, 230, 5, 46, "#C6CEF5", [2, 4]))],
  errors: ["amber", (t) => {
    let s = ""; for (let i = 0; i < 9; i++) { const x = 330 + (i % 3) * 190, y = 60 + Math.floor(i / 3) * 175, ok = i === 4; s += R(x, y, 160, 150, 28, ok ? BLUE : t.card) + (ok ? check(x + 72, y + 78, 36, "#fff", 16) : cross(x + 80, y + 75, 27, INK, 15)); } return s;
  }],
  month: ["blue", (t) => {
    const c = [600, 315], r = 215; let s = ""; for (let i = 0; i < 30; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 30, k = i < 21; s += L(c[0] + (r - 34) * Math.cos(a), c[1] + (r - 34) * Math.sin(a), c[0] + (r + 34) * Math.cos(a), c[1] + (r + 34) * Math.sin(a), k ? t.soft : t.ac, 17); }
    return s + N(600, 375, "30", 170, t.fg);
  }],
  examday: ["light", (t) => {
    const c = [410, 315]; let s = C(...c, 225, t.fg) + C(...c, 198, t.card); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; s += L(c[0] + 165 * Math.sin(a), c[1] - 165 * Math.cos(a), c[0] + 182 * Math.sin(a), c[1] - 182 * Math.cos(a), t.fg, i % 3 ? 6 : 12); }
    const h = ((8.5 * 30) * Math.PI) / 180; s += L(...c, c[0] + 95 * Math.sin(h), c[1] - 95 * Math.cos(h), t.fg, 15) + L(...c, c[0], c[1] + 145, t.ac, 11) + C(...c, 16, AMB);
    return s + sheet(715, 130, 330, 225, t, 3, C(790, 215, 38, "#AEB9F2") + `<path d="M735 312Q738 262 790 262Q842 262 845 312Z" fill="#AEB9F2"/>` + lines(880, 190, 130, 4, 38, "#C6CEF5", [1, 3])) + `<g transform="rotate(-8 880 470)">${R(700, 445, 300, 40, 8, BLUE)}${R(690, 445, 44, 40, 8, INK)}<path d="M1000 445L1065 465L1000 485Z" fill="${AMB}"/></g>`;
  }],
  graded: ["night", (t) => sheet(390, 55, 420, 520, t, -5, C(705, 150, 62, "none", BLUE, 9) + N(705, 170, "16", 58, BLUE) + lines(440, 130, 160, 2, 46, "#C6CEF5", [1]) + [255, 335, 415, 495].map((y, i) => (i === 2 ? cross(475, y, 18, "#E59A00", 11) : check(470, y, 22, BLUE, 11)) + L(535, y, i === 2 ? 660 : 755, y, i === 2 ? AMB : "#C6CEF5", i === 2 ? 26 : 10)).join("")) + P("M870 470L950 385L985 420L1060 290", t.ac, 13) + arrow(1035, 334, 1085, 215, t.ac, 13, 40)],
  calm: ["blue", (t) => {
    const o = []; for (let x = 60; x <= 1140; x += 3) { const k = Math.max(0, 1 - (x - 60) / 620), y = 315 - k * 175 * Math.sin((x - 60) * 0.115) * (0.7 + 0.3 * Math.sin(x * 0.05)) - (1 - k) * 34 * Math.sin((x - 60) * 0.0145); o.push([x, y]); }
    return [230, 175, 120].map((r, i) => C(890, 315, r, t.fg, "none", 0, `opacity="${0.07 + i * 0.04}"`)).join("") + P(path(o), t.fg, 11) + C(890, 315 - 34 * Math.sin(830 * 0.0145), 24, t.ac);
  }],
};

const want = process.argv.slice(2), out = "public/blog/art"; mkdirSync(out, { recursive: true });
for (const [name, [th, draw]] of Object.entries(A)) {
  if (want.length && !want.includes(name)) continue;
  const t = T[th], svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.a}"/><stop offset="1" stop-color="${t.b}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${draw(t)}</svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(`${out}/${name}.webp`);
}
console.log(Object.keys(A).length, "أغلفة");
