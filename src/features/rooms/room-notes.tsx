"use client";

import { bzPrompt } from "@/components/ui/confirm";
import { toast } from "@/components/ui/toast";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getFullscreenHost } from "@/lib/fullscreen";
import { saveFile } from "@/lib/save-image";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBold, faItalic, faUnderline, faStrikethrough,
  faListUl, faListOl, faAlignRight, faAlignCenter, faAlignLeft, faAlignJustify,
  faQuoteRight, faMinus, faTable, faLink, faSquareRootVariable,
  faRotateLeft, faRotateRight, faEraser, faPalette,
  faHighlighter, faCircleInfo, faXmark, faIndent, faOutdent, faCheck,
  faPlus, faTrashCan, faChevronLeft, faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import {
  saveRoomNotes, listenRoomNotes, saveRoomNotesDraft, listenRoomNotesDraft,
} from "@/features/rooms/rooms";
import { useKatex } from "@/features/rooms/use-katex";
import { Glyph } from "@/features/rooms/qism/glyph";
import { COPY_EVENT, CopyPage, answersCopy } from "@/features/rooms/copy-page";
import { uploadRoomFile } from "@/features/rooms/room-file-client";
import { notesPages, notesPdf, pdfUrl } from "@/features/rooms/notes-paper";
import "@/features/rooms/notes.css";
import { cleanExternalHtml, cleanStoredNotes } from "@/features/rooms/notes-sanitize";
import { getRoomOverlayRoot } from "@/features/rooms/room-overlay";

/* ════════════════════════════════════════════════════════════
   مطويّة الدرس

   الأستاذ يكتب على الورقة نفسها كما في Word، ويضيف بطاقات (تعريف، قانون،
   مثال، انتبه، تمرين) ومعادلات وجداول. ما يكتبه مسودّة له وحده حتى ينشر.
   والتلميذ يقرأ آخر نسخة منشورة: يكبّر الخطّ، ينتقل بين العناوين، ينسخها
   إلى كرّاسه أو يحفظها PDF.

   المعادلة عنصر لا يُحرَّر بالمؤشّر، أصلها في `data-tex`. والمحتوى القديم
   (Markdown) يُحوَّل عند القراءة.
   ════════════════════════════════════════════════════════════ */

const MAX_CHARS = 180_000;   // حدّ عمليّ: ما بعده يُثقل التزامن الحيّ

