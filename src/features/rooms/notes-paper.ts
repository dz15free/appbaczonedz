"use client";

import { pdfOf, type PdfPage } from "@/lib/pdf";

/* مطويّة الدرس ورقاً: صفحات A4 لا يُقطع فيها سطر ولا بطاقة ولا صفّ جدول.
   منها ملفّ PDF، ومنها ما يُنسخ إلى الكرّاس. */

/* المتصفّح نفسه يرسم الصفحة (SVG فيه HTML)، فيبقى اتّجاه العربية وأرقام القوائم
   والمعادلات كما على الشاشة. الصورة معزولة عن الموقع: كلّ ما تحتاجه من تنسيق
   وخطوط يُوضع بداخلها. */
const FONT = '"IBM Plex Sans Arabic", sans-serif';
const AR = "U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200E, U+2010-2011, U+FB50-FDFF, U+FE70-FEFC";
const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
const CSS = `
*{box-sizing:border-box}
.np{width:794px;height:1123px;padding:40px 56px 28px;background:#fff;display:flex;flex-direction:column;direction:rtl;color:#12163A;font:400 15.5px/1.9 ${FONT};overflow-wrap:anywhere}
.np>header{flex:none;display:flex;justify-content:space-between;align-items:center;gap:20px;padding-bottom:12px;margin-bottom:20px;border-bottom:2px solid #3044E0;font-size:14px;line-height:1.5;font-weight:700}
.np>header span{color:#3044E0}
.np>footer{flex:none;padding-top:10px;font-size:13px;line-height:1.5;color:#535B82;text-align:center}
.b{flex:1;min-height:0}
.b>:first-child{margin-top:0}
p{margin:0 0 .62em}
h1,h2,h3,h4{font-weight:700;margin:1em 0 .35em;line-height:1.4;font-size:1em}
h1{font-size:1.62em;line-height:1.35;margin:0 0 .5em}h2{font-size:1.26em;color:#2433B8;margin:1.1em 0 .4em}h3{font-size:1.1em}
b,strong{font-weight:700}a{color:#2433B8}
ul,ol{margin:.4em 0 .7em;padding:0;padding-inline-start:1.7em}ul{list-style:disc}ol{list-style:decimal}li{margin:.25em 0}li::marker{color:#3044E0;font-weight:700}
hr{border:0;border-top:1px solid #C9D0EA;margin:1.2em 0}
mark{border-radius:4px;padding:0 3px}
pre{direction:ltr;text-align:left;white-space:pre-wrap;background:#F4F6FD;border-radius:10px;padding:.8em 1em;font:.88em/1.7 monospace}
img{max-width:100%;max-height:820px;border-radius:8px}
table{width:100%;border-collapse:collapse;margin:.8em 0;font-size:.95em;line-height:1.7}
td,th{border:1px solid #C9D0EA;padding:6px 10px;text-align:start}th{background:#EEF1FF;font-weight:700}
blockquote{margin:.9em 0;padding:.7em 1.05em;border-radius:12px;background:#F2F4FC}
blockquote>:last-child{margin-bottom:0}
blockquote[data-k]::before{display:block;font-weight:700;font-size:.88em;line-height:1.5;margin-bottom:.3em}
[data-k=def]{background:#E8ECFF}[data-k=def]::before{content:"تعريف";color:#2433B8}
[data-k=law]{background:#1B2360;color:#fff}[data-k=law]::before{content:"قانون";color:#FFD88A}[data-k=law] :is(a,h1,h2,h3,h4){color:#fff}
[data-k=ex]::before{content:"مثال";color:#535B82}
[data-k=warn]{background:#FFF3D6}[data-k=warn]::before{content:"انتبه";color:#8A5A00}
[data-k=task]{background:#fff;box-shadow:inset 0 0 0 1.5px #8E9BFF}[data-k=task]::before{content:"تمرين";color:#2433B8}
.bz-eqn{display:inline-block;direction:ltr;unicode-bidi:isolate;vertical-align:middle;padding:0 3px}
.bz-eqn.is-block{display:block;text-align:center;margin:.5em 0}
`;

