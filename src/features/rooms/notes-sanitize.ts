/* ════════════════════════════════════════════════════════════
   🔒 تنقية ملاحظات الغرفة

   كلّ ما يصل من قاعدة البيانات أو من الحافظة أو من ملفّ Word يمرّ من
   هنا **قبل** أن يُوضع في الصفحة. الملاحظة يكتبها صاحب الغرفة، وصاحب
   الغرفة أيّ حساب: فلو عُرضت كما هي لاستطاع أن يضع فيها شيفرة تعمل عند
   كلّ من يفتح الغرفة (`<img onerror=…>`) وبحسابه هو.

   • القائمة بيضاء: وسوم وخصائص معروفة، وما عداها يسقط.
   • التحليل داخل `DOMParser`: مستند خامل، لا تُحمَّل فيه صورة ولا يعمل
     فيه `onerror`. (وضع النصّ في `div` ولو كان خارج الصفحة يشغّله.)
════════════════════════════════════════════════════════════ */

const ALLOWED = new Set([
  "P", "BR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL",
  "H1", "H2", "H3", "H4", "UL", "OL", "LI", "BLOCKQUOTE", "HR", "A", "MARK",
  "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "SUB", "SUP", "CODE", "PRE", "IMG",
  "FONT",
]);

/** تُحذف بمحتواها: نصّها شيفرة لا كلام */
const DROP = new Set([
  "SCRIPT", "STYLE", "TEMPLATE", "IFRAME", "OBJECT", "EMBED", "NOSCRIPT", "NOEMBED",
  "NOFRAMES", "TITLE", "META", "LINK", "BASE", "TEXTAREA", "XMP", "PLAINTEXT",
]);

/** ما يُبقى من لصق خارجي (Word وغيره) */
const PASTE_STYLE = /^(color|background-color|text-align|font-weight|font-style|text-decoration|font-size)$/;
/** ما يُبقى من ملاحظة محفوظة: يزيد ما يكتبه المحرّر نفسه (الإزاحة مثلاً) */
const STORED_STYLE = /^(color|background-color|background|text-align|font-weight|font-style|font-size|font-family|line-height|vertical-align|text-decoration(-line|-style|-color|-thickness)?|(margin|padding)(-(top|right|bottom|left|inline|inline-start|inline-end))?|border(-(width|style|color))?|list-style-type|direction)$/;
/** أحرف القيم المقبولة: بلا نقطتين ولا شرطة مائلة، فلا `url(…)` ولا روابط */
const SAFE_VALUE = /^[\w\s#%.,()"'+-]{1,200}$/;

function cleanStyle(value: string, allowed: RegExp): string {
  const keep: string[] = [];
  for (const part of value.split(";")) {
    const at = part.indexOf(":");
    if (at < 1) continue;
    const key = part.slice(0, at).trim().toLowerCase();
    const v = part.slice(at + 1).trim();
    if (!allowed.test(key) || !SAFE_VALUE.test(v)) continue;
    if (/mso-|expression|url|image|var\(|attr\(/i.test(v)) continue;
    if (/^(margin|padding)/.test(key) && v.includes("-")) continue;   // لا يخرج عن الورقة
    keep.push(`${key}:${v}`);
  }
  return keep.join(";");
}

function sanitizeTree(root: Element, stored: boolean): void {
  const doc = root.ownerDocument;
  const comments: Node[] = [];
  const walker = doc.createTreeWalker(root, 128 /* SHOW_COMMENT */);
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((c) => c.parentNode?.removeChild(c));

  const walk = (el: Element) => {
    if (DROP.has(el.tagName.toUpperCase())) { el.remove(); return; }

    /* المعادلة: نُعيد بناءها من أصلها وحده. لا نُبقي منها شيئاً آخر:
       الرسم يُبنى من `data-tex` عند العرض. */
    if (el.tagName === "SPAN" && el.classList.contains("bz-eqn")) {
      const eqn = doc.createElement("span");
      eqn.className = `bz-eqn${el.classList.contains("is-block") ? " is-block" : ""}`;
      eqn.setAttribute("data-tex", el.getAttribute("data-tex") ?? "");
      eqn.setAttribute("contenteditable", "false");
      el.replaceWith(eqn);
      return;
    }

    for (const child of Array.from(el.children)) walk(child);

    if (!ALLOWED.has(el.tagName)) {
      /* نستبدل العنصر بمحتواه بدل حذفه، فلا يضيع نصّ */
      el.replaceWith(...Array.from(el.childNodes));
      return;
    }

    for (const attr of Array.from(el.attributes)) {
      const n = attr.name.toLowerCase();
      const v = attr.value;
      let ok = false;
      if (n === "href") ok = el.tagName === "A" && /^(https?:|mailto:|#|\/)/i.test(v);
      else if (n === "src") ok = el.tagName === "IMG" && /^(https?:\/\/|data:image\/(png|jpe?g|gif|webp|bmp);)/i.test(v);
      else if (n === "colspan" || n === "rowspan" || n === "start") ok = /^\d{1,3}$/.test(v);
      else if (n === "alt") ok = true;
      else if (n === "data-k") ok = el.tagName === "BLOCKQUOTE" && /^(def|law|ex|warn|task)$/.test(v);
      else if (n === "dir") ok = /^(rtl|ltr|auto)$/i.test(v);
      else if (n === "align") ok = /^(left|right|center|justify)$/i.test(v);
      else if (n === "color") ok = stored && el.tagName === "FONT" && SAFE_VALUE.test(v);
      else if (n === "size") ok = stored && el.tagName === "FONT" && /^[+-]?\d$/.test(v);
      else if (n === "style") {
        const style = cleanStyle(v, stored ? STORED_STYLE : PASTE_STYLE);
        if (style) { el.setAttribute("style", style); ok = true; }
      }
      if (!ok) el.removeAttribute(attr.name);
    }
  };
  for (const child of Array.from(root.children)) walk(child);
}

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html").body;

/** ملاحظة محفوظة (منشورة أو مسودّة) → HTML آمن، بتنسيقها كما كُتب */
export function cleanStoredNotes(html: string): string {
  if (!html || typeof html !== "string") return "";
  const body = parse(html);
  sanitizeTree(body, true);
  return body.innerHTML;
}

/** لصق أو docx → HTML نظيف وآمن */
export function cleanExternalHtml(html: string): string {
  const body = parse(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<\/?o:p[^>]*>/gi, "")
      .replace(/<\/?xml[^>]*>/gi, ""),
  );
  sanitizeTree(body, false);
  /* فراغات Word: أسطر فارغة كثيرة تُفسد إيقاع المستند */
  body.querySelectorAll("p").forEach((p) => {
    if (!p.textContent?.trim() && !p.querySelector("img,.bz-eqn")) p.innerHTML = "<br>";
  });
  return body.innerHTML;
}