/* ── تحويل Markdown القديم إلى HTML ── */
function legacyToHtml(src: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s: string) =>
    s
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/__(.+?)__/g, "<u>$1</u>")
      .replace(/==(.+?)==/g, "<mark>$1</mark>")
      .replace(/-&gt;/g, "→").replace(/=&gt;/g, "⇒").replace(/&lt;-/g, "←");

  let html = "";
  let inList = false;
  const closeList = () => { if (inList) { html += "</ul>"; inList = false; } };

  for (const line of src.split("\n")) {
    if (/^###\s+/.test(line)) { closeList(); html += `<h3>${inline(esc(line.replace(/^###\s+/, "")))}</h3>`; continue; }
    if (/^##\s+/.test(line)) { closeList(); html += `<h2>${inline(esc(line.replace(/^##\s+/, "")))}</h2>`; continue; }
    if (/^#\s+/.test(line)) { closeList(); html += `<h1>${inline(esc(line.replace(/^#\s+/, "")))}</h1>`; continue; }
    if (/^&gt;\s+|^>\s+/.test(line)) { closeList(); html += `<blockquote>${inline(esc(line.replace(/^>\s+/, "")))}</blockquote>`; continue; }
    if (/^---\s*$/.test(line)) { closeList(); html += "<hr/>"; continue; }
    if (/^[-*]\s+/.test(line)) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${inline(esc(line.replace(/^[-*]\s+/, "")))}</li>`;
      continue;
    }
    closeList();
    if (!line.trim()) { html += "<p><br></p>"; continue; }
    html += `<p>${inline(esc(line))}</p>`;
  }
  closeList();

  /* المعادلات القديمة `$…$` تتحوّل إلى عناصر معادلة حقيقية */
  html = html.replace(/\$\$([^$]+)\$\$/g, (_m, tex) => eqnHtml(String(tex).trim(), true));
  html = html.replace(/\$([^$\n]+)\$/g, (_m, tex) => eqnHtml(String(tex).trim(), false));
  return html || "<p><br></p>";
}

/** عنصر المعادلة كما يُخزَّن: الأصل في `data-tex`، والرسم يُبنى عند العرض */
function eqnHtml(tex: string, block: boolean) {
  const safe = tex.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<span class="bz-eqn${block ? " is-block" : ""}" data-tex="${safe}" contenteditable="false"></span>`;
}

/* ── رسم المعادلات داخل عنصر ── */
function renderEqns(root: HTMLElement | null) {
  if (!root) return;
  root.querySelectorAll<HTMLElement>(".bz-eqn").forEach((el) => {
    const tex = el.getAttribute("data-tex") ?? "";
    /* بلا KaTeX (شبكة مقطوعة أو CDN محجوب) نعرض الصيغة الخام لا فراغاً:
       فراغٌ في وسط الجملة يجعل الملاحظة تبدو ناقصة، والصيغة الخام على
       الأقلّ تُقرأ ويفهمها تلميذ الرياضيات. */
    if (!window.katex) {
      if (!el.textContent) { el.textContent = tex; el.classList.add("is-raw"); }
      return;
    }
    try {
      el.classList.remove("is-raw");
      window.katex.render(tex, el, {
        throwOnError: false,
        displayMode: el.classList.contains("is-block"),
        output: "html",
      });
    } catch {
      el.textContent = tex;
      el.classList.add("is-raw");
    }
  });
}

/** ينزع الرسم ويُبقي `data-tex` — فيُخزَّن المستند صغيراً ويُعاد رسمه */
function serialize(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll<HTMLElement>(".bz-eqn").forEach((el) => { el.innerHTML = ""; });
  return copy.innerHTML;
}

/* ── رموز جاهزة في نافذة المعادلة ── */
const SYMS: { l: string; t: string }[] = [
  { l: "x²", t: "^{2}" }, { l: "xⁿ", t: "^{n}" }, { l: "x₁", t: "_{1}" },
  { l: "√", t: "\\sqrt{}" }, { l: "a/b", t: "\\frac{a}{b}" },
  { l: "∑", t: "\\sum_{i=1}^{n}" }, { l: "∫", t: "\\int_{a}^{b}" },
  { l: "lim", t: "\\lim_{x \\to 0}" }, { l: "≤", t: "\\leq" }, { l: "≥", t: "\\geq" },
  { l: "≠", t: "\\neq" }, { l: "±", t: "\\pm" }, { l: "×", t: "\\times" },
  { l: "π", t: "\\pi" }, { l: "θ", t: "\\theta" }, { l: "Δ", t: "\\Delta" },
  { l: "λ", t: "\\lambda" }, { l: "μ", t: "\\mu" }, { l: "Ω", t: "\\Omega" },
  { l: "→", t: "\\rightarrow" }, { l: "∞", t: "\\infty" }, { l: "∂", t: "\\partial" },
  { l: "°", t: "^{\\circ}" }, { l: "⃗v", t: "\\vec{v}" },
];

const TEXT_COLORS = ["#12163A", "#3044E0", "#D92D3A", "#B45309", "#7C3AED", "#6B7280"];
const MARK_COLORS = ["#FFE9A8", "#DCE3FF", "#FFD6D9", "#E9DDFF", "#FFFFFF"];

const CARDS = [
  { k: "def", name: "تعريف", hint: "مفهوم أو مصطلح" },
  { k: "law", name: "قانون", hint: "علاقة أو قاعدة تُحفظ" },
  { k: "ex", name: "مثال", hint: "تطبيق محلول" },
  { k: "warn", name: "انتبه", hint: "خطأ شائع" },
  { k: "task", name: "تمرين", hint: "يحلّه التلميذ" },
] as const;

const escapeText = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** قالب درس: عناوين وبطاقات فارغة تُملأ. ما بقي فارغاً لا يصل إلى التلميذ */
const templateOf = (title: string) => {
  const card = (k: string) => `<blockquote data-k="${k}"><p><br></p></blockquote><p><br></p>`;
  return `<h1>${escapeText(title)}</h1><h2>أهداف الدرس</h2><ul><li><br></li></ul><h2>المفاهيم</h2>${card("def")}<h2>القوانين</h2>${card("law")}${card("ex")}${card("warn")}<h2>تطبيق</h2>${card("task")}`;
};

/** النسخة التي تُقرأ: بلا بطاقة فارغة ولا نقطة فارغة ولا عنوان لا شيء تحته */
function readable(html: string): string {
  if (!html) return "";
  const b = new DOMParser().parseFromString(html, "text/html").body;
  const bare = (e: Element) => !e.textContent?.trim() && !e.querySelector("img, .bz-eqn, table, hr");
  b.querySelectorAll("blockquote, li").forEach((e) => {
    if (!bare(e)) return;
    const after = e.nextElementSibling;
    if (e.tagName === "BLOCKQUOTE" && after?.tagName === "P" && bare(after)) after.remove();
    e.remove();
  });
  b.querySelectorAll("ul, ol").forEach((e) => { if (!e.children.length) e.remove(); });
  const rank = (e: Element | null) => (e && /^H[1-4]$/.test(e.tagName) ? Number(e.tagName[1]) : 0);
  [...b.querySelectorAll("h2, h3, h4")].reverse().forEach((h) => {
    let n = h.nextElementSibling;
    while (n && n.tagName === "P" && bare(n)) n = n.nextElementSibling;
    const r = rank(n);
    if (!n || (r && r <= rank(h))) h.remove();
  });
  b.querySelectorAll("blockquote + p").forEach((e) => { if (bare(e)) e.remove(); });
  /* الفراغ في آخر الورقة */
  while (b.lastElementChild && /^(P|DIV)$/.test(b.lastElementChild.tagName) && bare(b.lastElementChild)) b.lastElementChild.remove();
  return b.innerHTML;
}

const SIZES = [0.9, 1, 1.15, 1.3, 1.5];
const SIZE_KEY = "bz-notes-size";

export function RoomNotes({
  roomId, isOwner, roomName, canEdit,
}: {
  roomId: string;
  isOwner: boolean;
  roomName: string;
  /** الأستاذ أو مشرف الغرفة — مَن يملك حقّ الكتابة */
  canEdit?: boolean;
}) {
  const editable = isOwner && (canEdit ?? true);
  const [html, setHtml] = useState("");
  /** آخر نسخة **منشورة** — بها نعرف إن كانت المسودّة تحمل جديداً */
  const [published, setPublished] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [publishing, setPublishing] = useState(false);
  const [notesError, setNotesError] = useState("");
  /** ما يجري تجهيزه ورقاً الآن */
  const [paper, setPaper] = useState<null | "pdf" | "files" | "book">(null);
  const [blankSheet, setBlankSheet] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [size, setSize] = useState(1);
  const [menu, setMenu] = useState<null | "card" | "tools" | "more" | "toc">(null);
  const [toc, setToc] = useState<{ t: string; l: string }[]>([]);
  const copyPage = useContext(CopyPage);
  const [preview, setPreview] = useState(!editable);
  const [eqnOpen, setEqnOpen] = useState<null | { tex: string; block: boolean; el?: HTMLElement }>(null);
  const [docxBusy, setDocxBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [tooBig, setTooBig] = useState(false);

  const edRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typing = useRef(false);
  const htmlRef = useRef("");
  const publishedRef = useRef<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const publishedLoaded = useRef(false);
  const cardBtn = useRef<HTMLButtonElement>(null);
  const toolsBtn = useRef<HTMLButtonElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const tocBtn = useRef<HTMLButtonElement>(null);
  const savedRange = useRef<Range | null>(null);
  const katexReady = useKatex();

  const setEditorValue = useCallback((next: string) => {
    htmlRef.current = next;
    setHtml(next);
    if (edRef.current && edRef.current.innerHTML !== next) {
      edRef.current.innerHTML = next || "<p><br></p>";
      renderEqns(edRef.current);
    }
  }, []);

  /* ── المزامنة ──
     🐛 كان التلميذ يرى الكتابة **حرفاً بحرف**: الأخطاء المطبعية، والجملة
        نصفها، والفكرة تُكتب ثمّ تُمحى. الآن:

     • التلميذ يستمع للنسخة **المنشورة** وحدها.
     • الأستاذ والمشرفون يستمعون للمسودّة (وأوّل مرّة: ينسخونها من
       المنشور إن لم تكن هناك مسودّة بعد) — فيبقون متزامنين بينهم
       ويرى الأستاذ عمله على أيّ جهاز يدخل منه. */
  /* 🔒 ما يأتي من القاعدة كتبه غيرك: يُنقّى دائماً قبل أن يُعرض أو يدخل
     المحرّر (انظر notes-sanitize). */
  const norm = (raw: string) => (!raw ? "" : cleanStoredNotes(/^\s*</.test(raw) ? raw : legacyToHtml(raw)));

  useEffect(() => {
    publishedLoaded.current = false;
    publishedRef.current = null;
    draftRef.current = null;
    typing.current = false;
    setEditorValue("");
    setPublished(null);

    const unsub = listenRoomNotes(roomId, (raw) => {
      const next = norm(raw), had = publishedLoaded.current, was = publishedRef.current;
      publishedLoaded.current = true;
      publishedRef.current = next;
      setPublished(next);
      if (!editable && !typing.current) {
        if (had && next && next !== was) setFresh(true);
        setEditorValue(next);
      } else if (editable && !typing.current && draftRef.current === null) {
        /* لا مسودّة: يفتح الأستاذ آخر نسخة منشورة، لا محرّراً فارغاً. */
        setEditorValue(next);
      }
    });
    return () => { if (typeof unsub === "function") unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, editable, setEditorValue]);

  useEffect(() => {
    if (!editable) return;
    draftRef.current = null;
    const unsub = listenRoomNotesDraft(roomId, (raw) => {
      if (typing.current) return;
      const next = raw === null ? null : norm(raw);
      draftRef.current = next;
      if (next !== null) {
        setEditorValue(next);
      } else if (publishedLoaded.current) {
        setEditorValue(publishedRef.current ?? "");
      }
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, editable, setEditorValue]);

  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(false), 6000);
    return () => clearTimeout(t);
  }, [fresh, published]);
  useEffect(() => { try { const n = Number(localStorage.getItem(SIZE_KEY)); if (n >= 0 && n < SIZES.length && localStorage.getItem(SIZE_KEY)) setSize(n); } catch { /* تخزين محجوب */ } }, []);
  const resize = (d: number) => {
    const n = Math.max(0, Math.min(SIZES.length - 1, size + d));
    setSize(n);
    try { localStorage.setItem(SIZE_KEY, String(n)); } catch { /* تخزين محجوب */ }
  };

  useLayoutEffect(() => {
    if (!editable || preview || !edRef.current || edRef.current.innerHTML) return;
    edRef.current.innerHTML = html || "<p><br></p>";
    renderEqns(edRef.current);
  }, [editable, preview, roomId, html, blankSheet]);

  /* الرسم يُستدعى دائماً لا عند جهوز KaTeX فقط: الدالّة نفسها تتولّى
     حالة عدم توفّره (تعرض الصيغة الخام)، ولو انتظرناها بقيت المعادلة
     فراغاً أبيض على شبكة لا تصل إلى CDN. */
  useEffect(() => { renderEqns(edRef.current); }, [katexReady, html, preview, blankSheet]);
  useEffect(() => { if (preview) renderEqns(viewRef.current); }, [katexReady, preview, html]);

  const push = useCallback((next: string) => {
    const body = next.slice(0, MAX_CHARS);
    htmlRef.current = body;
    setHtml(body);
    setTooBig(next.length > MAX_CHARS);
    setNotesError("");
    typing.current = true;
    setSaving("saving");
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      try {
        await saveRoomNotesDraft(roomId, body);
        draftRef.current = body;
        setSaving("saved");
      } catch {
        setSaving("idle");
        setNotesError("لم تُحفظ المسودّة. ابقَ في هذه الصفحة حتى تعود الإنترنت.");
      } finally {
        typing.current = false;
      }
    }, 800);
  }, [roomId]);

  /* ما يُنشر يصل كاملاً دفعة واحدة، لا جملة جملة وهي تُكتب */
  const publish = useCallback(async () => {
    const next = edRef.current ? serialize(edRef.current) : htmlRef.current || html;
    /* بالتنقية نفسها التي تُطبَّق عند القراءة: فتتطابق النسختان ولا
       تظهر شارة «لم تُنشر بعد» على ما نُشر للتوّ. */
    const body = cleanStoredNotes(next.slice(0, MAX_CHARS));
    setPublishing(true);
    setNotesError("");
    if (debounce.current) clearTimeout(debounce.current);
    typing.current = true;
    try {
      /* النشر والـdraft يستعملان نفس body، لكن فشل draft لا يمنع النشر؛
         المسودة خدمة استمرارية، أما المنشور فهو العقدة التي يقرأها التلاميذ. */
      try { await saveRoomNotesDraft(roomId, body); } catch { /* يُسجّل الخطأ بعد فشل النشر فقط */ }
      await saveRoomNotes(roomId, body);
      htmlRef.current = body;
      publishedRef.current = body;
      draftRef.current = body;
      setHtml(body);
      setPublished(body);
      setSaving("saved");
      toast.success("وصلت المطويّة إلى التلاميذ");
    } catch {
      setSaving("idle");
      setNotesError("لم تُنشر المطويّة. ما زال التلاميذ يرون النسخة السابقة. أعد المحاولة.");
    } finally {
      typing.current = false;
      setPublishing(false);
    }
  }, [roomId, html]);

  const sync = useCallback(() => {
    if (!edRef.current) return;
    setBlankSheet(true);
    push(serialize(edRef.current));
  }, [push]);

  /* ── أوامر التنسيق ──
     `execCommand` مهجور رسمياً لكنّه **الطريق الوحيد** الذي يعمل في
     كل المتصفّحات على `contentEditable` بلا مكتبة محرّر كاملة، ويحفظ
     تاريخ التراجع الأصلي للمتصفّح. بديله كتابة محرّك تحرير من الصفر. */
  function cmd(name: string, value?: string) {
    edRef.current?.focus();
    try { document.execCommand(name, false, value); } catch { /* غير مدعوم */ }
    sync();
  }

  function block(tag: string) { cmd("formatBlock", tag); }

  function rememberRange() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && edRef.current?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  }

  function insertNode(node: Node) {
    const ed = edRef.current;
    if (!ed) return;
    ed.focus();
    const sel = window.getSelection();
    let range = savedRange.current;
    if (!range && sel && sel.rangeCount && ed.contains(sel.anchorNode)) range = sel.getRangeAt(0);
    if (!range) {
      ed.appendChild(node);
    } else {
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    savedRange.current = null;
    sync();
  }

  /* ── اتجاه النصّ ──
     المستند عربي، لكنّ الملاحظة قد تحمل فقرة معادلات أو مصطلحات
     لاتينية تُقرأ من اليسار. `execCommand` لا يملك أمراً للاتجاه،
     فنضبطه على **الكتلة الحالية** مباشرةً: نجد أقرب كتلة للمؤشّر
     ونضع عليها `dir` والمحاذاة المناسبة. */
  function setDir(dir: "rtl" | "ltr") {
    const ed = edRef.current;
    if (!ed) return;
    ed.focus();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;

    const blocks = new Set<HTMLElement>();
    const range = sel.getRangeAt(0);

    const blockOf = (n: Node | null): HTMLElement | null => {
      let cur: Node | null = n;
      while (cur && cur !== ed) {
        if (cur.nodeType === 1) {
          const el = cur as HTMLElement;
          if (/^(P|H1|H2|H3|H4|LI|BLOCKQUOTE|DIV|TD|TH|PRE)$/.test(el.tagName)) return el;
        }
        cur = cur.parentNode;
      }
      return null;
    };

    /* التحديد قد يمتدّ على عدّة فقرات — نضبطها كلّها */
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_ELEMENT);
    let node: Node | null = walker.currentNode;
    while (node) {
      const el = node as HTMLElement;
      if (el !== ed && range.intersectsNode(el)) {
        const b = blockOf(el);
        if (b) blocks.add(b);
      }
      node = walker.nextNode();
    }
    const anchorBlock = blockOf(sel.anchorNode);
    if (anchorBlock) blocks.add(anchorBlock);

    if (!blocks.size) {
      /* لا كتلة بعد؟ نُغلّف المحتوى في فقرة أوّلاً */
      document.execCommand("formatBlock", false, "P");
      const b = blockOf(window.getSelection()?.anchorNode ?? null);
      if (b) blocks.add(b);
    }

    for (const b of blocks) {
      b.setAttribute("dir", dir);
      b.style.textAlign = dir === "rtl" ? "right" : "left";
    }
    sync();
  }

  /* ── الجداول ──
     كان جدولاً واحداً ٣×٣ ثابتاً. الأستاذ يحتاج جدول معاملات بسطرين،
     أو جدول مقارنة بخمسة أعمدة — فصار المقاس بالاختيار، ومعه إضافة
     صفّ/عمود وحذفهما داخل الجدول القائم. */
  function insertTable(rows: number, cols: number, header: boolean) {
    const t = document.createElement("table");
    const tb = document.createElement("tbody");
    for (let r = 0; r < rows; r++) {
      const tr = document.createElement("tr");
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement(header && r === 0 ? "th" : "td");
        cell.innerHTML = "<br>";
        tr.appendChild(cell);
      }
      tb.appendChild(tr);
    }
    t.appendChild(tb);
    insertNode(t);
    /* فقرة فارغة بعد الجدول: بلا هذا لا يستطيع الأستاذ الكتابة تحته */
    const after = document.createElement("p");
    after.innerHTML = "<br>";
    t.parentNode?.insertBefore(after, t.nextSibling);
    sync();
  }

  /** الخليّة التي فيها المؤشّر الآن — أساس كل عمليات الجدول */
  function currentCell(): HTMLTableCellElement | null {
    const sel = window.getSelection();
    let n: Node | null = sel?.anchorNode ?? null;
    while (n && n !== edRef.current) {
      if (n.nodeType === 1 && /^(TD|TH)$/.test((n as HTMLElement).tagName)) return n as HTMLTableCellElement;
      n = n.parentNode;
    }
    return null;
  }

  function tableOp(op: "row+" | "row-" | "col+" | "col-" | "del") {
    const cell = currentCell();
    if (!cell) { toast.error("ضع المؤشّر داخل خليّة في الجدول أوّلاً."); return; }
    const row = cell.parentElement as HTMLTableRowElement;
    const table = cell.closest("table");
    if (!row || !table) return;
    const idx = Array.from(row.cells).indexOf(cell);

    if (op === "del") { table.remove(); sync(); return; }

    if (op === "row+") {
      const tr = row.cloneNode(false) as HTMLTableRowElement;
      for (let i = 0; i < row.cells.length; i++) {
        const c = document.createElement("td");
        c.innerHTML = "<br>";
        tr.appendChild(c);
      }
      row.parentNode?.insertBefore(tr, row.nextSibling);
    }
    if (op === "row-") {
      if (table.rows.length <= 1) { table.remove(); sync(); return; }
      row.remove();
    }
    if (op === "col+") {
      for (const r of Array.from(table.rows)) {
        const proto = r.cells[idx];
        const c = document.createElement(proto?.tagName === "TH" ? "th" : "td");
        c.innerHTML = "<br>";
        r.insertBefore(c, proto?.nextSibling ?? null);
      }
    }
    if (op === "col-") {
      if ((table.rows[0]?.cells.length ?? 0) <= 1) { table.remove(); sync(); return; }
      for (const r of Array.from(table.rows)) r.cells[idx]?.remove();
    }
    sync();
  }

  /* ── البطاقات ──
     المؤشّر في بطاقة: يتغيّر نوعها، والنوع نفسه مرّة ثانية يفكّها. وفي نصّ:
     تحيط به البطاقة. وفي سطر فارغ: بطاقة جديدة جاهزة للكتابة. */
  function caretIn(el: Node) {
    const sel = window.getSelection(), r = document.createRange();
    r.selectNodeContents(el); r.collapse(false);
    sel?.removeAllRanges(); sel?.addRange(r);
  }
  function cardOf(n: Node | null): HTMLElement | null {
    const el = n instanceof HTMLElement ? n : n?.parentElement;
    const c = el?.closest<HTMLElement>("blockquote[data-k]") ?? null;
    return c && edRef.current?.contains(c) ? c : null;
  }
  function putCard(k: string) {
    const ed = edRef.current;
    if (!ed) return;
    ed.focus();
    const sel = window.getSelection();
    const range = savedRange.current ?? (sel?.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0) : null);
    savedRange.current = null;
    const old = cardOf(range?.startContainer ?? null);
    if (old) {
      if (old.dataset.k === k) { const last = old.lastChild; old.replaceWith(...Array.from(old.childNodes)); if (last) caretIn(last); }
      else { old.dataset.k = k; caretIn(old.lastChild ?? old); }
      sync();
      return;
    }
    const hit = range ? Array.from(ed.childNodes).filter((n) => range.intersectsNode(n) && !(n.nodeType === 3 && !n.textContent?.trim())) : [];
    const card = document.createElement("blockquote");
    card.dataset.k = k;
    if (hit.length) hit[0].before(card); else ed.append(card);
    for (const n of hit) {
      if (n.nodeType === 1 && /^(P|DIV|H[1-4]|UL|OL|TABLE|PRE|BLOCKQUOTE|HR)$/.test((n as HTMLElement).tagName)) card.append(n);
      else { if (card.lastElementChild?.tagName !== "P" || !card.lastElementChild.hasAttribute("data-w")) { const w = document.createElement("p"); w.setAttribute("data-w", ""); card.append(w); } card.lastElementChild!.append(n); }
    }
    card.querySelectorAll("[data-w]").forEach((w) => w.removeAttribute("data-w"));
    if (!card.childNodes.length) card.innerHTML = "<p><br></p>";
    /* سطر بعد البطاقة، وإلّا لا مكان للكتابة تحتها */
    if (!card.nextElementSibling) { const p = document.createElement("p"); p.innerHTML = "<br>"; card.after(p); }
    caretIn(card.lastChild!);
    card.scrollIntoView({ block: "nearest" });
    sync();
  }
  /** Enter على سطر فارغ في آخر البطاقة يخرج منها */
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    const sel = window.getSelection(), card = cardOf(sel?.anchorNode ?? null);
    if (!card || !sel?.isCollapsed) return;
    let line: Node | null = sel.anchorNode;
    while (line && line.parentNode !== card) line = line.parentNode;
    if (!(line instanceof HTMLElement) || line !== card.lastElementChild || card.childElementCount < 2 || line.textContent?.trim() || line.querySelector("img, .bz-eqn, li, td")) return;
    e.preventDefault();
    line.remove();
    const p = document.createElement("p");
    p.innerHTML = "<br>";
    card.after(p);
    caretIn(p);
    sync();
  }

  async function insertLink() {
    // النافذة تأخذ التركيز، فنحفظ التحديد ونعيده قبل إنشاء الرابط
    rememberRange();
    const range = savedRange.current;
    const url = await bzPrompt({ title: "إضافة رابط", placeholder: "https://…", confirmLabel: "إضافة" });
    savedRange.current = null;
    if (!url) return;
    edRef.current?.focus();
    if (range) { const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(range); }
    cmd("createLink", url);
  }

  /* ── المعادلات ── */
  function openEqn(block_: boolean) {
    rememberRange();
    setEqnOpen({ tex: "", block: block_ });
  }

  function commitEqn(tex: string, block_: boolean, target?: HTMLElement) {
    const clean = tex.trim();
    if (!clean) { setEqnOpen(null); return; }
    if (target) {
      target.setAttribute("data-tex", clean);
      target.classList.toggle("is-block", block_);
      renderEqns(edRef.current);
      sync();
    } else {
      const box = document.createElement("div");
      box.innerHTML = eqnHtml(clean, block_);
      const node = box.firstChild as HTMLElement;
      insertNode(node);
      /* مسافة بعد المعادلة: بلا هذا يعلق المؤشّر داخل عنصر غير قابل
         للتحرير فلا يستطيع الأستاذ الكتابة بعدها. */
      const sp = document.createTextNode(" ");
      node.parentNode?.insertBefore(sp, node.nextSibling);
      renderEqns(edRef.current);
      sync();
    }
    setEqnOpen(null);
  }

  /* نقر معادلة قائمة يفتحها للتعديل */
  function onEditorClick(e: React.MouseEvent) {
    if (!editable) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>(".bz-eqn");
    if (!el) return;
    e.preventDefault();
    setEqnOpen({ tex: el.getAttribute("data-tex") ?? "", block: el.classList.contains("is-block"), el });
  }

  /* ── اللصق ── */
  function onPaste(e: React.ClipboardEvent) {
    if (!editable) return;
    const dt = e.clipboardData;
    const rich = dt.getData("text/html");
    const plain = dt.getData("text/plain");

    /* لصق معادلة كاملة: نصّ يبدأ وينتهي بـ`$` أو `$$` يُدرَج معادلةً
       مرسومة مباشرةً — وهو ما يفعله من ينسخ معادلة من مصدر آخر. */
    const t = plain.trim();
    const m = /^\$\$([\s\S]+)\$\$$/.exec(t) || /^\$([^$]+)\$$/.exec(t) || /^\\\[([\s\S]+)\\\]$/.exec(t);
    if (m) {
      e.preventDefault();
      commitEqn(m[1].trim(), t.startsWith("$$") || t.startsWith("\\["));
      return;
    }

    if (rich) {
      e.preventDefault();
      const cleaned = cleanExternalHtml(rich);
      document.execCommand("insertHTML", false, cleaned);
      renderEqns(edRef.current);
      sync();
      return;
    }
    /* نصّ عادي: نتركه للمتصفّح لكن نُزامن بعده */
    setTimeout(sync, 0);
  }

  /* ── رفع .docx ── */
  async function onDocx(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setDocxBusy(true);
    try {
      const mammoth = await loadMammoth();
      if (!mammoth) { toast.error("تعذّر تحميل قارئ Word. تحقّق من الاتصال."); return; }
      const buf = await f.arrayBuffer();
      const out = await mammoth.convertToHtml({ arrayBuffer: buf });
      let cleaned = cleanExternalHtml(out.value || "");
      if (!cleaned.trim()) { toast.error("الملفّ فارغ أو غير مقروء."); return; }
      /* صور المستند أثقل من المطويّة: النصّ يبقى، والمستند بصوره مكانه «الملفّات» */
      if (cleaned.length > MAX_CHARS * 0.8 && /<img/i.test(cleaned)) {
        cleaned = cleaned.replace(/<img[^>]*>/gi, "");
        toast.info("أُضيف النصّ دون الصور. لعرض المستند كما هو، ارفعه في «الملفّات».");
      } else if (out.messages?.some((m) => /oMath/.test(m.message ?? ""))) {
        toast.info("معادلات المستند لا تنتقل إلى هنا. أضفها بزرّ «معادلة»، أو ارفع المستند في «الملفّات» فيظهر كاملاً.");
      }
      const ed = edRef.current;
      if (ed) {
        const keep = ed.innerHTML.replace(/<p><br><\/p>/g, "").trim();
        ed.innerHTML = keep ? `${ed.innerHTML}<hr/>${cleaned}` : cleaned;
        renderEqns(ed);
        sync();
      } else { setBlankSheet(true); push(cleaned); }
    } catch {
      toast.error("تعذّرت قراءة الملفّ. تأكّد أنّه بصيغة .docx (لا .doc القديمة).");
    } finally {
      setDocxBusy(false);
    }
  }

  /* ── الورقة: PDF في الجهاز، أو ملفّ في الغرفة، أو صفحات في الكرّاس ── */
  async function makePaper(kind: "pdf" | "files" | "book") {
    if (paper) return;
    const body = readable(cleanStoredNotes(edRef.current ? serialize(edRef.current) : html));
    if (!body.trim()) { toast.info(editable ? "المطويّة فارغة" : "لم تُنشر المطويّة بعد"); return; }
    setPaper(kind);
    try {
      const doc = new DOMParser().parseFromString(body, "text/html").body;
      const title = (doc.querySelector("h1")?.textContent || roomName).replace(/\s+/g, " ").trim().slice(0, 90) || "مطويّة الدرس";
      const pages = await notesPages(body, title, renderEqns);
      if (kind === "book") { copyPage?.(pages, "المطويّة"); return; }
      const pdf = notesPdf(pages, title);
      const file = `${title.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().slice(0, 60) || "مطويّة الدرس"}.pdf`;
      if (kind === "files") {
        await uploadRoomFile(roomId, new File([pdf as BlobPart], file, { type: "application/pdf" }), new AbortController().signal, () => {});
        toast.success("أُضيفت المطويّة إلى «الملفّات»");
        return;
      }
      const r = await saveFile(pdfUrl(pdf), file);
      if (r === "saved") toast.success("حُفظت المطويّة في التنزيلات");
      else if (r === "old-app") toast.info("حدّث التطبيق من Google Play لحفظ المطويّة في هاتفك.");
      else if (r === "failed") toast.error("لم تُحفظ المطويّة. أعد المحاولة.");
    } catch (e) {
      toast.error(kind === "files" && e instanceof Error && /[\u0600-\u06FF]/.test(e.message) ? e.message : "لم نستطع تجهيز المطويّة. تحقّق من الإنترنت ثمّ أعد المحاولة.");
    } finally { setPaper(null); }
  }

  const blank = (s: string | null) => !s || /^(\s|<p>|<\/p>|<div>|<\/div>|<br\s*\/?>)*$/.test(s);
  const view = useMemo(() => readable(html), [html]);
  /* الكائن نفسه ما دام النصّ نفسه: وإلّا أعاد React كتابته في كلّ رسم ومحا المعادلات المرسومة */
  const viewHtml = useMemo(() => ({ __html: view }), [view]);
  const empty = blank(html);
  /* المقارنة على النصّ المُسلسَل نفسه، فلا يظهر «لم تُنشر» لأنّ المتصفّح رتّب سمة */
  const unpublished = editable && !(blank(html) && blank(published)) && html !== (published ?? "");
  const starting = editable && !preview && empty && !blankSheet && published !== null;

  useEffect(() => {
    const at = preview ? viewRef.current : null;
    setToc(at ? [...at.querySelectorAll("h1, h2")].map((h) => ({ t: h.textContent?.trim() ?? "", l: h.tagName })) : []);
  }, [preview, view]);
  const goTo = (i: number) => {
    const desk = deskRef.current, h = viewRef.current?.querySelectorAll("h1, h2")[i];
    if (desk && h) desk.scrollTo({ top: h.getBoundingClientRect().top - desk.getBoundingClientRect().top + desk.scrollTop - 12, behavior: "smooth" });
  };

  /* زرّ «انسخ المطويّة» تحت الجدار، خارج هذا المكوّن */
  const paperRef = useRef(makePaper);
  paperRef.current = makePaper;
  useEffect(() => {
    if (editable) return;
    const f = (e: Event) => { if (answersCopy(e, deskRef.current)) void paperRef.current("book"); };
    window.addEventListener(COPY_EVENT, f);
    return () => window.removeEventListener(COPY_EVENT, f);
  }, [editable]);

  const start = (next: string) => {
    setBlankSheet(true);
    if (next) push(next);
    window.setTimeout(() => { const ed = edRef.current; if (ed && !next) { ed.focus(); caretIn(ed.lastChild ?? ed); } }, 60);
  };
  /** زرّ قائمة: يفتحها دون أن يضيع التحديد في الورقة */
  const opener = (m: "card" | "tools" | "more" | "toc") => ({
    "aria-expanded": menu === m, "aria-haspopup": "menu" as const,
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (m === "card" || m === "tools") rememberRange(); setMenu(menu === m ? null : m);
      /* قائمة الحفظ لا تكتب في الورقة: لا داعي لأن تفتح لوحة المفاتيح معها على الهاتف */
      if (m === "more" && window.matchMedia("(pointer: coarse)").matches) edRef.current?.blur(); },
  });
  const pick = (f: () => void) => ({ onMouseDown: (e: React.MouseEvent) => e.preventDefault(), onClick: () => { setMenu(null); f(); } });
  const tool = (icon: typeof faBold | string, t: string, f: () => void) => (
    <button key={t} type="button" title={t} aria-label={t} {...pick(f)}>{typeof icon === "string" ? icon : <FontAwesomeIcon icon={icon} />}</button>
  );
  const closeMenu = useCallback(() => setMenu(null), []);

  const say = editable
    ? saving === "saving" ? "يُحفظ…" : unpublished ? "مسودّة لم تُنشر بعد" : published && !empty ? "يراها التلاميذ الآن" : "لا يراها أحد حتى تنشرها"
    : fresh ? "حدّثها الأستاذ الآن" : published && view ? "آخر نسخة نشرها الأستاذ" : "";

  return (
    <div className="bz-nt" style={{ "--n-k": preview ? SIZES[size] : 1 } as React.CSSProperties}>
      <header>
        <div>
          <strong className="bz-own-t">مطويّة الدرس</strong>
          {say && <small data-s={editable ? (unpublished ? "draft" : published && !empty ? "live" : undefined) : fresh ? "live" : undefined} role="status">{say}</small>}
        </div>
        {preview && toc.length > 2 && (
          <button ref={tocBtn} type="button" className="bz-nt-ib" title="عناوين المطويّة" aria-label="عناوين المطويّة" {...opener("toc")}><Glyph name="list" /></button>
        )}
        {preview && view && (
          <span className="bz-nt-size" role="group" aria-label="حجم الخطّ">
            <button type="button" onClick={() => resize(-1)} disabled={size === 0} aria-label="خطّ أصغر">أ</button>
            <button type="button" onClick={() => resize(1)} disabled={size === SIZES.length - 1} aria-label="خطّ أكبر">أ</button>
          </span>
        )}
        {!editable && view && (
          <>
            {copyPage && <button type="button" className="bz-nt-tb" data-fold data-book onClick={() => void makePaper("book")} disabled={!!paper} aria-label="انسخ المطويّة إلى كرّاسي"><Glyph name="book" size={18} /><span>{paper === "book" ? "تُنسخ…" : "إلى كرّاسي"}</span></button>}
            <button type="button" className="bz-nt-tb" data-fold onClick={() => void makePaper("pdf")} disabled={!!paper} aria-label="حفظ المطويّة PDF"><Glyph name="save" size={18} /><span>{paper === "pdf" ? "تُجهَّز…" : "حفظ PDF"}</span></button>
          </>
        )}
        {editable && !starting && (
          <>
            <button type="button" className="bz-nt-tb" data-fold onClick={() => { if (!preview) sync(); setPreview(!preview); }} disabled={empty && !preview} aria-label={preview ? "العودة إلى الكتابة" : "معاينة كما يراها التلميذ"}><Glyph name={preview ? "pen" : "eye"} size={18} /><span>{preview ? "الكتابة" : "معاينة"}</span></button>
            <button type="button" className="bz-nt-tb" data-main onClick={() => void publish()} disabled={publishing || !unpublished}><Glyph name="check" size={18} /><span>{publishing ? "تُنشر…" : unpublished || empty ? "نشر" : "منشورة"}</span></button>
          </>
        )}
        {editable && <button ref={moreBtn} type="button" className="bz-nt-ib" title="خيارات المطويّة" aria-label="خيارات المطويّة" {...opener("more")}><Glyph name="more" /></button>}
      </header>
      {notesError && <p className="bz-nt-err" role="alert">{notesError}</p>}
      {tooBig && <p className="bz-nt-err" role="alert">المطويّة أطول من الحدّ، وما زاد عنه لا يُحفظ. ارفع المستند الكامل في «الملفّات» واترك هنا الخلاصة.</p>}

      {editable && !preview && !starting && (
        <ScrollBar>
          <TBtn icon={faRotateRight} t="تراجع" on={() => cmd("undo")} />
          <TBtn icon={faRotateLeft} t="إعادة" on={() => cmd("redo")} />
          <Sep />
          <select aria-label="نوع السطر" className="bz-wsel" onChange={(e) => { block(e.target.value); e.currentTarget.selectedIndex = 0; }} defaultValue="">
            <option value="" disabled>نوع السطر</option>
            <option value="H1">عنوان الدرس</option>
            <option value="H2">عنوان</option>
            <option value="H3">عنوان فرعيّ</option>
            <option value="P">نصّ عاديّ</option>
          </select>
          <button ref={cardBtn} type="button" className={`bz-wbtn ${menu === "card" ? "is-on" : ""}`} data-key {...opener("card")}><Glyph name="note" size={18} />بطاقة</button>
          <button type="button" className="bz-wbtn" data-key onMouseDown={(e) => { e.preventDefault(); openEqn(false); }}><FontAwesomeIcon icon={faSquareRootVariable} className="h-[15px] w-[15px]" />معادلة</button>
          <Sep />
          <TBtn icon={faBold} t="عريض" on={() => cmd("bold")} />
          <TBtn icon={faUnderline} t="تسطير" on={() => cmd("underline")} />
          <Swatches icon={faPalette} title="لون الخطّ" colors={TEXT_COLORS} onPick={(c) => cmd("foreColor", c)} />
          <Swatches icon={faHighlighter} title="تظليل" colors={MARK_COLORS} onPick={(c) => cmd("hiliteColor", c)} />
          <Sep />
          <TBtn icon={faListUl} t="قائمة بنقاط" on={() => cmd("insertUnorderedList")} />
          <TBtn icon={faListOl} t="قائمة مرقّمة" on={() => cmd("insertOrderedList")} />
          <TablePicker onInsert={insertTable} onOp={tableOp} onOpen={rememberRange} />
          <button ref={toolsBtn} type="button" title="أدوات أخرى" aria-label="أدوات أخرى" className={`bz-wbtn ${menu === "tools" ? "is-on" : ""}`} {...opener("tools")}><Glyph name="more" size={18} /></button>
        </ScrollBar>
      )}
      <input ref={fileRef} type="file" accept=".docx" hidden onChange={onDocx} />

      {menu === "card" && (
        <Pop anchor={cardBtn} onClose={closeMenu} className="bz-nt-menu">
          {CARDS.map((c) => <button key={c.k} type="button" {...pick(() => putCard(c.k))}><i data-k={c.k} /><span>{c.name}<small>{c.hint}</small></span></button>)}
        </Pop>
      )}
      {menu === "tools" && (
        <Pop anchor={toolsBtn} onClose={closeMenu} className="bz-nt-menu">
          <div className="bz-nt-grid">
            {tool(faAlignRight, "إلى اليمين", () => cmd("justifyRight"))}
            {tool(faAlignCenter, "في الوسط", () => cmd("justifyCenter"))}
            {tool(faAlignLeft, "إلى اليسار", () => cmd("justifyLeft"))}
            {tool(faAlignJustify, "ضبط الجانبين", () => cmd("justifyFull"))}
            {tool("ع", "كتابة من اليمين", () => setDir("rtl"))}
            {tool("A", "كتابة من اليسار", () => setDir("ltr"))}
            {tool(faIndent, "زيادة الإزاحة", () => cmd("indent"))}
            {tool(faOutdent, "إنقاص الإزاحة", () => cmd("outdent"))}
            {tool(faItalic, "مائل", () => cmd("italic"))}
            {tool(faStrikethrough, "شطب", () => cmd("strikeThrough"))}
            {tool(faQuoteRight, "اقتباس", () => block("BLOCKQUOTE"))}
            {tool(faMinus, "خطّ فاصل", () => cmd("insertHorizontalRule"))}
          </div>
          <hr />
          <button type="button" {...pick(() => openEqn(true))}><FontAwesomeIcon icon={faSquareRootVariable} /><span>معادلة في سطر وحدها</span></button>
          <button type="button" {...pick(() => void insertLink())}><FontAwesomeIcon icon={faLink} /><span>رابط</span></button>
          <button type="button" {...pick(() => cmd("removeFormat"))}><FontAwesomeIcon icon={faEraser} /><span>إزالة التنسيق</span></button>
        </Pop>
      )}
      {menu === "more" && (
        <Pop anchor={moreBtn} onClose={closeMenu} className="bz-nt-menu">
          <button type="button" {...pick(() => void makePaper("pdf"))} disabled={empty || !!paper}><Glyph name="save" size={18} /><span>حفظ PDF في جهازي</span></button>
          <button type="button" {...pick(() => void makePaper("files"))} disabled={empty || !!paper}><Glyph name="file" size={18} /><span>إضافتها إلى ملفّات الغرفة<small>تبقى PDF لمن يعود بعد الحصّة</small></span></button>
          <hr />
          <button type="button" {...pick(() => fileRef.current?.click())} disabled={docxBusy || preview}><Glyph name="text" size={18} /><span>إدخال نصّ من Word</span></button>
          <button type="button" {...pick(() => setHelpOpen(true))}><Glyph name="q" size={18} /><span>كيف تعمل المطويّة؟</span></button>
        </Pop>
      )}
      {menu === "toc" && (
        <Pop anchor={tocBtn} onClose={closeMenu} className="bz-nt-menu">
          {toc.map((h, i) => h.t && <button key={i} type="button" data-l={h.l} {...pick(() => goTo(i))}><span>{h.t}</span></button>)}
        </Pop>
      )}

      <div ref={deskRef} className="bz-nt-desk bz-notes-scroll">
        {starting ? (
          <div key="start" className="bz-nt-start">
            <h3>خلاصة الدرس، يقرؤها التلميذ ويحتفظ بها</h3>
            <p>اكتب على راحتك: لا يرى التلاميذ شيئاً حتى تنشرها.</p>
            <div>
              <button type="button" onClick={() => start(templateOf(roomName))}><Glyph name="cap" size={26} /><b>قالب درس</b><span>أهداف وتعريف وقانون ومثال وتمرين، والفارغ منها لا يظهر</span></button>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={docxBusy}><Glyph name="file" size={26} /><b>{docxBusy ? "يُفتح الملفّ…" : "من ملفّ Word"}</b><span>النصّ والعناوين والجداول تُفتح هنا للتعديل</span></button>
              <button type="button" onClick={() => start("")}><Glyph name="pen" size={26} /><b>ورقة فارغة</b><span>ابدأ الكتابة مباشرة، أو الصق ما كتبته</span></button>
            </div>
          </div>
        ) : editable && !preview ? (
          <div
            key="write"
            ref={edRef}
            className="bz-doc bz-sheet"
            contentEditable
            suppressContentEditableWarning
            dir="auto"
            role="textbox"
            aria-multiline="true"
            aria-label="ورقة المطويّة"
            onFocus={() => { try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* غير مدعوم */ } }}
            onInput={sync}
            onBlur={() => { if (edRef.current && serialize(edRef.current) !== htmlRef.current) sync(); }}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onClick={onEditorClick}
          />
        ) : view.trim() ? (
          <div key="read" ref={viewRef} className="bz-doc bz-sheet is-read" dir="auto" dangerouslySetInnerHTML={viewHtml} />
        ) : published !== null && (
          <div key="none" className="bz-nt-none">
            <Glyph name="note" size={40} />
            <b>{editable ? "لا شيء للمعاينة بعد" : "لم تُنشر المطويّة بعد"}</b>
            <span>{editable ? "اكتب أوّلاً، ثمّ ترى هنا ما يراه التلميذ." : "تظهر هنا وحدها حين ينشرها الأستاذ."}</span>
          </div>
        )}
      </div>

      {eqnOpen && (
        <EqnDialog
          init={eqnOpen}
          katexReady={katexReady}
          onClose={() => setEqnOpen(null)}
          onSave={(tex, blk) => commitEqn(tex, blk, eqnOpen.el)}
        />
      )}

      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════
   نافذة المعادلة — كتابة ومعاينة فوريّة
   ════════════════════════════════════════════════════════════ */