const asked = new Map<string, Promise<Response>>();
const get = (url: string) => {
  let p = asked.get(url);
  if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r; }); asked.set(url, p); p.catch(() => asked.delete(url)); }
  return p.then((r) => r.clone());
};
const dataUrl = async (url: string) => {
  const b = await (await get(url)).blob();
  return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b); });
};
const face = (family: string, src: string, weight: string, style = "normal", range = "") =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url(${src}) format("woff2")${range ? `;unicode-range:${range}` : ""}}`;

/** خطوط الصفحة، ومن خطوط المعادلات ما استُعمل فعلاً */
async function fonts(root: ParentNode, katex: string): Promise<string> {
  const plex = [400, 700].flatMap((w) => [["arabic", AR], ["latin", ""]].map(async ([n, range]) =>
    face(`IBM Plex Sans Arabic${n === "latin" ? " L" : ""}`, await dataUrl(`/fonts/plex-arabic-${n}-${w}.woff2`), w === 400 ? "400" : "600 900", "normal", range)));
  const used = new Set<string>();
  root.querySelectorAll(".katex, .katex *").forEach((e) => {
    const c = getComputedStyle(e);
    used.add(`${c.fontFamily.split(",")[0].replace(/["']/g, "").trim()}|${Number(c.fontWeight) >= 600 ? 700 : 400}|${c.fontStyle}`);
  });
  const math = [...katex.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(async ([, f]) => {
    const family = /font-family:\s*["']?([\w-]+)/.exec(f)?.[1] ?? "", style = /font-style:\s*(\w+)/.exec(f)?.[1] ?? "normal";
    const weight = /font-weight:\s*(\w+)/.exec(f)?.[1] === "700" ? 700 : 400, file = /url\(["']?([^)"']+\.woff2)/.exec(f)?.[1];
    if (!file || !used.has(`${family}|${weight}|${style}`)) return "";
    return face(family, await dataUrl(KATEX + file), String(weight), style);
  });
  return (await Promise.all([...plex, ...math])).join("");
}

/** هل ظهرت الكتابة؟ الخطوط داخل الصورة تجهز بعدها بلحظات، فننظر إلى اسم المنصّة والعنوان ورقم الصفحة */
function inked(cx: CanvasRenderingContext2D, pageH: number): boolean {
  const dark = (x: number, y: number, w: number, h: number) => {
    const d = cx.getImageData(x, y, w, h).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 170 && d[i + 1] < 170) return true;
    return false;
  };
  return dark(112, 84, 160, 36) && dark(1276, 84, 200, 36) && dark(700, pageH - 90, 190, 34);
}

async function draw(el: HTMLElement, css: string, h: number): Promise<HTMLImageElement> {
  const box = document.createElement("div");
  const st = document.createElement("style");
  st.textContent = css;
  box.append(st, el.cloneNode(true));
  const xml = new XMLSerializer().serializeToString(box);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${h * 2}" viewBox="0 0 ${W} ${h}"><foreignObject width="${W}" height="${h}">${xml}</foreignObject></svg>`)}`;
  await img.decode();
  return img;
}

const W = 794, H = 1123;   // A4 بـ96 نقطة

export interface PaperPage { img: string; text: string }

/**
 * يوزّع محتوى المطويّة على صفحات. ما لا يسعه الباقي ينتقل كاملاً إلى الصفحة
 * التالية، والعنوان لا يبقى وحده في الذيل. والقائمة أو الجدول الأطول من صفحة
 * ينقسم بين عناصره.
 */
function paginate(source: HTMLElement, title: string, host: ParentNode): HTMLElement[] {
  const pages: HTMLElement[] = [];
  let body!: HTMLElement;
  const add = () => {
    const p = document.createElement("div");
    p.className = "np";
    p.innerHTML = `<header><b></b><span>BacZone</span></header><div class="b"></div><footer></footer>`;
    p.querySelector("b")!.textContent = title;
    host.append(p);
    pages.push(p);
    body = p.querySelector<HTMLElement>(".b")!;
  };
  const over = () => body.scrollHeight > body.clientHeight + 1;
  const isHead = (n: Element | null) => !!n && /^H[1-4]$/.test(n.tagName);
  const next = () => {
    const last = body.lastElementChild;
    const carry = isHead(last) && body.childElementCount > 1 ? last : null;
    add();
    if (carry) body.append(carry);
  };
  const split = (el: HTMLElement) => {
    /* القائمة: عناصرها. الجدول: صفوفه، ويتكرّر صفّ العناوين */
    const table = el.tagName === "TABLE";
    const items = [...(table ? (el as HTMLTableElement).rows : el.children)];
    const head = table && items[0]?.querySelector("th") ? items.shift()! : null;
    let count = 1;
    let box!: HTMLElement, into!: Element;
    const open = () => {
      box = el.cloneNode(false) as HTMLElement;
      into = table ? box.appendChild(document.createElement("tbody")) : box;
      if (el.tagName === "OL") box.setAttribute("start", String(count));
      if (head) into.append(head.cloneNode(true));
      body.append(box);
    };
    open();
    const least = head ? 1 : 0;
    for (const it of items) {
      into.append(it);
      if (over() && into.childElementCount > least + 1) { it.remove(); next(); open(); into.append(it); }
      count++;
    }
  };

  add();
  for (const n of [...source.childNodes]) {
    if (n.nodeType === 3 && !n.textContent?.trim()) continue;
    let el: HTMLElement;
    if (n.nodeType === 1 && !/^(SPAN|B|STRONG|I|EM|U|A|MARK|FONT|CODE|SUB|SUP|S)$/.test((n as HTMLElement).tagName)) el = n as HTMLElement;
    else { el = document.createElement("p"); el.append(n); }
    body.append(el);
    if (!over()) continue;
    const parts = /^(UL|OL|TABLE)$/.test(el.tagName) ? el.querySelectorAll(":scope > li, tr").length : 0;
    /* قائمة أو جدول، وفي الصفحة متّسع: يبدأ هنا ويكمل في التالية */
    if (parts > 3 && el.offsetTop - body.offsetTop < body.clientHeight * 0.7) { el.remove(); split(el); continue; }
    if (body.childElementCount > 1) { el.remove(); next(); body.append(el); }
    if (over() && /^(UL|OL|TABLE|BLOCKQUOTE|DIV)$/.test(el.tagName) && el.querySelectorAll("li, tr, p").length > 1) { el.remove(); split(el); }
  }
  pages.forEach((p, i) => { p.querySelector("footer")!.textContent = `${i + 1} من ${pages.length}`; });
  return pages;
}

/** صفحات المطويّة صوراً. `render` يرسم المعادلات داخل العنصر */
export async function notesPages(html: string, title: string, render: (root: HTMLElement) => void): Promise<PaperPage[]> {
  const src = document.createElement("div");
  src.innerHTML = html;
  render(src);
  const katex = src.querySelector(".katex") ? await (await get(`${KATEX}katex.min.css`)).text() : "";
  /* الصور تدخل الصفحة نفسها، وما لا يُحمَّل يُحذف */
  await Promise.all([...src.querySelectorAll("img")].map(async (i) => {
    try { if (!i.src.startsWith("data:")) i.src = await dataUrl(i.src); await i.decode(); } catch { i.remove(); }
  }));
  const css = `${CSS.replaceAll(FONT, '"IBM Plex Sans Arabic", "IBM Plex Sans Arabic L", sans-serif')}${katex.replace(/@font-face\s*\{[^}]*\}/g, "")}`;

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:absolute;left:-10000px;top:0;width:${W}px;pointer-events:none`;
  const root = host.attachShadow({ mode: "open" });
  const st = document.createElement("style");
  st.textContent = css;
  root.append(st);
  document.body.append(host);
  try {
    await Promise.all(["400", "700"].map((w) => document.fonts.load(`${w} 16px "IBM Plex Sans Arabic"`, "سلام abc"))).catch(() => {});
    const pages = paginate(src, title, root);
    const all = (await fonts(root, katex)) + css;
    const out: PaperPage[] = [];
    for (const p of pages) {
      const b = p.querySelector<HTMLElement>(".b")!;
      const text = b.innerText.trim();
      const h = H + Math.max(0, b.scrollHeight - b.clientHeight);
      if (h > H) p.style.height = `${h}px`;
      let img = await draw(p, all, h);
      const o = document.createElement("canvas");
      o.width = W * 2; o.height = H * 2;
      const cx = o.getContext("2d");
      if (!cx) throw new Error("canvas");
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, o.width, o.height);
      /* فقرة أطول من ورقة كاملة: تُصغَّر الصفحة كي لا يضيع منها سطر */
      const k = H / h;
      for (let t = 0; ; t++) {
        cx.fillRect(0, 0, o.width, o.height);
        cx.drawImage(img, (o.width - o.width * k) / 2, 0, o.width * k, o.height);
        const ready = k < 1 ? t > 4 : inked(cx, o.height);
        if (ready && t) break;
        if (t > 40) throw new Error("fonts");
        await new Promise((r) => setTimeout(r, 80));
        if (t % 6 === 5) img = await draw(p, all, h);   // Safari لا يعيد رسم الصورة نفسها
      }
      out.push({ img: o.toDataURL("image/jpeg", 0.88), text });
      o.width = o.height = 0;
    }
    return out;
  } finally { host.remove(); }
}

const bytesOf = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));

export function notesPdf(pages: PaperPage[], title: string): Uint8Array {
  return pdfOf(pages.map((p): PdfPage => ({ jpeg: bytesOf(p.img), w: W * 2, h: H * 2 })), title);
}

export function pdfUrl(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:application/pdf;base64,${btoa(s)}`;
}