function EqnDialog({
  init, katexReady, onClose, onSave,
}: {
  init: { tex: string; block: boolean };
  katexReady: boolean;
  onClose: () => void;
  onSave: (tex: string, block: boolean) => void;
}) {
  const [tex, setTex] = useState(init.tex);
  const [blk, setBlk] = useState(init.block);
  const prev = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { inp.current?.focus(); }, []);

  useEffect(() => {
    if (!prev.current) return;
    if (!window.katex) {
      /* المعاينة لا تبقى فارغة لو تعذّر تحميل KaTeX */
      prev.current.textContent = tex || "…";
      return;
    }
    try {
      window.katex.render(tex || "\\ ", prev.current, { throwOnError: false, displayMode: blk });
    } catch {
      prev.current.textContent = "صيغة غير صحيحة";
    }
  }, [tex, blk, katexReady]);

  function put(t: string) {
    const el = inp.current;
    if (!el) { setTex((v) => v + t); return; }
    const s = el.selectionStart, e = el.selectionEnd;
    const next = tex.slice(0, s) + t + tex.slice(e);
    setTex(next);
    /* المؤشّر داخل أوّل `{}` فارغة إن وُجدت — فيكتب الأستاذ فوراً */
    const rel = t.indexOf("{}");
    const at = rel >= 0 ? s + rel + 1 : s + t.length;
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at, at); });
  }

  return (
    <div className="bz-eqd-back" onClick={onClose} role="dialog" aria-modal="true" aria-label="إدراج معادلة">
      <div className="bz-eqd" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
          <FontAwesomeIcon icon={faSquareRootVariable} className="h-4 w-4 text-primary" />
          <span className="text-[13.5px] font-extrabold">معادلة</span>
          <button onClick={() => setBlk((b) => !b)}
            className={`ms-auto rounded-lg px-2.5 py-1.5 text-[11.5px] font-extrabold transition ${
              blk ? "bg-primary/12 text-primary" : "text-text-muted hover:bg-primary/8"
            }`}>
            {blk ? "سطر مستقلّ" : "داخل السطر"}
          </button>
          <button onClick={onClose} aria-label="إغلاق"
            className="grid h-9 w-9 place-items-center rounded-lg text-text-muted transition hover:bg-danger/10 hover:text-danger">
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3.5">
          <div ref={prev} className="bz-eqd-prev" dir="ltr" />

          <textarea
            ref={inp}
            value={tex}
            onChange={(e) => setTex(e.target.value)}
            dir="ltr"
            rows={2}
            placeholder="x^{2} + \frac{1}{2} = \sqrt{y}"
            className="mt-3 w-full resize-y rounded-xl border border-border bg-surface p-3 font-mono text-[15px] outline-none focus:border-primary"
          />

          <div className="bz-eqd-syms">
            {SYMS.map((s) => (
              <button key={s.t} onClick={() => put(s.t)} title={s.t} type="button">{s.l}</button>
            ))}
          </div>

          <p className="mt-2.5 text-[11.5px] leading-relaxed text-text-muted">
            الصيغة LaTeX. مثال: <code className="font-mono">x^{"{2}"}</code> للأسّ،
            و<code className="font-mono">a_{"{1}"}</code> للدليل،
            و<code className="font-mono">\frac{"{a}{b}"}</code> للكسر.
          </p>

          <div className="mt-3 flex gap-2">
            <button onClick={() => onSave(tex, blk)} disabled={!tex.trim()}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-primary px-4 text-[13.5px] font-extrabold text-white transition hover:brightness-105 disabled:opacity-50">
              <FontAwesomeIcon icon={faCheck} className="h-3.5 w-3.5" /> إدراج
            </button>
            <button onClick={onClose}
              className="min-h-11 rounded-xl border border-border px-4 text-[13px] font-extrabold text-text-muted transition hover:border-primary hover:text-primary">
              إلغاء
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── التعليمات ── */
function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="bz-eqd-back" onClick={onClose} role="dialog" aria-modal="true" aria-label="كيف تعمل المطويّة؟">
      <div className="bz-eqd" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
          <FontAwesomeIcon icon={faCircleInfo} className="h-4 w-4 text-primary" />
          <span className="text-[15px] font-bold">كيف تعمل المطويّة؟</span>
          <button onClick={onClose} aria-label="إغلاق" className="ms-auto grid h-11 w-11 place-items-center rounded-lg text-text-muted transition hover:bg-danger/10 hover:text-danger">
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 p-3.5">
          <Help t="المسودّة ثمّ النشر">ما تكتبه يُحفظ وحده ولا يراه التلاميذ. اضغط «نشر» فيصل إليهم كاملاً، وإذا عدّلته بعد ذلك انشره من جديد.</Help>
          <Help t="البطاقات">«بطاقة» تُبرز التعريف أو القانون أو المثال. وأنت في آخرها اضغط Enter مرّتين لتخرج منها، واختر النوع نفسه مرّة ثانية لإزالتها.</Help>
          <Help t="المعادلات">«معادلة» تفتح نافذة فيها الرموز جاهزة وترى النتيجة قبل إضافتها. ولتعديل معادلة اضغط عليها.</Help>
          <Help t="من Word">الصق ما نسخته من Word، أو أدخل ملفّ docx من قائمة الخيارات. ولعرض المستند كما هو بصوره، ارفعه في «الملفّات».</Help>
          <Help t="بعد الحصّة">يحفظها التلميذ PDF أو ينسخها إلى كرّاسه. ويمكنك إضافتها إلى ملفّات الغرفة من قائمة الخيارات.</Help>
        </div>
      </div>
    </div>
  );
}

function Help({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[15px] font-bold text-primary">{t}</p>
      <p className="mt-1 text-[14px] leading-[1.8] text-text-primary">{children}</p>
    </div>
  );
}

/* ── أزرار الشريط ── */
function TBtn({
  icon, label, t, on,
}: {
  icon?: typeof faBold;
  label?: string;
  t: string;
  on: () => void;
}) {
  return (
    <button type="button" title={t} aria-label={t}
      /* `onMouseDown` مع `preventDefault`: النقر بـ`onClick` يُفقد
         التحديد داخل سطح التحرير قبل تنفيذ الأمر، فلا يُطبَّق التنسيق
         على ما اخترته. */
      onMouseDown={(e) => { e.preventDefault(); on(); }}
      className="bz-wbtn">
      {icon ? <FontAwesomeIcon icon={icon} className="h-[15px] w-[15px]" /> : <span>{label}</span>}
    </button>
  );
}

/* ════════════════════════════════════════════════════════════
   طبقة القوائم المنسدلة — `Pop`

   🐛 **زرّ الجدول لم يكن يُظهر شيئاً على الإطلاق.**

   السبب ليس في المنطق: شريط الأدوات `.bz-wtb` يحمل `overflow-x: auto`
   ليحوي ثلاثين زرّاً في ٣٦٠px. وبحسب المواصفة، إذا كان أحد محورَي
   `overflow` غير `visible` صار الآخر `auto` أيضاً — فالشريط يقصّ
   عمودياً كذلك. والقائمة موضوعة `position: absolute; top: 100% + 6px`
   أي **أسفل حدّ الشريط تماماً**، فتُقصّ بكاملها. كانت تُبنى في DOM
   وتُقصّ من الشاشة.

   ولنفس السبب كانت لوحتا اللون والتظليل لا تظهران أيضاً.

   الحلّ الصحيح ليس إلغاء انزلاق الشريط (نحتاجه على الهاتف)، بل إخراج
   القائمة من الشريط كلّياً: تُبنى في `document.body` بـ`position: fixed`
   وتُثبَّت مقابل الزرّ بـ`getBoundingClientRect`. لا سلف يقصّها بعد
   الآن، وتُقلَب إلى أعلى الزرّ إن لم يبقَ متّسع أسفله.
   ════════════════════════════════════════════════════════════ */
function Pop({
  anchor, onClose, className, children,
}: {
  anchor: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current, b = box.current;
      if (!a || !b) return;
      const r = a.getBoundingClientRect();
      const w = b.offsetWidth || 216;
      const h = b.offsetHeight || 200;
      const vw = window.innerWidth, vh = window.innerHeight;
      /* نُوسّطها تحت الزرّ ثمّ نُدخلها في الشاشة — على ٣٢٠px يكون الزرّ
         قريباً من الحافّة فتخرج القائمة لولا هذا الحصر. */
      const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, vw - w - 8));
      const below = r.bottom + 6;
      const top = below + h > vh - 8 ? Math.max(8, r.top - h - 6) : below;
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);

  useEffect(() => {
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onKey);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={box}
      className={className}
      /* قبل أوّل قياس نُخفيها بـ`visibility` لا بـ`display`: بلا مقاس
         محسوب لا يمكن حساب موضعها، ومع `display:none` تبقى بلا مقاس. */
      style={{
        pointerEvents: "auto",
        position: "fixed",
        top: pos?.top ?? 0,
        left: pos?.left ?? 0,
        visibility: pos ? undefined : "hidden",
      }}
      dir="rtl"
    >
      {children}
    </div>,
    getRoomOverlayRoot() ?? getFullscreenHost(),
  );
}

/* ── منتقي الجدول ──
   شبكة ٦×٦ يمرّ عليها الإصبع/الفأر فيرى المقاس قبل الإدراج — كما في
   Word تماماً. وتحته عمليات الجدول القائم: صفّ، عمود، حذف. */
function TablePicker({
  onInsert, onOp, onOpen,
}: {
  onInsert: (rows: number, cols: number, header: boolean) => void;
  onOp: (op: "row+" | "row-" | "col+" | "col-" | "del") => void;
  /** يُحفظ موضع المؤشّر لحظة الفتح: بلا هذا يُدرَج الجدول في رأس
      المستند لأنّ `focus()` يُعيد المؤشّر إلى البداية. */
  onOpen: () => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState({ r: 0, c: 0 });
  const [header, setHeader] = useState(true);
  const MAX_R = 6, MAX_C = 6;
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button ref={btn} type="button" title="جدول" aria-label="جدول" aria-expanded={open}
        onMouseDown={(e) => { e.preventDefault(); if (!open) onOpen(); setOpen((v) => !v); }}
        className={`bz-wbtn ${open ? "is-on" : ""}`}>
        <FontAwesomeIcon icon={faTable} className="h-[15px] w-[15px]" />
      </button>

      {open && (
        <Pop anchor={btn} onClose={close} className="bz-wtbl">
          <span className="bz-wtbl-h">
            {hover.r > 0 ? `جدول ${hover.r} × ${hover.c}` : "اختر مقاس الجدول"}
          </span>

          <span className="bz-wtbl-grid" onMouseLeave={() => setHover({ r: 0, c: 0 })}>
            {Array.from({ length: MAX_R * MAX_C }).map((_, i) => {
              const r = Math.floor(i / MAX_C) + 1;
              const c = (i % MAX_C) + 1;
              const on = r <= hover.r && c <= hover.c;
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`${r} × ${c}`}
                  /* `pointerenter` يعمل للفأر وللقلم، و`pointerdown`
                     يغطّي اللمس حيث لا يوجد تحويم أصلاً. */
                  onPointerEnter={() => setHover({ r, c })}
                  onPointerDown={(e) => { e.preventDefault(); setHover({ r, c }); }}
                  onClick={() => { onInsert(r, c, header); setOpen(false); }}
                  data-on={on ? "1" : undefined}
                />
              );
            })}
          </span>

          <label className="bz-wtbl-chk">
            <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} />
            صفّ عناوين
          </label>

          <span className="bz-wtbl-ops">
            <button type="button" onMouseDown={(e) => { e.preventDefault(); onOp("row+"); }}>
              <FontAwesomeIcon icon={faPlus} className="h-2.5 w-2.5" /> صفّ
            </button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); onOp("col+"); }}>
              <FontAwesomeIcon icon={faPlus} className="h-2.5 w-2.5" /> عمود
            </button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); onOp("row-"); }}>
              <FontAwesomeIcon icon={faMinus} className="h-2.5 w-2.5" /> صفّ
            </button>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); onOp("col-"); }}>
              <FontAwesomeIcon icon={faMinus} className="h-2.5 w-2.5" /> عمود
            </button>
            <button type="button" className="is-del"
              onMouseDown={(e) => { e.preventDefault(); onOp("del"); setOpen(false); }}>
              <FontAwesomeIcon icon={faTrashCan} className="h-2.5 w-2.5" /> حذف الجدول
            </button>
          </span>
        </Pop>
      )}
    </>
  );
}

function Sep() { return <span className="bz-wsep" />; }

/* ── غلاف شريط الأدوات ──
   🐛 **على الحاسوب لم يكن هناك مؤشّر تمرير للشريط.** كان
   `scrollbar-width: none` يُخفيه في كل الأجهزة — وهو صحيح على الهاتف
   (المؤشّر هناك عائم ويظهر عند اللمس) وخطأ على الحاسوب: أزرارٌ كاملة
   تعيش خلف الحافّة ولا شيء يقول إنّها موجودة.

   الآن: مؤشّر رقيق ظاهر على الأجهزة ذات الفأرة (بـ`@media (hover:hover)`)،
   وسهمان يمرّران بالنقر ويظهران **فقط** إن كان هناك فعلاً ما يُمرَّر —
   سهمٌ معطّل دائماً أسوأ من لا سهم. */
function ScrollBar({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    /* في RTL يكون `scrollLeft` سالباً في المتصفّحات الحديثة، فنقيس
       بالمطلق — بلا هذا يبقى السهمان معطّلين إلى الأبد في العربية. */
    const x = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ start: x > 4, end: max > 4 && x < max - 4 });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", measure); ro.disconnect(); };
  }, [measure]);

  const by = (dir: -1 | 1) => {
    const el = box.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(140, el.clientWidth * 0.7), behavior: "smooth" });
  };

  return (
    <div className="bz-wtbwrap">
      {/* في RTL «السابق» على اليمين: نحرّك بالموجب للرجوع */}
      <button type="button" aria-label="أدوات قبل" tabIndex={-1}
        onMouseDown={(e) => { e.preventDefault(); by(1); }}
        className={`bz-wtbar ${edge.start ? "is-on" : ""}`}>
        <FontAwesomeIcon icon={faChevronRight} className="h-3 w-3" />
      </button>

      <div ref={box} className="bz-wtb">{children}</div>

      <button type="button" aria-label="أدوات بعد" tabIndex={-1}
        onMouseDown={(e) => { e.preventDefault(); by(-1); }}
        className={`bz-wtbar ${edge.end ? "is-on" : ""}`}>
        <FontAwesomeIcon icon={faChevronLeft} className="h-3 w-3" />
      </button>
    </div>
  );
}

/** لوحة ألوان صغيرة تُفتح تحت الزرّ */
function Swatches({
  icon, title, colors, onPick,
}: {
  icon: typeof faBold;
  title: string;
  colors: string[];
  onPick: (c: string) => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button ref={btn} type="button" title={title} aria-label={title} aria-expanded={open}
        onMouseDown={(e) => { e.preventDefault(); setOpen((v) => !v); }}
        className={`bz-wbtn ${open ? "is-on" : ""}`}>
        <FontAwesomeIcon icon={icon} className="h-[15px] w-[15px]" />
      </button>
      {open && (
        /* لوحة الألوان كانت مقصوصة بانزلاق الشريط مثل الجدول تماماً */
        <Pop anchor={btn} onClose={close} className="bz-wpal">
          {colors.map((c) => (
            <button key={c} type="button" title={c} aria-label={c}
              onMouseDown={(e) => { e.preventDefault(); onPick(c); setOpen(false); }}
              style={{ background: c }} />
          ))}
        </Pop>
      )}
    </>
  );
}

/* ── قارئ Word: يُحمَّل عند الطلب فقط ── */
interface MammothLike {
  convertToHtml: (opt: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string; messages?: { message?: string }[] }>;
}
let mammothPromise: Promise<MammothLike | null> | null = null;

function loadMammoth(): Promise<MammothLike | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const w = window as unknown as { mammoth?: MammothLike };
  if (w.mammoth) return Promise.resolve(w.mammoth);
  if (mammothPromise) return mammothPromise;

  /* ١٥٠KB تُحمَّل **فقط** حين يرفع الأستاذ ملفّاً — لا في كل غرفة.
     الغرفة تعمل على شبكات بطيئة، ولا يجوز أن يدفع كل تلميذ ثمن ميزة
     لا يستعملها. */
  mammothPromise = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";
    s.async = true;
    s.onload = () => resolve((window as unknown as { mammoth?: MammothLike }).mammoth ?? null);
    s.onerror = () => { mammothPromise = null; resolve(null); };
    document.body.appendChild(s);
  });
  return mammothPromise;
}
