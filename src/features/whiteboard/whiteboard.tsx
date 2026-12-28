"use client";

import { authHeader } from "@/lib/firebase/auth-header";
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { TableBar, TypingBar } from "@/features/whiteboard/typing-bar";
import { CARD_W, MAX_COLS, MAX_ROWS, REF_H, REF_W, cardLook, cellAt, drawCard, drawLines, drawTable, fitTable, gripAt, gripsOf, layoutCard, layoutTable, parseTable, pullTable, stored, tableText, wrapTyped, type TableData, type TableFit, type TableGrip } from "@/features/whiteboard/rich";
import { ChalkTray, type TrayQuick } from "@/features/whiteboard/chalk-tray";
import { INK_STEP, inkDist, slim, tidy, traceInk } from "@/features/whiteboard/ink";
import { InkSender, InkStage } from "@/features/whiteboard/live-ink";
import { NIGHT, CHALK_FONT, toChalk, BOARD_REF_W, type BoardApi, type KitShape } from "@/features/whiteboard/night";
import { pickShape, boundsOf, describeShape, closedPathName, setTextRef, TEXT_PAD, type Bounds } from "@/features/whiteboard/shape-geometry";
import { drawMath, looksLikeMath } from "@/features/whiteboard/math-render";
import { typedToTex } from "@/features/rooms/qism/plain-math";
import { parseTex, toPlain } from "@/features/whiteboard/math-tree";
import { ShapeActionsSheet } from "@/features/whiteboard/shape-actions";
import {
  listenMarks, listenSavedMarks, recordMarkSaved, tagInfo,
  setMark, clearMark,
  type ShapeMark, type MarkTag,
} from "@/features/whiteboard/marks";
import { saveFlashcard } from "@/features/study/save-flashcard";
import { toast as notify } from "@/components/ui/toast";
import { BoardHistory, agoText, partial } from "@/features/whiteboard/board-history";
import { RewindBar, type RewindView } from "@/features/whiteboard/rewind-bar";
import { ref, get, onValue, set, remove, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { onLive } from "@/lib/firebase/live";
import { Icon, type IconName } from "@/components/ui/icon";
import {
  FloatingConsole, ConsoleZone, ConsoleDivider, ConsoleButton, ContextBar, ContextButton,
  ConsoleSwatch, StageIndicator,
} from "@/components/ui/console";

import {
  faPen,
  faHighlighter,
  faSlash,
  faArrowRight,
  faSquare,
  faCircle,
  faFont,
  faEraser,
  faArrowPointer,
  faNoteSticky,
  faCompass,
  faRulerCombined,
} from "@fortawesome/free-solid-svg-icons";
import { recognize } from "@/features/whiteboard/smart/recognize";
import { FORMULA_GROUPS, formulaGroup, type FormulaGroupId } from "@/features/whiteboard/formula-palette";
import { useRouter } from "next/navigation";
import {
  toggleFullscreen, isFullscreen, onFullscreenChange, orientationLockSupported,
} from "@/lib/fullscreen";
import { useAuth } from "@/features/auth/auth-provider";

interface Point {
  x: number;
  y: number;
}
type Kind = "pen" | "highlighter" | "line" | "arrow" | "rect" | "ellipse" | "text" | "note" | "table" | "arc" | "angle" | "eraser";
/** أوّل حرف في النصّ عربيّ: يُكتب من اليمين */
const ARABIC_START = /^[^\p{L}]*[\u0600-\u06FF]/u;

interface Shape {
  id: string;
  uid: string;
  kind: Kind;
  color: string;
  size: number;
  points: Point[];
  text?: string;
  /** خطّ يد حرّ: يُرسم منحنى أملس لا أضلاعاً */
  f?: 1;
}

/** نصّ العنصر كما يُقرأ: الجدول أسطر لا بيانات */
const plainOf = (s?: Shape | null) => (s?.kind === "table" ? tableText(s.text) : s?.text);

/** ما يُكتب الآن على اللوح */
interface Editing {
  x: number; y: number; right?: number; value: string; note?: boolean; editId?: string;
  /** «القسم»: لون النصّ وحجمه ونوع البطاقة أثناء الكتابة */
  color?: string; size?: number; card?: number;
  cell?: { id: string; r: number; c: number };
  /** أعرض ما يصله السطر: الجزء الظاهر على الهاتف، لا طرف اللوح البعيد */
  max?: number;
}

/* أيقونات الأدوات في الكونسول — من نظام أيقونات BacZone الموحّد */
/* تسمية النوع التي تظهر في لسان الكائن — العنصر الثاني من توقيع BacZone */
const KIND_LABEL: Record<Kind, string> = {
  pen: "رسم", highlighter: "تظليل", line: "خط", arrow: "سهم",
  rect: "مستطيل", ellipse: "دائرة", text: "نصّ", note: "بطاقة", table: "جدول", arc: "قوس", angle: "زاوية", eraser: "ممحاة",
};

const TOOL_ICON: Record<ToolId, IconName> = {
  select: "cursor", pen: "pen", highlighter: "marker", line: "line",
  laser: "target", arrow: "arrow", rect: "square", ellipse: "circle", text: "text", note: "note", table: "grid", arc: "compass", angle: "ruler", eraser: "eraser",
};

const COLORS = ["#111827", "#ef4444", "#2563eb", "#16a34a", "#f59e0b", "#8b5cf6"];
const SIZES = [2, 4, 8];

/* مقاسات النصّ منفصلة عن سماكة القلم عمداً.
   كان النصّ يستعمل سماكة القلم (2/4/8) وتُضرب في 8 → 16 و32 و64 بكسل.
   64 بكسل يملأ ثلث اللوح بكلمة واحدة، وهو ما جعل النصّ يظهر ضخماً.
   القيم هنا تُعطي 14 · 18 · 24 · 34 بكسل، والافتراضي 18 — مقاس قراءة
   حقيقي على اللوح. */
/* ── ألوان البطاقة اللاصقة ──
   ليست ألواناً للزينة: كل لون يحمل معنى ثابتاً في نظام BacZone، فيتعلّم
   التلميذ قراءة اللوح بلمحة. الكهرماني أوّلاً لأنّه لون «ما يخصّ التلميذ»
   في التصميم كلّه، وهو الأشيع في الالتقاط. */
const NOTE_COLORS: { bg: string; ink: string; label: string }[] = [
  { bg: "#FDF4E7", ink: "#8A5A12", label: "للحفظ" },
  { bg: "#EDF2FE", ink: "#1A3FB0", label: "فكرة" },
  { bg: "#FDEEED", ink: "#A3322B", label: "خطأ شائع" },
  { bg: "#EAF6F1", ink: "#146344", label: "خلاصة" },
];

const TEXT_SIZES = [1.75, 2.25, 3, 4.25];
/* «القسم»: أكثر التلاميذ على الهاتف، فالكتابة أكبر كي تُقرأ عندهم دون تكبير */
const NIGHT_TEXT = [2.6, 3.6, 4.8, 6.4];
const MATH_SIZE = 4.6;
const TEXT_SIZE_LABEL = ["صغير", "عادي", "كبير", "عنوان"];
/* نسبة اللوح الثابتة.
   كانت اللوحة تأخذ شكل الحاوية أيًّا كان، والإحداثيات محفوظة نسبيّة (0..1) —
   فالدائرة المرسومة على الحاسوب (نسبة ١٫٦٧) تصل الهاتف (نسبة ٠٫٥٨) بيضاويّةً
   ممطوطة، والكتابة تبدو طويلة. الآن اللوح يحتفظ بنسبة واحدة على كل الأجهزة
   ويُوسَّط داخل المساحة المتاحة، فما يراه الأستاذ هو ما يراه التلميذ بالضبط. */
/* نسبة اللوح: ١٦:٩ — واحدة للأستاذ والتلميذ، وعلى الحاسوب والهاتف معاً.
   كانت ١٦:١٠، وهي نسبة لا تطابق شكل أيّ شاشة حديثة فيبقى هامش لا
   يُستعمل. ١٦:٩ نسبة الشاشات نفسها، فيكبر اللوح على الحاسوب إلى أقصى
   ما تسمح به المساحة، ويظلّ على الهاتف **نفس اللوح** موسّطاً لا شكلاً
   آخر — فما يراه التلميذ هو ما يراه الأستاذ بالضبط. */
const BOARD_AR = 16 / 9;
/* إطار أطول من السبورة بهذا القدر: هامش فوقها وتحتها لا يُكتب عليه، فيملؤه
   من بيده القلم بالتكبير (القياس على الإطار نفسه لا على نوع الجهاز) */
const TALL = 1.2;

/* الاختيار أداة تفاعل لا نوع شكل — لذلك يبقى خارج Kind
   فلا يتسرّب إلى قاعدة البيانات ولا يُخزَّن كشكل. */
/* و«مؤشّر» يضيء للحاضرين ولا يُحفظ */
type ToolId = Kind | "select" | "laser";

/* الممحاة بمقاس الإصبع لا بمقاس الطباشير: كانت ترسم خطّاً رفيعاً فلا تمحو كلمة */
const RUB = (size: number) => (size <= 2 ? 26 : size <= 4 ? 46 : 84);

const TOOLS: { id: ToolId; icon: typeof faPen; label: string }[] = [
  { id: "select", icon: faArrowPointer, label: "اختيار" },
  { id: "pen", icon: faPen, label: "قلم" },
  { id: "highlighter", icon: faHighlighter, label: "تحديد" },
  { id: "line", icon: faSlash, label: "خط" },
  { id: "arrow", icon: faArrowRight, label: "سهم" },
  { id: "rect", icon: faSquare, label: "مستطيل" },
  { id: "ellipse", icon: faCircle, label: "دائرة" },
  { id: "text", icon: faFont, label: "نص" },
  { id: "note", icon: faNoteSticky, label: "بطاقة لاصقة" },
  { id: "arc", icon: faCompass, label: "مدوّر" },
  { id: "angle", icon: faRulerCombined, label: "منقلة" },
  { id: "eraser", icon: faEraser, label: "ممحاة" },
];

export function Whiteboard({ roomId, canDraw = true, canClear = canDraw, roomName, subject, consoleExtras, look = "paper", apiRef, kitOpen, onToggleKit, onRewind, quick, onEditMath, full }: {
  roomId: string; canDraw?: boolean;
  /** تنظيف السبورة: لصاحب الغرفة والمشرف. من بيده القلم وحده لا يمسح ما كتبه غيره */
  canClear?: boolean; roomName?: string; subject?: string | null;
  /** «night»: سبورة القسم الليلية بالطباشير. البيانات نفسها، والعرض وحده يتغيّر. */
  look?: "paper" | "night";
  /** أوامر تطلبها الغرفة من السبورة: إدراج رسم جاهز، صورة، رجوع دقيقة */
  apiRef?: MutableRefObject<BoardApi | null>;
  kitOpen?: boolean;
  onToggleKit?: () => void;
  /** أزرار المادّة الظاهرة في حافّة الطباشير (معادلة، منحنى، خطّ زمني…) */
  quick?: TrayQuick[];
  /** تعديل معادلة موجودة في محرّر المعادلات */
  onEditMath?: (id: string, tex: string) => void;
  /** يُخبر الغرفة أنّ التلميذ يشاهد ما قبل دقيقة */
  onRewind?: (on: boolean) => void;
  /** الغرفة تملأ الشاشة بنفسها، ومعها أزرارها وأسئلتها */
  full?: { on: boolean; toggle: () => void };
  /* منطقة إضافية تُحقن في كونسول اللوح من صفحة الغرفة.
     الكونسول واحد في التصميم: اللوح يملكه، والغرفة تُسلّمه منطقتها،
     فلا يُبنى كونسولان فوق بعضهما. اختيارية — القيمة الغائبة لا تُصيّر شيئاً. */
  consoleExtras?: ReactNode;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  /** ما يكتبه الآخرون الآن، والمؤشّر */
  const liveRef = useRef<HTMLCanvasElement>(null);

  const shapes = useRef<Shape[]>([]);
  const night = look === "night";
  const nightRef = useRef(night);
  nightRef.current = night;
  setTextRef(night);
  /* شريط ما كُتب ومُحي: به يعيد التلميذ ما فاته، في جهازه وحده */
  const history = useRef(new BoardHistory<Shape>());
  const firstLoad = useRef(true);
  const replay = useRef<{ pos: number; playing: boolean; speed: number; last: number; cached: number; fresh: boolean } | null>(null);
  const replayCache = useRef<HTMLCanvasElement | null>(null);
  const stopRewindRef = useRef<() => void>(() => {});
  const showRewindRef = useRef<() => void>(() => {});
  const drawnIds = useRef<Set<string>>(new Set());

  /* بصمة العنصر — لكشف **التعديل** لا الإضافة والحذف وحدهما.
     المستمع كان يعالج حالتين فقط: عنصر جديد، أو عنصر محذوف. أمّا تغيّر
     نقاط عنصر موجود (تحريك · تحجيم · تحرير نصّ) فكان يمرّ دون أثر،
     لأنّ معرّفه في drawnIds أصلاً — فلا يرى التلاميذ أيّ حركة.
     نقارن الطول وأوّل نقطة وآخرها والخصائص المرئية: يكشف الإزاحة
     والتحجيم بيقين، وأرخص بكثير من مقارنة مصفوفة النقاط كاملة. */
  const sigs = useRef<Map<string, string>>(new Map());

  function shapeSig(s: Shape): string {
    const a = s.points[0];
    const z = s.points[s.points.length - 1];
    return [
      s.points.length,
      a ? `${a.x.toFixed(5)},${a.y.toFixed(5)}` : "",
      z ? `${z.x.toFixed(5)},${z.y.toFixed(5)}` : "",
      s.size, s.color, s.kind, s.text ?? "",
    ].join("|");
  }
  const redoStack = useRef<Shape[]>([]);
  /** هل يوجد ما يُتراجع عنه وما يُعاد؟ الزرّان يخفتان حين لا */
  const [redoN, setRedoN] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  function dropRedo() { redoStack.current = []; setRedoN(0); }
  const redrawScheduled = useRef(false);

  const drawing = useRef(false);
  const currentShape = useRef<Shape | null>(null);

  const [tool, setTool] = useState<ToolId>("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(SIZES[1]);
  // لوحة الرموز الرياضية — كانت صفًّا دائمًا، صارت تظهر عند الطلب فقط
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [formulaGroupId, setFormulaGroupId] = useState<FormulaGroupId>("math");
  // تحويل الرسم الحرّ إلى أشكال مثالية — يُعطَّل للمواد التي تحتاج رسمًا عضويًّا (الأحياء)
  const [smartShapes, setSmartShapes] = useState(true);
  // شارة «تراجع» بعد تحويل ناجح — الذكاء الذي لا يمكن رفضه إزعاج
  const [snapUndo, setSnapUndo] = useState<{ shapedId: string; original: Shape; label: string } | null>(null);
  /* سحب عنصر محدَّد: تحريك أو تحجيم من إحدى الزوايا الأربع.
     نحتفظ بنسخة من النقاط الأصلية فتُحسب كل خطوة من الأصل لا تراكميًّا. */
  const dragRef = useRef<{
    mode: "move" | "resize" | "table";
    origSize?: number;
    /** سحب خطّ من خطوط الجدول */
    grip?: TableGrip;
    origText?: string;
    corner?: "nw" | "ne" | "sw" | "se";
    start: Point;
    orig: Point[];
    b: { x0: number; y0: number; x1: number; y1: number };
  } | null>(null);
  const [grid, setGrid] = useState(true);
  /* ما يُرجعه زرّ «تراجع» غير آخر رسمة: نقل عنصر أو تغيير مقاسه، وتنظيف السبورة */
  const editLog = useRef<({ at: number; page: number; id: string; back: { points: Point[]; size: number; text?: string } } | { at: number; back: Record<string, unknown> })[]>([]);
  const [wiped, setWiped] = useState<{ all: boolean } | null>(null);
  /** شريط مقاسات الجدول المحدَّد */
  const [sizing, setSizing] = useState(false);

  /* ── تكبير وتحريك اللوح ──
     على شاشة ٦ إنش يكون خطّ يد الأستاذ صغيراً جداً حتى واللوح بعرض
     الشاشة كاملاً. التكبير يحلّ ذلك بلا أن يمسّ نظام الإحداثيات:
     تحويل CSS على عنصر اللوح، و`getPoint` يقيس بـ
     `getBoundingClientRect` فيحسب النسبة صحيحةً تلقائياً مهما كان
     التكبير — فلا سطر واحد في منطق الرسم يتغيّر. */
  const [view, setView] = useState({ k: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [stamp, setStamp] = useState<string | null>(null);
  // التحديد: الحالة للواجهة، والمرجع ليقرأه الرسم دون إعادة إنشاء الدوال
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  // التلميذ لا يرسم، فالاختيار عنده دائم بلا زر إضافي
  const selecting = !canDraw || tool === "select";
  const selectingRef = useRef(selecting);
  const canDrawRef = useRef(canDraw);
  // درج الإجراءات + مؤقّت الضغط المطوّل
  const [actionsOpen, setActionsOpen] = useState(false);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  // Smart Highlights
  const [marks, setMarks] = useState<Record<string, ShapeMark>>({});
  const marksRef = useRef<Record<string, ShapeMark>>({});
  const [toast, setToast] = useState<{ tag: MarkTag; text?: string } | null>(null);
  const savedMarks = useRef<Set<string>>(new Set());
  const seenMarks = useRef<Set<string>>(new Set());

  // الصفحات: صفحة نشطة متزامنة + عدد الصفحات
  const [activePage, setActivePage] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  // Follow Teacher: صفحة الأستاذ، وهل يتابعها هذا المستخدم؟
  const [teacherPage, setTeacherPage] = useState(0);
  const [following, setFollowing] = useState(true);
  const followingRef = useRef(true);

  const toolRef = useRef(tool);
  const colorRef = useRef(color);
  const sizeRef = useRef(size);
  const stampRef = useRef(stamp);
  toolRef.current = tool;
  colorRef.current = color;
  sizeRef.current = size;
  stampRef.current = stamp;
  selectingRef.current = selecting;
  selectedRef.current = selectedId;
  canDrawRef.current = canDraw;
  marksRef.current = marks;
  followingRef.current = following;

  // مسار الأشكال للصفحة النشطة
  const strokesPath = `roomLive/${roomId}/whiteboard/pages/${activePage}/strokes`;
  /* حين يُكبَّر اللوح في الهاتف نرفع دقّة الرسم معه، وإلّا ظهر الخطّ باهتاً */
  const resRef = useRef(1);
  const dpr = () => (window.devicePixelRatio || 1) * resRef.current;

  // يزيل أي قيمة undefined قبل الكتابة (Firebase يرفض undefined)
  const clean = (o: Record<string, unknown>) => {
    const r: Record<string, unknown> = {};
    for (const k in o) if (o[k] !== undefined) r[k] = o[k];
    return r;
  };

  // ── رسم شكل على سياق معيّن ──
  /* أثناء الكتابة: خانة الجدول المفتوحة، والعنصر الذي يُعدَّل (يُخفى تحت خانة
     الكتابة)، وما يُكتب على الهاتف (يُرسم على اللوح حرفاً بحرف) */
  const liveCell = useRef<{ id: string; r: number; c: number; hide: boolean } | null>(null);
  const hidden = useRef<string | null>(null);
  const draft = useRef<Shape | null>(null);

  const drawShape = useCallback((s: Shape, ctx: CanvasRenderingContext2D) => {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const P = (p: Point) => ({ x: p.x * w, y: p.y * h });
    /* السبورة الليلية: المقاسات نسبةٌ من عرض اللوح لا بكسلات ثابتة، فيرى
       الهاتف ما رسمه الأستاذ بالتناسب نفسه. الورقية تبقى كما كانت. */
    const chalk = nightRef.current;
    const U = chalk ? w / BOARD_REF_W : dpr();
    const ink0 = chalk && s.kind !== "note" ? toChalk(s.color) : s.color;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = ink0;
    ctx.fillStyle = ink0;
    ctx.lineWidth = chalk ? Math.max(1.1 * dpr(), s.size * U) : s.size * U;
    if (s.kind === "eraser") ctx.globalCompositeOperation = "destination-out";
    else if (s.kind === "highlighter") ctx.globalAlpha = 0.35;

    const pts = s.points;
    if (s.kind === "pen" || s.kind === "highlighter" || s.kind === "eraser") {
      if (pts.length) {
        ctx.beginPath();
        const a = P(pts[0]);
        ctx.moveTo(a.x, a.y);
        if (s.f && pts.length > 1) { ctx.beginPath(); traceInk(ctx, pts, w, h); }
        else for (let i = 1; i < pts.length; i++) {
          const b = P(pts[i]);
          ctx.lineTo(b.x, b.y);
        }
        if (pts.length === 1) ctx.lineTo(a.x + 0.5, a.y + 0.5);
        ctx.stroke();
      }
    } else if (s.kind === "line" || s.kind === "arrow") {
      if (pts.length >= 2) {
        const a = P(pts[0]);
        const b = P(pts[1]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (s.kind === "arrow") {
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const head = 10 * U + s.size * U;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - head * Math.cos(ang - Math.PI / 6), b.y - head * Math.sin(ang - Math.PI / 6));
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - head * Math.cos(ang + Math.PI / 6), b.y - head * Math.sin(ang + Math.PI / 6));
          ctx.stroke();
        }
      }
    } else if (s.kind === "rect") {
      if (pts.length >= 2) {
        const a = P(pts[0]);
        const b = P(pts[1]);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
    } else if (s.kind === "ellipse") {
      if (pts.length >= 2) {
        const a = P(pts[0]);
        const b = P(pts[1]);
        ctx.beginPath();
        ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (s.kind === "arc") {
      const [c, a, b] = pts;
      if (c && a && b) {
        const C = P(c), A = P(a), B = P(b);
        const r = Math.hypot(A.x - C.x, A.y - C.y);
        const a0 = Math.atan2(A.y - C.y, A.x - C.x);
        const a1 = Math.atan2(B.y - C.y, B.x - C.x);
        ctx.beginPath();
        // فرق ضئيل جداً = دائرة كاملة، وإلّا اختفى القوس عند 360°
        if (Math.abs(a1 - a0) < 1e-4) ctx.arc(C.x, C.y, r, 0, Math.PI * 2);
        else ctx.arc(C.x, C.y, r, a0, a1);
        ctx.stroke();
        // نقطة المركز: أثر الإبرة، تُساعد على البناء الهندسي التالي
        ctx.save();
        ctx.fillStyle = ink0;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(C.x, C.y, Math.max(1.5, s.size * 0.6) * U, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (s.kind === "angle") {
      const [v, a, b] = pts;
      if (v && a && b) {
        const V = P(v), A = P(a), B = P(b);
        const r = Math.hypot(A.x - V.x, A.y - V.y);
        const a0 = Math.atan2(A.y - V.y, A.x - V.x);
        const a1 = Math.atan2(B.y - V.y, B.x - V.x);
        // الشعاعان
        ctx.beginPath();
        ctx.moveTo(V.x, V.y); ctx.lineTo(A.x, A.y);
        ctx.moveTo(V.x, V.y); ctx.lineTo(B.x, B.y);
        ctx.stroke();
        // قوس القياس عند ثلث الشعاع — لا يزاحم الرأس ولا يبتلع الشكل
        const ar = Math.max(14 * U, r * 0.32);
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(V.x, V.y, ar, a0, a1);
        ctx.stroke();
        // القيمة بالدرجات — الغرض من المنقلة أن تقرأ رقماً
        let deg = Math.abs((a1 - a0) * 180 / Math.PI);
        if (deg > 360) deg = 360;
        if (deg > 180) deg = 360 - deg;
        const mid = (a0 + a1) / 2;
        const lr = ar + 13 * U;
        ctx.globalAlpha = 1;
        ctx.font = `600 ${12 * U}px system-ui, sans-serif`;
        ctx.direction = "ltr";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = ink0;
        ctx.fillText(`${Math.round(deg)}°`, V.x + lr * Math.cos(mid), V.y + lr * Math.sin(mid));
        ctx.restore();
      }
    } else if (s.kind === "table" || (chalk && (s.kind === "note" || (s.kind === "text" && s.text?.includes("\n"))))) {
      ctx.scale(w / REF_W, w / REF_W);
      if (s.kind === "table") drawTable(ctx, s, chalk, liveCell.current?.id === s.id ? liveCell.current : null);
      else if (s.kind === "note") drawCard(ctx, s);
      else drawLines(ctx, s, ink0);
    } else if (s.kind === "note" && s.text) {
      /* الصندوق من نقطتيه — لا عرض ثابت ولا خطّ يتضخّم.
         النصّ يلتفّ داخل عرض الصندوق، ويصغر تلقائياً إن ضاق الصندوق
         عن استيعاب أسطره: هذا معنى «النصّ يكبر معه» — يتبع الصندوق. */
      const a = P(pts[0]);
      const b = pts[1] ? P(pts[1]) : { x: a.x - 190 * U, y: a.y + 84 * U };
      const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
      const bw = Math.abs(b.x - a.x), bh = Math.abs(b.y - a.y);
      const k = U;
      const rr = 6 * k;

      ctx.save();
      ctx.shadowColor = "rgba(19,23,34,.14)";
      ctx.shadowBlur = 8 * k;
      ctx.shadowOffsetY = 2 * k;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(x0 + rr, y0);
      ctx.arcTo(x0 + bw, y0, x0 + bw, y0 + bh, rr);
      ctx.arcTo(x0 + bw, y0 + bh, x0, y0 + bh, rr);
      ctx.arcTo(x0, y0 + bh, x0, y0, rr);
      ctx.arcTo(x0, y0, x0 + bw, y0, rr);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const ink = NOTE_COLORS.find((c) => c.bg === s.color)?.ink ?? "#333";
      const padX = 9 * k, padY = 8 * k;
      const maxW = Math.max(20, bw - padX * 2);

      // نبحث عن أكبر مقاس يجعل النصّ يستوعب داخل الصندوق
      let px = Math.max(10 * k, Math.min(s.size * 7 * k, bh * 0.5));
      let lines: string[] = [];
      for (let guard = 0; guard < 14; guard++) {
        ctx.font = `600 ${px}px system-ui, sans-serif`;
        lines = [];
        let cur = "";
        for (const w of s.text.split(/\s+/)) {
          const t = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
          else cur = t;
        }
        if (cur) lines.push(cur);
        if (lines.length * px * 1.4 + padY * 2 <= bh || px <= 10 * k) break;
        px = Math.max(10 * k, px * 0.9);
      }

      ctx.save();
      ctx.beginPath();                    // لا يفيض حرف واحد خارج الصندوق
      ctx.rect(x0, y0, bw, bh);
      ctx.clip();
      ctx.fillStyle = ink;
      ctx.font = `600 ${px}px system-ui, sans-serif`;
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      const lh = px * 1.4;
      lines.forEach((ln, i) => ctx.fillText(ln, x0 + bw - padX, y0 + padY + i * lh));
      ctx.restore();
    } else if (s.kind === "text" && s.text) {
      const a = P(pts[0]);
      const px = s.size * 8 * U;
      /* 🐛 المعادلة كانت تُرسَم نصّاً عادياً بعد تحويل الأسّ إلى حرف
         Unicode مرتفع — وأيّ أسّ ليس رقماً أو `n`/`i` كان يسقط إلى
         `^${ch}` فيظهر رمز `^` حرفياً على اللوح.

         الآن ما يحتوي علامات رياضية يُخطَّط تخطيطاً حقيقياً: الأسّ
         مرفوع بخطّ أصغر، والدليل منخفض، والكسر بخطّ أفقي، والجذر
         بسقفه — فلا يظهر `^` ولا `_` ولا `{}` أبداً، ومع أي أسّ
         مهما طال (`n+1` مثلاً). */
      if (looksLikeMath(s.text)) {
        ctx.fillStyle = ink0 || "#131722";
        drawMath(ctx, s.text, a.x, a.y, px);
      } else {
        ctx.font = chalk ? `600 ${px}px ${CHALK_FONT}` : `bold ${px}px sans-serif`;
        /* نُثبّت الاتجاه والمحاذاة صراحةً.
           البطاقة ولسان النوع وشارة الوسم تضبط `rtl`/`right`؛ ولو تسرّبت
           أيٌّ منها إلى هنا لرُسم النصّ **يساراً** من نقطته، بينما يحسب
           boundsOf مداه يميناً — فيظهر إطار التحديد بجانب النصّ لا حوله. */
        ctx.direction = chalk && /[\u0600-\u06FF]/.test(s.text) ? "rtl" : "ltr";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(s.text, a.x, a.y);
      }
    }
    ctx.restore();
  }, []);

  /** دوائر التكبير في الزوايا، ولا تخرج من حافّة اللوح فتختفي */
  const handles = (ctx: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, ink: string) => {
    const per = ctx.canvas.width / ((ctx.canvas.clientWidth || 1) * viewRef.current.k), r = (nightRef.current ? 8 : 4.5) * per;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = ink;
    ctx.lineWidth = r * 0.42;
    const cl = (v: number, m: number) => Math.max(r * 1.25, Math.min(m - r * 1.25, v));
    for (const [cx, cy] of [[X, Y], [X + W, Y], [X, Y + H], [X + W, Y + H]]) {
      ctx.beginPath();
      ctx.arc(cl(cx, ctx.canvas.width), cl(cy, ctx.canvas.height), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };

  const fullRedraw = useCallback(() => {
    const ctx = mainRef.current?.getContext("2d");
    const canvas = mainRef.current;
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const selInk = nightRef.current ? "#8E9BFF" : "#3044E0";
    const rp = replay.current;
    if (rp) {
      /* ما اكتمل يُرسم مرّة في لوح جانبيّ، وفوقه وحده ما يُكتب الآن: يبقى
         سلساً على هاتف ضعيف وسبورة ممتلئة */
      const { i, f } = history.current.stepAt(rp.pos);
      const { before, now } = history.current.frame(i);
      const c = (replayCache.current ??= document.createElement("canvas"));
      if (rp.cached !== i || c.width !== canvas.width || c.height !== canvas.height) {
        c.width = canvas.width; c.height = canvas.height;
        const cx = c.getContext("2d");
        if (cx) for (const s of before) drawShape(s, cx);
        rp.cached = i;
      }
      ctx.drawImage(c, 0, 0);
      for (const s of now) { const p = partial(s, f); if (p) drawShape(p, ctx); }
      return;
    }
    for (const s of shapes.current) if (s.id !== hidden.current) drawShape(s, ctx);
    if (draft.current) drawShape(draft.current, ctx);

    // العلامات — خط رفيع بلون الوسم حول العنصر.
    // خفيف عمداً: الملاحظات تقول ألّا يقطع التعليم تركيز التلميذ.
    const dprv = window.devicePixelRatio || 1;
    for (const [shapeId, m] of Object.entries(marksRef.current)) {
      /* وسم المجموعة: نرسم إطاراً واحداً حول أعضائها كلّهم بدل إطار
         لكل ضربة — وهو سبب تراكم الشارات في لقطتك. */
      const ids = m.members && m.members.length > 1 ? m.members : [shapeId];
      let mb: Bounds | null = null;
      for (const id of ids) {
        const sh = shapes.current.find((x) => x.id === id);
        const b2 = sh ? boundsOf(sh) : null;
        if (!b2) continue;
        mb = mb
          ? { x0: Math.min(mb.x0, b2.x0), y0: Math.min(mb.y0, b2.y0),
              x1: Math.max(mb.x1, b2.x1), y1: Math.max(mb.y1, b2.y1) }
          : b2;
      }
      if (!mb) continue;
      const info = tagInfo(m.tag);
      const w = canvas.width, h = canvas.height;
      ctx.save();
      ctx.strokeStyle = info.color;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2 * dprv;
      ctx.strokeRect(mb.x0 * w, mb.y0 * h, (mb.x1 - mb.x0) * w, (mb.y1 - mb.y0) * h);
      ctx.globalAlpha = 1;
      // شارة ملوّنة + التسمية بالأبيض بدل الرمز التعبيري — نفس لغة لسان النوع
      const mfs = 11 * dprv;
      ctx.font = `600 ${mfs}px system-ui, sans-serif`;
      ctx.direction = "rtl";
      ctx.textBaseline = "middle";
      const mPadX = 6 * dprv;
      const mTw = ctx.measureText(info.label).width + mPadX * 2;
      const mTh = 16 * dprv;
      const mTx = mb.x1 * w - mTw;
      const mTy = Math.max(mb.y0 * h - mTh - 3 * dprv, 0);
      const mRr = 4 * dprv;
      ctx.beginPath();
      ctx.moveTo(mTx + mRr, mTy);
      ctx.arcTo(mTx + mTw, mTy, mTx + mTw, mTy + mTh, mRr);
      ctx.arcTo(mTx + mTw, mTy + mTh, mTx, mTy + mTh, mRr);
      ctx.arcTo(mTx, mTy + mTh, mTx, mTy, mRr);
      ctx.arcTo(mTx, mTy, mTx + mTw, mTy, mRr);
      ctx.closePath();
      ctx.fillStyle = info.color;
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "right";
      ctx.fillText(info.label, mTx + mTw - mPadX, mTy + mTh / 2);
      ctx.restore();
    }

    // ── إطار التحديد أثناء السحب ──
    if (marquee.current) {
      const { a, b } = marquee.current;
      const w = canvas.width, h = canvas.height;
      const k = window.devicePixelRatio || 1;
      const X = Math.min(a.x, b.x) * w, Y = Math.min(a.y, b.y) * h;
      const W = Math.abs(b.x - a.x) * w, H = Math.abs(b.y - a.y) * h;
      ctx.save();
      ctx.fillStyle = "rgba(120,135,255,.14)";
      ctx.fillRect(X, Y, W, H);
      ctx.strokeStyle = selInk;
      ctx.lineWidth = 1.5 * k;
      ctx.setLineDash([5 * k, 4 * k]);
      ctx.strokeRect(X, Y, W, H);
      ctx.restore();
    }

    // ── الإطار الجامع للعناصر المحدَّدة بالإطار ──
    if (multiRef.current.size > 0) {
      const mb2 = multiBounds();
      if (mb2) {
        const w = canvas.width, h = canvas.height;
        const k = window.devicePixelRatio || 1;
        const pad = 6 * k;
        const X = mb2.x0 * w - pad, Y = mb2.y0 * h - pad;
        const W = (mb2.x1 - mb2.x0) * w + pad * 2, H = (mb2.y1 - mb2.y0) * h + pad * 2;
        ctx.save();
        ctx.fillStyle = "rgba(120,135,255,.10)";
        ctx.fillRect(X, Y, W, H);
        ctx.strokeStyle = selInk;
        ctx.lineWidth = 1.5 * k;
        ctx.strokeRect(X, Y, W, H);
        // شارة العدد — تؤكّد للمستخدم كم عنصراً التقط الإطار
        const lbl = isKitGroup() ? "رسم جاهز" : `${multiRef.current.size} عنصراً`;
        ctx.font = `600 ${11 * k}px system-ui, sans-serif`;
        ctx.direction = "rtl";
        ctx.textBaseline = "middle";
        ctx.textAlign = "right";
        const tw = ctx.measureText(lbl).width + 12 * k;
        const th = 17 * k;
        const tx = X + W - tw, ty = Math.max(Y - th - 3 * k, 0);
        ctx.fillStyle = selInk;
        ctx.beginPath();
        const rr = 4 * k;
        ctx.moveTo(tx + rr, ty);
        ctx.arcTo(tx + tw, ty, tx + tw, ty + th, rr);
        ctx.arcTo(tx + tw, ty + th, tx, ty + th, rr);
        ctx.arcTo(tx, ty + th, tx, ty, rr);
        ctx.arcTo(tx, ty, tx + tw, ty, rr);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(lbl, tx + tw - 6 * k, ty + th / 2);
        if (canDrawRef.current) handles(ctx, X, Y, W, H, selInk);
        ctx.restore();
      }
    }

    // إطار العنصر المحدَّد — يُرسم هنا لا على طبقة منفصلة، فيبقى
    // ظاهراً بعد أي إعادة رسم أو تغيير حجم دون منطق إضافي
    const sel = selectedRef.current;
    if (sel) {
      const shape = shapes.current.find((x) => x.id === sel);
      const b = shape ? boundsOf(shape) : null;
      // التضييق داخل العامل الثلاثي أعلاه لا يمتدّ إلى هذه الكتلة،
      // ولسان النوع أدناه يحتاج shape مؤكَّد الوجود.
      if (shape && b) {
        const w = canvas.width, h = canvas.height;
        const k = window.devicePixelRatio || 1;
        const x = b.x0 * w, y = b.y0 * h;
        const bw = (b.x1 - b.x0) * w, bh = (b.y1 - b.y0) * h;
        const pad = 5 * k;
        const X = x - pad, Y = y - pad, W = bw + pad * 2, H = bh + pad * 2;
        // طول ذراع القوس: نسبة من الضلع مع حدّ أقصى، فلا يبتلع الأشكال الصغيرة
        const arm = Math.max(6 * k, Math.min(14 * k, Math.min(W, H) * 0.28));

        ctx.save();
        ctx.strokeStyle = selInk;              // أزرق BacZone
        ctx.lineWidth = 1 * k;
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.35;
        ctx.strokeRect(X, Y, W, H);               // إطار خافت

        // أقواس الزوايا — التوقيع البصري لـ BacZone بدل المربّعات الأربعة
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2.4 * k;
        ctx.lineCap = "round";
        ctx.beginPath();
        // أعلى يمين
        ctx.moveTo(X + W - arm, Y); ctx.lineTo(X + W, Y); ctx.lineTo(X + W, Y + arm);
        // أعلى يسار
        ctx.moveTo(X + arm, Y); ctx.lineTo(X, Y); ctx.lineTo(X, Y + arm);
        // أسفل يمين
        ctx.moveTo(X + W - arm, Y + H); ctx.lineTo(X + W, Y + H); ctx.lineTo(X + W, Y + H - arm);
        // أسفل يسار
        ctx.moveTo(X + arm, Y + H); ctx.lineTo(X, Y + H); ctx.lineTo(X, Y + H - arm);
        ctx.stroke();

        // لسان النوع فوق الإطار — يجعل اللوح مقروءًا بلا فتح شيء.
        // لا يظهر فوق الكتابة في «القسم»: يغطّي السطر الذي قبلها
        if (!(night && shape.kind === "text")) {
          const label = closedPathName(shape) ?? KIND_LABEL[shape.kind] ?? "عنصر";
          const fs = 11 * k;
          ctx.font = `600 ${fs}px system-ui, sans-serif`;
          ctx.direction = "rtl";
          ctx.textBaseline = "middle";
          const padX = 7 * k;
          const tw = ctx.measureText(label).width + padX * 2;
          const th = 17 * k;
          const tx = X + W - tw;            // يُحاذى إلى يمين الإطار (RTL)
          const ty = Y - th - 4 * k;
          const rr = 4 * k;
          ctx.beginPath();
          ctx.moveTo(tx + rr, ty);
          ctx.arcTo(tx + tw, ty, tx + tw, ty + th, rr);
          ctx.arcTo(tx + tw, ty + th, tx, ty + th, rr);
          ctx.arcTo(tx, ty + th, tx, ty, rr);
          ctx.arcTo(tx, ty, tx + tw, ty, rr);
          ctx.closePath();
          ctx.fillStyle = selInk;
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "right";
          ctx.fillText(label, tx + tw - padX, ty + th / 2);
        }

        // مقابض التحجيم — للمالك فقط (التلميذ يحدّد ليقرأ لا ليعدّل)
        if (canDrawRef.current) {
          handles(ctx, X, Y, W, H, selInk);
          if (shape.kind === "table") {
            /* مقبض على كلّ خطّ يُسحب، والخطّ المسحوب يُضيء كاملاً */
            const u = w / REF_W, uy = h / REF_H, per = w / ((canvas.clientWidth || 1) * viewRef.current.k);
            const lay = layoutTable(shape), near = { col: Math.min(...lay.cw), row: Math.min(...lay.rh) };
            const now = dragRef.current?.mode === "table" ? dragRef.current.grip : null;
            for (const { g, x: gx, y: gy, line, up } of gripsOf(shape)) {
              const live = !!now && now.k === g.k && ("i" in now ? now.i : -1) === ("i" in g ? g.i : -1);
              if (live) {
                ctx.strokeStyle = "#FFC24B"; ctx.lineWidth = 3 * per;
                ctx.beginPath(); ctx.moveTo(line[0] * u, line[1] * uy); ctx.lineTo(line[2] * u, line[3] * uy); ctx.stroke();
              }
              /* المقابض الداخلية تصغر مع الخانة، والخارجية على الإطار: لا يُغطّى المكتوب */
              const inner = "i" in g, f = inner ? Math.min(1, Math.max(0.45, (up ? near.col * u : near.row * uy) / (up ? 60 : 40) / per)) : 1;
              const a = (inner ? 9 : 13) * per * f, t = (inner ? 3 : 4) * per * f;
              const ox = g.k === "e" ? pad : g.k === "w" ? -pad : 0, oy = g.k === "s" ? pad : g.k === "n" ? -pad : 0;
              const cx = Math.max(t * 1.4, Math.min(w - t * 1.4, gx * u + ox)), cy = Math.max(t * 1.4, Math.min(h - t * 1.4, gy * uy + oy));
              ctx.lineCap = "round";
              for (const [ink, lw] of [[live ? "#FFC24B" : selInk, t * 2 + 2.4 * per], ["#ffffff", t * 2 - 1.2 * per]] as const) {
                ctx.strokeStyle = ink; ctx.lineWidth = lw;
                ctx.beginPath();
                if (up) { ctx.moveTo(cx, cy - a); ctx.lineTo(cx, cy + a); } else { ctx.moveTo(cx - a, cy); ctx.lineTo(cx + a, cy); }
                ctx.stroke();
              }
            }
          }
        }
        ctx.restore();
      }
    }
  }, [drawShape]);

  const scheduleRedraw = useCallback(() => {
    if (redrawScheduled.current) return;
    redrawScheduled.current = true;
    requestAnimationFrame(() => {
      redrawScheduled.current = false;
      fullRedraw();
    });
  }, [fullRedraw]);

  const clearPreview = useCallback(() => {
    const ctx = previewRef.current?.getContext("2d");
    const c = previewRef.current;
    if (ctx && c) ctx.clearRect(0, 0, c.width, c.height);
  }, []);

  // العلامات لهذه الصفحة
  useEffect(() => {
    const unsub = listenMarks(roomId, activePage, (m) => { setMarks(m); scheduleRedraw(); });
    return () => { if (typeof unsub === "function") unsub(); seenMarks.current = new Set(); };
  }, [roomId, activePage, scheduleRedraw]);

  // ما حُفظ سابقاً في حساب التلميذ — يمنع تكرار البطاقة نفسها
  useEffect(() => {
    if (!user || canDraw) return;
    const unsub = listenSavedMarks(user.uid, roomId, (ids) => { savedMarks.current = ids; });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, canDraw, roomId]);

  // علامة جديدة عند التلميذ: تنبيه خفيف، ونقلها إلى بطاقاته إن كانت نصاً
  useEffect(() => {
    if (canDraw || !user) return;
    for (const [shapeId, m] of Object.entries(marks)) {
      if (seenMarks.current.has(shapeId)) continue;
      seenMarks.current.add(shapeId);
      // أول تحميل للصفحة ليس حدثاً — لا نُغرق التلميذ بتنبيهات قديمة
      if (Date.now() - m.at > 60000) continue;

      setToast({ tag: m.tag, text: m.text });
      setTimeout(() => setToast(null), 3200);

      if (m.text && !savedMarks.current.has(shapeId)) {
        const info = tagInfo(m.tag);
        saveFlashcard({
          uid: user.uid,
          front: m.text,
          back: `${info.label}${roomName ? ` — ${roomName}` : ""}`,
          subject: subject || "general",
          source: roomName ? `سبورة ${roomName}` : "السبورة",
        }).then(() => recordMarkSaved(user.uid, roomId, shapeId)).catch(() => {});
      }
    }
  }, [marks, canDraw, user, roomId, roomName, subject]);

  /* ── إجراءات العنصر ──
     مشتركة بين الشريط السياقي واختصارات لوحة المفاتيح، فلا يتفرّق
     السلوكان: الحذف بالزرّ هو الحذف بـ Delete حرفياً. */

  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());

  const deleteShape = useCallback((id: string) => {
    if (!canDrawRef.current) return;
    shapes.current = shapes.current.filter((x) => x.id !== id);
    drawnIds.current.delete(id);
    remove(ref(rtdb, `${strokesPath}/${id}`));
    setSelectedId(null);
    selectedRef.current = null;
    fullRedraw();
  }, [strokesPath, fullRedraw]);

  const duplicateShape = useCallback((src: Shape) => {
    if (!canDrawRef.current || !user) return;
    const OFF = 0.02;
    const copy: Shape = {
      ...src,
      id: `${user.uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uid: user.uid,
      points: src.points.map((q) => ({ x: q.x + OFF, y: q.y + OFF })),
    };
    commit(copy);
    setSelectedId(copy.id);
    selectedRef.current = copy.id;
    fullRedraw();
  }, [user, fullRedraw]);

  /* الحفظ كبطاقة مراجعة — الإجراء الأشيع للتلميذ، فصار ضغطة واحدة.
     نُعلّم المعرّف محليّاً حتى لا يُنشئ التلميذ نسختين بضغطتين متتاليتين. */
  /* ── Math Write: من خطّ اليد إلى معادلة ──
     نقصّ **مستطيل التحديد وحده** من لوح الرسم (لا اللوح كلّه): أخفّ على
     شبكة التلميذ وأدقّ في القراءة. ثم نُرسله إلى Gemini ونضع الناتج
     كعنصر معادلة أسفل ما كُتب بخطّ اليد — كما في المرجع الذي أرسلته. */
  const [mathBusy, setMathBusy] = useState(false);
  /** المحدَّد كلّه من رسم جاهز واحد؟ لا معنى لتحويله إلى معادلة */
  function isKitGroup(): boolean {
    const gs = new Set([...multiRef.current].map((id) => (shapes.current.find((x) => x.id === id) as (Shape & { g?: string }) | undefined)?.g));
    return gs.size === 1 && !gs.has(undefined);
  }

  /* `latexToUnicode` حُذفت: كانت تُسطّح المعادلة إلى حروف Unicode
     مرتفعة، وأيّ أسّ خارج خريطتها الصغيرة كان يُطبع بالرمز `^`. صار
     التخطيط الرياضي الحقيقي في `math-render.ts` يتولّى ذلك. */

  async function mathWrite() {
    if (mathBusy || multiRef.current.size === 0) return;
    const b = multiBounds();
    const src = mainRef.current;   // الطبقة المثبّتة: كل ما رُسم فعلاً
    if (!b || !src) return;

    setMathBusy(true);
    try {
      const pad = 10;
      const x = Math.max(0, b.x0 * src.width - pad);
      const y = Math.max(0, b.y0 * src.height - pad);
      const w = Math.min(src.width - x, (b.x1 - b.x0) * src.width + pad * 2);
      const h = Math.min(src.height - y, (b.y1 - b.y0) * src.height + pad * 2);
      if (w < 8 || h < 8) return;

      const cut = document.createElement("canvas");
      cut.width = Math.round(w);
      cut.height = Math.round(h);
      const cx = cut.getContext("2d");
      if (!cx) return;
      // خلفية بيضاء: اللوح شفّاف، والنموذج يقرأ الخطّ الداكن أفضل على أبيض
      cx.fillStyle = "#ffffff";
      cx.fillRect(0, 0, cut.width, cut.height);
      cx.drawImage(src, x, y, w, h, 0, 0, cut.width, cut.height);

      const res = await fetch("/api/ocr-math", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ image: cut.toDataURL("image/png") }),
      });
      const data = (await res.json()) as { latex?: string; error?: string };
      if (!res.ok || !data.latex) {
        setToast({ tag: "mistake", text: data.error ?? "تعذّر التعرّف" });
        return;
      }
      // تُوضع أسفل خطّ اليد مباشرة، فيرى التلميذ الأصل والنتيجة معاً
      /* يُحفَظ LaTeX **كما هو**: الراسم يُخطّطه رياضياً عند كل رسم،
         فتبقى المعادلة قابلة للتصدير والفهم لاحقاً بدل أن تُسطَّح إلى
         حروف Unicode لا يمكن الرجوع منها. */

      /* المعادلة تحلّ **محلّ** خطّ اليد لا تُضاف تحته.
         كان الاثنان يبقيان معاً فيتراكمان على اللوح: خطّ يد ومعادلة
         لكل تحويل، والتلميذ يرى الشيء نفسه مكتوباً مرّتين. الآن تُوضع
         المعادلة في موضع ما كُتب، ويُحذف خطّ اليد. */
      const sh = newShape("text", { x: b.x0, y: b.y0 }, data.latex.trim());
      sh.size = TEXT_SIZES[1];
      sh.color = "#2350D9";   // المعادلة المُستخرَجة بالأزرق لتُميَّز عن خطّ اليد

      const captured = [...multiRef.current];
      commit(sh);
      for (const id of captured) {
        drawnIds.current.delete(id);
        remove(ref(rtdb, `${strokesPath}/${id}`));
      }
      shapes.current = shapes.current.filter((x) => !captured.includes(x.id));
      clearMulti();
      fullRedraw();
    } catch {
      setToast({ tag: "mistake", text: "تعذّر الاتصال" });
    } finally {
      setMathBusy(false);
    }
  }

  /** حذف كل ما التقطه الإطار — كتابة واحدة لكل عنصر ثم إعادة رسم واحدة */
  function deleteMulti() {
    if (!canDrawRef.current || multiRef.current.size === 0) return;
    for (const id of multiRef.current) {
      drawnIds.current.delete(id);
      remove(ref(rtdb, `${strokesPath}/${id}`));
    }
    shapes.current = shapes.current.filter((x) => !multiRef.current.has(x.id));
    clearMulti();
    fullRedraw();
  }

  /** وسم كل ما التقطه الإطار — هذا جوهر طلبه: أحدّد معادلة كاملة ثم أعلّمها مهمّة */
  function markMulti(tag: MarkTag) {
    if (!canDrawRef.current || multiRef.current.size === 0) return;
    const ids = [...multiRef.current];

    /* علامة **واحدة** للمجموعة كلّها، لا علامة لكل ضربة.
       معادلة من تسع ضربات كانت تُنتج تسع شارات متراكبة لا تُقرأ. */
    const anchor = ids[0];
    if (!anchor) return;

    // ضغط الوسم نفسه مرّة أخرى يُزيله — لم يكن هناك سبيل للتراجع
    const cur = marks[anchor];
    if (cur && cur.tag === tag) {
      for (const id of ids) clearMark(roomId, activePage, id);
      clearMulti();
      fullRedraw();
      return;
    }

    // ننظّف أي وسوم مفردة قديمة على الأعضاء حتى لا تبقى شارات يتيمة
    for (const id of ids) if (id !== anchor && marks[id]) clearMark(roomId, activePage, id);

    const text = ids
      .map((id) => plainOf(shapes.current.find((x) => x.id === id)))
      .filter(Boolean)
      .join(" ");
    setMark(roomId, activePage, anchor, tag, text || undefined, ids);
    fullRedraw();
  }

  const captureCard = useCallback((shape: Shape) => {
    if (!user) return;
    if (savedIds.has(shape.id)) return;
    setSavedIds((prev) => {
      const next = new Set(prev);
      next.add(shape.id);
      return next;
    });
    /* بطاقة الأستاذ اللاصقة يحفظها **التلميذ** بنصّها لا بصورتها:
       النصّ يُبحَث ويُراجَع ويُقرأ على أي شاشة، والصورة لا تفعل شيئاً
       من ذلك — ولا تُقرأ أصلاً على هاتف صغير.
       ووجه البطاقة = معنى لون الملاحظة، فتصل إلى التلميذ مصنّفة. */
    const noteMeaning =
      shape.kind === "note"
        ? (NOTE_COLORS.find((c) => c.bg === shape.color)?.label ?? "بطاقة")
        : null;
    void saveFlashcard({
      uid: user.uid,
      front: noteMeaning ?? describeShape(shape),
      back: plainOf(shape)?.trim() || describeShape(shape),   // النصّ نفسه
      subject: subject ?? undefined,
      source: roomName ? `غرفة ${roomName}` : undefined,
    }).catch(() => {
      // فشل الحفظ يعيد الحالة حتى يستطيع التلميذ المحاولة ثانية
      setSavedIds((prev) => {
        const next = new Set(prev);
        next.delete(shape.id);
        return next;
      });
    });
  }, [user, savedIds, subject, roomName]);

  // Escape يلغي التحديد — سلوك متوقّع في كل محرّر
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      // لا نتدخّل أثناء الكتابة في حقل
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;

      if (e.key === "Escape") {
        setSelectedId(null);
        selectedRef.current = null;
        scheduleRedraw();
        return;
      }
      if (!canDrawRef.current) return;

      // حذف العنصر المحدَّد
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteShape(selectedId);
        return;
      }

      // تكرار العنصر المحدَّد بإزاحة صغيرة
      if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        const src = shapes.current.find((x) => x.id === selectedId);
        if (!src) return;
        duplicateShape(src);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, scheduleRedraw, strokesPath]);

  /* ── إيماءات اللمس ──
     إصبعان: تكبير وتحريك. إصبع واحد: تحريك **لمن لا يرسم** (التلميذ)
     أو حين يكون اللوح مكبّراً وقلم الرسم غير نشط. نقرتان: عودة. */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    let start: { d: number; k: number; cx: number; cy: number; tx: number; ty: number } | null = null;
    let pan: { x: number; y: number; tx: number; ty: number } | null = null;
    let lastTap = 0;

    const dist = (t: TouchList) => {
      const dx = t[0].clientX - t[1].clientX;
      const dy = t[0].clientY - t[1].clientY;
      return Math.hypot(dx, dy);
    };
    const mid = (t: TouchList) => ({
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
    });

    const clamp = (v: { k: number; tx: number; ty: number }) => {
      const k = Math.min(4, Math.max(1, v.k));
      /* لا يُسمح بسحب اللوح خارج الإطار: أقصى إزاحة نصف الفائض */
      const b = boardRef.current;
      const maxX = b ? (b.clientWidth * (k - 1)) / 2 : 0;
      const maxY = b ? (b.clientHeight * (k - 1)) / 2 : 0;
      return {
        k,
        tx: Math.min(maxX, Math.max(-maxX, v.tx)),
        ty: Math.min(maxY, Math.max(-maxY, v.ty)),
      };
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const v = viewRef.current;
        const m = mid(e.touches);
        start = { d: dist(e.touches), k: v.k, cx: m.x, cy: m.y, tx: v.tx, ty: v.ty };
        pan = null;
        e.preventDefault();
        return;
      }
      if (e.touches.length === 1) {
        const now = Date.now();
        /* النقر المزدوج يُعيد الملء — لكن **فقط إن كان مكبّراً**. بلا
           هذا الشرط كان كل نقر مزدوج على لوح عادي يستهلك الحدث. */
        if (!canDrawRef.current && now - lastTap < 300 && viewRef.current.k > 1.02) {
          setView({ k: 1, tx: 0, ty: 0 });
          lastTap = 0;
          e.preventDefault();
          return;
        }
        /* التلميذ: ضغطتان تكبّران الموضع الذي ضغط عليه، وضغطتان ترجعان اللوح كاملاً */
        if (night && !canDrawRef.current && now - lastTap < 300 && boardRef.current) {
          const r = boardRef.current.getBoundingClientRect(), t = e.touches[0];
          setView(lookAt(2.3, (t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height));
          lastTap = 0;
          e.preventDefault();
          return;
        }
        lastTap = now;
        /* 🐛 إصبع واحد كان يحرّك اللوح لكل من لا يرسم — أي **لكل تلميذ
           منضمّ**. ومع `preventDefault` صار تمرير الصفحة فوق اللوح
           مستحيلاً، فتبدو الشاشة كأنّها تقفز وحدها. الآن التحريك
           بإصبع واحد لا يعمل إلّا واللوح مكبّر فعلاً؛ وما دام بحجمه
           الطبيعي يمرّر التلميذ الصفحة كأيّ صفحة أخرى. */
        /* من يرسم: إصبعه للكتابة وحدها. كان اللوح المكبّر ينزلق تحت الخطّ
           وهو يُكتب، والتنقّل عنده بإصبعين أو من الخريطة الصغيرة. */
        if (!canDrawRef.current && viewRef.current.k > 1.02) {
          const v = viewRef.current;
          pan = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: v.tx, ty: v.ty };
        }
      }
    };

    const onMove = (e: TouchEvent) => {
      if (start && e.touches.length === 2) {
        const d = dist(e.touches);
        const m = mid(e.touches);
        const k = start.k * (d / (start.d || 1));
        setView(clamp({
          k,
          tx: start.tx + (m.x - start.cx),
          ty: start.ty + (m.y - start.cy),
        }));
        e.preventDefault();
        return;
      }
      if (pan && e.touches.length === 1) {
        setView((v) => clamp({
          k: v.k,
          tx: pan!.tx + (e.touches[0].clientX - pan!.x),
          ty: pan!.ty + (e.touches[0].clientY - pan!.y),
        }));
        e.preventDefault();
      }
    };

    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) start = null;
      if (e.touches.length === 0) pan = null;
    };

    wrap.addEventListener("touchstart", onStart, { passive: false });
    wrap.addEventListener("touchmove", onMove, { passive: false });
    wrap.addEventListener("touchend", onEnd);
    wrap.addEventListener("touchcancel", onEnd);
    return () => {
      wrap.removeEventListener("touchstart", onStart);
      wrap.removeEventListener("touchmove", onMove);
      wrap.removeEventListener("touchend", onEnd);
      wrap.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  /* ══ ملء الشاشة + التدوير الأفقي ══
     اللوح ١٦:٩، وشاشة الهاتف الرأسية ٩:٢٠ — فالعرض هو القيد دائماً
     ويبقى فوقه وتحته فراغ لا حيلة فيه **ما دام الهاتف رأسياً**. الحيلة
     الوحيدة الحقيقية أن يصير الهاتف أفقياً: حينها تتقارب نسبته من
     نسبة اللوح فيكبر اللوح أضعافاً.

     🐛 **الزرّ كان ميّتاً على الـiPhone** — التفصيل الكامل في
     `src/lib/fullscreen.ts`. الخلاصة: `requestFullscreen` غير موجود
     على iPhone، فكان النداء يذهب هدراً بلا خطأ ولا أثر. الآن يمرّ كل
     شيء عبر تلك الوحدة: ملء شاشة حقيقي حيث يوجد، وبديل بالتنسيق حيث
     لا يوجد — فالزرّ يعمل على كل جهاز.

     ولا نكذب على المستخدم في ما لا نقدر عليه: تثبيت الاتجاه أفقياً
     مستحيل على iOS (لا API له). فإن كان الهاتف رأسياً ولا قفل، يقول
     الزرّ صراحةً «أدر هاتفك» بدل أن يوهم بأنّه سيُديره.

     والزرّ متاح **للأستاذ والتلميذ معاً** — التلميذ يشاهد ويحتاج الوضوح
     أكثر. */
  const [isFs, setIsFs] = useState(false);
  const [portrait, setPortrait] = useState(false);
  /** ارتفاع الهامش الرمادي فوق اللوح — يُقاس في دورة التحجيم */
  const [topGap, setTopGap] = useState(0);
  /** عرض الإطار حين يكون أطول من السبورة بوضوح (هاتف أو لوحيّ واقف)، وإلّا 0 */
  const [tallW, setTallW] = useState(0);
  /* لوح لم يصل بعدُ يشبه لوحاً مُسح: نقول إنّه يُحمَّل */
  const [arriving, setArriving] = useState(false);
  const squeezed = useRef<{ px: number; cx: number; cy: number } | null>(null);
  /* يُقرأ بعد التركيب لا في أوّل رسم: قراءته على الخادم تُنتج HTML
     مختلفاً عن العميل فيصرخ React بعدم تطابق التوليد. */
  const [canLock, setCanLock] = useState(false);
  useEffect(() => { setCanLock(orientationLockSupported()); }, []);

  useEffect(() => {
    const sync = () => setIsFs(isFullscreen());
    sync();
    return onFullscreenChange(sync);
  }, []);

  /* اتجاه الشاشة يُقاس بالقياس لا بالحدس: `orientation` مهجورة وتكذب
     في التطبيق المثبَّت. ونحتاجه لنعرف هل نقترح التدوير أم لا. */
  useEffect(() => {
    const read = () => setPortrait(window.innerHeight > window.innerWidth);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  /* ══ «هل نحن على هاتف؟» — انتقل من CSS إلى JS، ولسبب لا خيار فيه ══

     كان الحصر في الهاتف بقاعدة `.bz-wb-hint { display: none }` تُرفع
     على الهاتف وحده. وهذا كان يعمل يوم كان التنبيه عنصراً مستقلّاً.
     أمّا الآن وقد صار التنبيه **هو زرّ ملء الشاشة متوسّعاً**، فلو بقي
     الحصر بالتنسيق لأخفى القاعدةُ الزرَّ نفسه — فيختفي زرّ ملء الشاشة
     من الحاسوب كلّه. خطأ صامت يكسر ميزةً كاملة لإظهار تنبيه.

     والشرطان هما نفسهما بلا تغيير: عرض أصغر من ٦٤٠px **و**مؤشّر خشن.
     العرض وحده يُظهره لمن ضيّق نافذة حاسوبه (والنصّ يتحدّث عن تدوير
     هاتف — بلا معنى هناك)، والخشونة وحدها تُظهره على لوح رقمي كبير. */
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639.98px) and (pointer: coarse)");
    const read = () => setIsPhone(mq.matches);
    read();
    /* `addEventListener` على MediaQueryList غير مدعوم في سفاري القديم،
       فنُبقي `addListener` بديلاً — وإلّا لم يتحدّث الحصر عند التدوير. */
    if (mq.addEventListener) mq.addEventListener("change", read);
    else mq.addListener(read);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", read);
      else mq.removeListener(read);
    };
  }, []);

  /* ══ تنبيه التلميذ المنضمّ: «أدر هاتفك أفقياً لترى السبورة أكبر» ══

     التلميذ يفتح السبورة على هاتفٍ رأسيّ فيرى لوحاً بعرض الشاشة
     وارتفاعٍ يقارب نصفها، ولا شيء يخبره أنّ تدويرةً واحدة تُضاعف ما
     يراه. الأداة موجودة والمعرفة غائبة — وهذا أسوأ أنواع الغياب لأنّ
     التلميذ يظنّ أنّ هذا كل ما في الأمر.

     والتنبيه **هو زرّ ملء الشاشة نفسه متوسّعاً**، لا عنصراً ثانياً
     يطفو قربه. ولهذا الاختيار فائدة لم تكن في العنصر المستقلّ: النصّ
     يشرح الزرّ الذي يلمسه التلميذ في نفس المكان، فلا يبقى تخمينٌ عن
     أيّ زرّ يتحدّث. وبعد الإغلاق يعود أيقونةً وحدها كما كان.

     وأربعة قيود، كلّها من الطلب:

     ١) **للمنضمّين وحدهم** (`!canDraw`) — الأستاذ يعرف لوحه.
     ٢) **على الهاتف وحده** — بالعرض مع خشونة المؤشّر (انظر `isPhone`).
     ٣) **في فراغ مقيس** — لا يتوسّع إلّا إن كان الهامش الرمادي فوق
        اللوح يتّسع له (٣٤px)، فلا يغطّي اللوح.
     ٤) **لا يُلاحق** — يُغلق بضغطة ويُنسى إلى الأبد، ويختفي وحده بمجرّد
        أن يُدير التلميذ هاتفه أو يُكبّر. التنبيه الذي يبقى بعد أن أدّى
        معناه يصير ضجيجاً.

     ولا يبتلع لمسة: جسم الفقاعة **هو الزرّ** (فلمسه تُملأ الشاشة —
     وهو المقصود)، وزرّ الإغلاق يوقف الانتشار فلا يُملأ الشاشة معه. */
  const HINT_KEY = "bz-wb-rotate-hint";
  /* يبدأ مطفأً ثم يُقرأ الحفظ بعد التركيب: `localStorage` غير موجود على
     الخادم، وقراءته في أوّل رسم تُنتج HTML مختلفاً عن العميل. والبداية
     من «مطفأ» مقصودة — أن يظهر التنبيه ثمّ يقفز مختفياً أسوأ من تأخّره
     إطاراً واحداً. */
  const [hintOff, setHintOff] = useState(true);

  useEffect(() => {
    try { setHintOff(localStorage.getItem(HINT_KEY) === "1"); }
    catch { setHintOff(false); }
  }, []);

  const dismissHint = useCallback(() => {
    setHintOff(true);
    try { localStorage.setItem(HINT_KEY, "1"); } catch { /* وضع التصفّح الخاصّ */ }
  }, []);

  const showHint =
    !canDraw && !hintOff && isPhone && portrait && topGap >= 34 && view.k <= 1.02;

  const roomFull = useRef(full);
  roomFull.current = full;
  const toggleFs = useCallback(async () => {
    if (roomFull.current) { roomFull.current.toggle(); return; }
    /* الطلب يجب أن يبقى داخل نبضة النقرة — لا `await` قبله ولا مؤقّت،
       وإلّا فقد المتصفّح «تفعيل المستخدم» ورفض الطلب. */
    const on = await toggleFullscreen(rootRef.current, { landscape: true });
    setIsFs(on);
  }, []);

  /* البديل بالتنسيق لا يُشغّل `ResizeObserver` على الـwrap في كل
     المتصفّحات (الأب يتغيّر لا هو)، فنُجبر إعادة القياس عند التبديل —
     بلا هذا يبقى اللوح بمقاس ما قبل ملء الشاشة على الـiPhone. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const t1 = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    const t2 = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 320);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [isFs]);

  const remeasure = useRef<() => void>(() => {});
  useEffect(() => {
    if (!night) return;
    const css = boardRef.current?.clientWidth ?? 0;
    const base = window.devicePixelRatio || 1;
    /* سقف 2600 بكسل: فوقه تثقل اللوحة على هواتف الذاكرة الصغيرة */
    const cap = css > 0 ? Math.max(1, 2600 / (css * base)) : 1;
    const want = view.k > 1.3 ? Math.min(cap, Math.ceil(view.k)) : 1;
    if (Math.abs(want - resRef.current) < 0.05) return;
    const t = window.setTimeout(() => { resRef.current = want; remeasure.current(); }, 180);
    return () => window.clearTimeout(t);
  }, [night, view.k]);

  // ── تهيئة + تجاوب ──
  useEffect(() => {
    const wrap = wrapRef.current;
    const board = boardRef.current;
    const main = mainRef.current;
    const prev = previewRef.current;
    if (!wrap || !board || !main || !prev) return;

    /* 🐛 **اللوح كان يرتجف على الهاتف ويظهر ويختفي بسرعة.**

       السبب حلقة تغذية راجعة مُغلقة: `resize` يكتب `wrap.style.height`،
       فيتغيّر مقاس العنصر الذي يراقبه `ResizeObserver` نفسه، فيُطلق
       `resize` مرّة أخرى. وفي الجولة الثانية صار ارتفاع الحاوية = ارتفاع
       اللوح (٠٫٦٢٥ × العرض) فسقط شرط «هاتف رأسي» (`height > width×1.15`)،
       فيُحذف الارتفاع، فتتمدّد الحاوية، فيعود الشرط صحيحاً… ذهاباً
       وإياباً ستّين مرّة في الثانية. هذا هو الوميض بعينه.

       إصلاحان معاً:
       ١. قرار «رأسي» يُؤخذ من **نافذة العرض** لا من ارتفاع الحاوية —
          فما نكتبه لا يمكن أن يغيّر القرار.
       ٢. بصمة للمقاس المُطبَّق: إن لم يتغيّر شيء نخرج فوراً قبل أيّ
          كتابة، فتنقطع الحلقة عند أوّل دورة. */
    let lastKey = "";
    remeasure.current = () => { lastKey = ""; resize(); };

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;

      /* الحشوة تُخصَم أوّلاً: كانت القياسات تُحسب من `getBoundingClientRect`
         كاملاً بينما اللوح يعيش **داخل** حشوة `p-2/p-3`، فيزيد عرضه
         عن مساحته المتاحة بمقدار الحشوة ويُقصّ طرفه. */
      const cs = getComputedStyle(wrap);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const bordY = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      const bordX = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      /* 🐛 **الكونسول كان يغطّي أسفل اللوح.** هو عائم فوق المنصّة عند
         `bottom-3`، واللوح يتمدّد حتى حافّتها السفلى — فحيث الارتفاع هو
         القيد (الحاسوب، والهاتف الأفقي خصوصاً) يقع الشريط فوق آخر ٥٠
         بكسلاً من اللوح: ما يُكتب هناك لا يُرى، ولا يمكن بدء رسمة تحته.
         على هاتف أفقي ارتفاع لوحه ٢٦٠ بكسلاً كان ذلك خُمس اللوح.

         نحجز للكونسول ارتفاعه **المقيس** (لا رقماً مخمَّناً: يلتفّ ويكبر
         مع خطّ النظام) فينتهي اللوح فوقه دائماً. وحيث العرض هو القيد
         (الهاتف الرأسي) لا يصغر اللوح شيئاً — يرتفع قليلاً فقط. */
      const con = wrap.querySelector<HTMLElement>(".bz-console-wrap");
      /* على الهاتف الأفقي يقف الكونسول **عموداً بجانب اللوح** (design-v9
         §١٧): الارتفاع هناك أثمن ما في الشاشة، والعرض فائض. فنحجز له
         من العرض لا من الارتفاع — نعرف وضعه من شكله: أطول ممّا هو عريض. */
      const sideConsole = !!con && con.offsetHeight > con.offsetWidth * 1.3;
      const reserve = con && con.offsetHeight > 0 && !sideConsole
        ? Math.round(con.offsetHeight + (parseFloat(getComputedStyle(con).bottom) || 0) + 6)
        : 0;
      const reserveX = con && sideConsole ? Math.round(con.offsetWidth + 14) : 0;
      const availW = Math.max(1, r.width - padX - bordX - reserveX);
      const availH = Math.max(1, r.height - padY - bordY - reserve);

      /* احتواء: أكبر مستطيل بنسبة BOARD_AR يدخل في المساحة المتاحة —
         مقياس واحد لكل الأجهزة، فاللوح على الهاتف هو **نفسه** الذي على
         الحاسوب موسّطاً لا شكلاً آخر، والدائرة تصل التلميذ دائرةً.

         (كانت هنا محاولة سابقة تُلصق اللوح بأعلى الشاشة على الهاتف
         الرأسي وتُقلّص الحاوية إلى ارتفاعه — أُزيلت بالكامل: لا فرق في
         التخطيط بين الجهازَين بعد الآن.) */
      const bw = Math.floor(Math.max(1, Math.min(availW, availH * BOARD_AR)));
      const bh = Math.floor(Math.max(1, bw / BOARD_AR));

      /* الهامش الرمادي فوق اللوح — يُقاس ولا يُخمَّن.

         تنبيه التلميذ («أدر هاتفك، وكبّر بإصبعين») يجب أن يسكن مساحةً
         فارغة فعلاً ولا يغطّي شيئاً. والفراغ هنا ليس ثابتاً: يوجد على
         الهاتف الرأسي حيث العرض هو القيد، ويتلاشى في الوضع الأفقي حيث
         يملأ اللوح الارتفاع. فنقيسه في كل دورة، ولا نعرض التنبيه إلّا
         إن وجد فيه سعة حقيقية. القياس هو الفرق بين وعدٍ بألّا نغطّي
         شيئاً وبين رجاءٍ ألّا نغطّي. */
      setTopGap(Math.floor(Math.max(0, (availH - bh) / 2)));
      setTallW(availH / bh >= TALL ? Math.round(availW) : 0);

      /* بصمة: نفس المقاس ⇒ لا كتابة ولا إعادة رسم. هذه هي التي تقطع
         حلقة `ResizeObserver` (الكتابة تُخطر المراقب فيقيس فيكتب…)
         فيثبت اللوح بدل أن يرتجف. */
      const key = `${bw}x${bh}:${dpr()}:${reserve}:${reserveX}`;
      if (key === lastKey) return;
      lastKey = key;

      const was = { w: board.clientWidth, h: board.clientHeight, ...viewRef.current };
      board.style.width = `${bw}px`;
      board.style.height = `${bh}px`;
      /* لوح مكبّر وتغيّر مقاسه الأساسيّ (لوحة المفاتيح، لوحة جانبية): يبقى بحجمه
         المرئيّ وفي مكانه، ولا تنفصل حافّته عن حافّة الإطار */
      if (night && was.k > 1.02 && was.w > 2 && was.w !== bw) {
        /* مكان ضيّق جدّاً (شاشة ثانية فوق السبورة): التكبير يبلغ حدّه فيصغر اللوح.
           نحفظ حجمه ومكانه قبل ذلك، ويعودان حين يعود المكان */
        const p = squeezed.current && Math.abs(was.k - 4) < 0.01 ? squeezed.current
          : { px: was.k * was.w, cx: 0.5 - was.tx / (was.w * was.k), cy: 0.5 - was.ty / (was.h * was.k) };
        const k = Math.min(4, p.px / bw);
        squeezed.current = p.px / bw > 4 ? p : null;
        setView(lookAt(k, p.cx, p.cy));
        const ed = edRef.current;
        if (ed) window.setTimeout(() => { if (edRef.current) reveal(edBounds(edRef.current)); }, 60);
      }
      /* الهامش السفلي هو المساحة المحجوزة نفسها: التوسيط يحسبها مع
         اللوح، فيستقرّ اللوح فوق الكونسول لا خلفه. */
      board.style.marginBottom = `${reserve}px`;
      board.style.marginInlineEnd = `${reserveX}px`;

      for (const c of liveRef.current ? [main, prev, liveRef.current] : [main, prev]) {
        c.width = Math.max(1, Math.floor(bw * dpr()));
        c.height = Math.max(1, Math.floor(bh * dpr()));
        c.style.width = `${bw}px`;
        c.style.height = `${bh}px`;
      }
      fullRedraw();
    };
    resize();

    /* المراقب يُخطر بعد كل كتابة تخطيط. نُجمّع الإخطارات في إطار واحد
       (`requestAnimationFrame`) حتى لا نقيس ونكتب داخل دورة المراقب
       نفسها — هذا ما يُخرج تحذير «ResizeObserver loop» ويجعل الرسم
       يتقطّع على الأجهزة الضعيفة. */
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; resize(); });
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(wrap);
    /* الكونسول يتغيّر ارتفاعه (يلتفّ، أو يظهر صفّ إضافي): نعيد القياس
       معه حتى يبقى الحجز مطابقاً لما هو مرسوم. */
    const consoleEl = wrap.querySelector(".bz-console-wrap");
    if (consoleEl) ro.observe(consoleEl);

    // تغيّر اتجاه الهاتف لا يُطلق ResizeObserver دائمًا — والمقاسات
    // الجديدة لا تكون جاهزة لحظة الحدث، فنُعيد القياس بعده أيضاً.
    const onOrient = () => {
      lastKey = "";
      schedule();
      setTimeout(() => { lastKey = ""; resize(); }, 260);
    };
    window.addEventListener("orientationchange", onOrient);
    window.addEventListener("resize", schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("orientationchange", onOrient);
      window.removeEventListener("resize", schedule);
    };
  }, [fullRedraw]);

  /* ── الكتابة الحيّة ── (live-ink.ts) */
  const stage = useRef<InkStage | null>(null);
  const sender = useRef<InkSender | null>(null);
  if (!stage.current) {
    stage.current = new InkStage(
      () => liveRef.current,
      (s, ctx) => drawRef.current(s as Shape, ctx),
      (s) => {
        const list = shapes.current, i = list.findIndex((x) => x.id === s.id), ctx = mainRef.current?.getContext("2d");
        if (i < 0 || !ctx) return;
        if (i === list.length - 1 && !replay.current && s.kind === "pen") drawRef.current(s as Shape, ctx); else scheduleRedraw();
      },
    );
  }
  const drawRef = useRef(drawShape);
  drawRef.current = drawShape;
  useEffect(() => {
    const st = stage.current!;
    st.page = activePage;
    st.clear();
    if (roomId.startsWith("rec~")) return;
    const off = onLive(`roomLive/${roomId}/whiteboard/ink`, (snap) => { st.muted = !!replay.current; st.feed(snap.val() as never); });
    return () => { if (typeof off === "function") off(); };
  }, [roomId, activePage]);
  useEffect(() => () => { sender.current?.cancel(); stage.current?.stop(); }, []);
  const ink = () => (sender.current ??= new InkSender(roomId, user!.uid));

  // ── مزامنة RTDB (onValue: متين، يصل للجميع) — لكل صفحة ──
  useEffect(() => {
    // عند تبديل الصفحة، أعد ضبط الحالة المحلية وامسح اللوحة
    shapes.current = [];
    drawnIds.current = new Set();
    firstLoad.current = true;
    stopRewindRef.current();
    history.current.reset();
    dropRedo();
    setSelectedId(null);
    selectedRef.current = null;
    scheduleRedraw();

    const slow = window.setTimeout(() => setArriving(true), 500);
    const unsub = onLive(strokesPath, (snap) => {
      window.clearTimeout(slow);
      setArriving(false);
      const val = (snap.val() as Record<string, Omit<Shape, "id">>) ?? {};
      const ids = Object.keys(val);
      const present = new Set(ids);
      setCanUndo(ids.some((id) => val[id].uid === user?.uid));
      const opening = firstLoad.current;
      history.current.sync(ids.map((id) => ({ id, ...val[id] }) as Shape), opening, shapeSig);
      firstLoad.current = false;
      /* يشاهد الإعادة: ما كُتب الآن يطول به الشريط ولا يظهر فوق ما يراه */
      const rp = replay.current;
      if (rp) { history.current.build(); rp.cached = -2; rp.fresh = true; showRewindRef.current(); }
      // حذف أو **تعديل**؟ أعد البناء كاملاً
      const removed = shapes.current.some((s) => !present.has(s.id));
      const changed = !removed && ids.some((id) => {
        if (!drawnIds.current.has(id)) return false;      // جديد لا معدَّل
        const next = shapeSig({ id, ...val[id] } as Shape);
        return sigs.current.get(id) !== next;
      });
      if (removed || changed) {
        shapes.current = ids.map((id) => ({ id, ...val[id] }));
        drawnIds.current = new Set(ids);
        sigs.current = new Map(shapes.current.map((s) => [s.id, shapeSig(s)]));
        scheduleRedraw();
        return;
      }
      // إضافات: ارسمها تزايدياً (بلا وميض)
      const ctx = mainRef.current?.getContext("2d");
      for (const id of ids) {
        if (!drawnIds.current.has(id)) {
          const s = { id, ...val[id] } as Shape;
          drawnIds.current.add(id);
          sigs.current.set(id, shapeSig(s));
          shapes.current.push(s);
          if (!ctx || replay.current) continue;
          /* خطّ يكتبه غيري: يُكمل ظهوره تحت العين ثمّ ينزل إلى السبورة */
          if (!opening && s.uid !== user?.uid && stage.current!.settle(s)) continue;
          drawShape(s, ctx);
        }
      }
    });
    return () => { window.clearTimeout(slow); setArriving(false); if (typeof unsub === "function") unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, activePage]);

  // ── مزامنة الصفحة النشطة وعدد الصفحات ──
  useEffect(() => {
    const unsub = onLive(`roomLive/${roomId}/whiteboard/meta`, (snap) => {
      const m = (snap.val() as { activePage?: number; pageCount?: number }) ?? {};
      if (typeof m.pageCount === "number") setPageCount(Math.max(1, m.pageCount));
      if (typeof m.activePage === "number") {
        setTeacherPage(m.activePage);
        // الأستاذ يتبع صفحته دائماً، والتلميذ فقط إن لم يوقف المتابعة
        if (canDraw || followingRef.current) setActivePage(m.activePage);
      }
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId]);

  function getPoint(e: React.PointerEvent): Point {
    const r = previewRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  function commit(s: Shape, live: Record<string, null> = {}) {
    setCanUndo(true);
    drawnIds.current.add(s.id);
    sigs.current.set(s.id, shapeSig(s));
    shapes.current.push(s);
    dropRedo();
    const ctx = mainRef.current?.getContext("2d");
    if (ctx) drawShape(s, ctx);
    const { id, ...data } = s;
    /* مع ما بُثّ منها أثناء الكتابة في خطوة واحدة: لا وميض عند من يشاهد */
    if (Object.keys(live).length) void update(ref(rtdb, `roomLive/${roomId}/whiteboard`), { ...live, [`pages/${activePage}/strokes/${id}`]: clean(data) });
    else set(ref(rtdb, `${strokesPath}/${id}`), clean(data));
  }

  function newShape(kind: Kind, p: Point, text?: string): Shape {
    const s: Shape = {
      id: `${user!.uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uid: user!.uid,
      kind,
      color: colorRef.current,
      size: sizeRef.current,
      points: [p],
    };
    if (text !== undefined) s.text = text; // لا نُدرج text إن لم يوجد (Firebase يرفض undefined)
    return s;
  }

  /* ── أصابع اللمس ──
     إصبع ثانٍ يعني تحريكاً أو تكبيراً: تُلغى الضربة التي بدأها الأوّل، ولا
     يُكتب شيء حتى تُرفع الأصابع كلّها. ومع القلم الضوئي تُهمل راحة اليد. */
  const touches = useRef(new Set<number>());
  const gesture = useRef(false);
  const penAt = useRef(0);
  function abortStroke() {
    cancelLongPress();
    if (drawing.current && currentShape.current?.f) sender.current?.cancel();
    drawing.current = false;
    currentShape.current = null;
    arcStart.current = null;
    arcPrev.current = null;
    arcSweep.current = 0;
    setArcHint(null);
    marquee.current = null;
    if (groupDrag.current) {
      const { orig } = groupDrag.current;
      for (const [id, pts] of orig) {
        const sh = shapes.current.find((x) => x.id === id);
        if (sh) sh.points = pts;
      }
      streamGroup(orig.keys(), true);
      groupDrag.current = null;
    }
    if (dragRef.current) {
      const d = dragRef.current, sh = shapes.current.find((x) => x.id === selectedRef.current);
      dragRef.current = null;
      if (sh) {
        sh.points = d.orig;
        if (d.origSize) sh.size = d.origSize;
        if (d.origText !== undefined) sh.text = d.origText;
        void update(ref(rtdb, `${strokesPath}/${sh.id}`), clean({ points: sh.points, size: sh.size, text: sh.text }));
      }
    }
    clearPreview();
    fullRedraw();
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!user) return;
    /* من يكتب يكتب على السبورة الحاليّة، لا على صورة من الماضي */
    if (replay.current) { stopRewind(); return; }
    e.preventDefault();
    if (e.pointerType === "pen") penAt.current = Date.now();
    if (e.pointerType === "touch") {
      if (Date.now() - penAt.current < 1200) return;
      touches.current.add(e.pointerId);
      if (touches.current.size > 1) { gesture.current = true; tapRef.current = null; abortStroke(); return; }
    }
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = getPoint(e);
    if (night && canDraw) {
      const had = !!edRef.current;
      tapRef.current = { p, x: e.clientX, y: e.clientY, at: Date.now(), sel: selectedRef.current, kit: isKitGroup() ? new Set(multiRef.current) : null, had, far: false };
      /* ضغطة خارج الكتابة تعني «تمّ» */
      if (had) { const cell = !!edRef.current?.cell; finish(); if (!cell) { tapRef.current = null; clearMulti(); setSelectedId(null); selectedRef.current = null; scheduleRedraw(); return; } }
    }
    const t = toolRef.current;

    // وضع الاختيار: نلتقط الشكل ولا نرسم شيئاً
    if (selectingRef.current) {
      const c = mainRef.current;
      const v = { w: c?.clientWidth ?? 1, h: c?.clientHeight ?? 1 };
      // هامش أوسع للمس من هامش الفأرة
      const tol = e.pointerType === "mouse" ? 10 : 18;

      // ٠) الضغط داخل إطار المجموعة → سحب الجميع معاً
      if (multiRef.current.size > 0 && canDraw) {
        const gb = multiBounds();
        if (gb) {
          const snap = () => {
            const m = new Map<string, Point[]>();
            for (const id of multiRef.current) {
              const sh = shapes.current.find((x) => x.id === id);
              if (sh) m.set(id, sh.points.map((q) => ({ ...q })));
            }
            return m;
          };
          // مقبض زاوية على إطار المجموعة → تحجيم (له الأولوية على التحريك)
          const gc = hitCorner(p, gb, e.pointerType === "mouse" ? 12 : 22);
          if (gc) {
            groupDrag.current = { mode: "resize", corner: gc, start: p, b: gb, orig: snap(), sizes: new Map([...multiRef.current].map((id) => [id, shapes.current.find((x) => x.id === id)?.size ?? 3])) };
            cancelLongPress();
            return;
          }
          if (p.x >= gb.x0 && p.x <= gb.x1 && p.y >= gb.y0 && p.y <= gb.y1) {
            groupDrag.current = { mode: "move", start: p, b: gb, orig: snap() };
            cancelLongPress();
            return;
          }
        }
      }

      // ١) هل الضغطة على مقبض تحجيم للعنصر المحدَّد حاليًّا؟ (له الأولوية)
      const curSel = selectedRef.current;
      if (curSel && canDraw) {
        const cur = shapes.current.find((x) => x.id === curSel);
        const cb = cur ? boundsOf(cur) : null;
        if (cur && cb) {
          const corner = hitCorner(p, cb, e.pointerType === "mouse" ? 12 : 22);
          if (corner) {
            dragRef.current = { mode: "resize", corner, start: p, orig: cur.points.map((q) => ({ ...q })), b: cb, origSize: cur.size };
            cancelLongPress();
            return;
          }
          const grip = cur.kind === "table" ? gripAt(cur, p, gripTol(e.pointerType)) : null;
          if (grip) {
            dragRef.current = { mode: "table", grip, start: p, orig: cur.points.map((q) => ({ ...q })), b: cb, origSize: cur.size, origText: cur.text ?? "" };
            cancelLongPress();
            return;
          }
          // ٢) داخل الإطار → تحريك
          if (p.x >= cb.x0 && p.x <= cb.x1 && p.y >= cb.y0 && p.y <= cb.y1) {
            dragRef.current = { mode: "move", start: p, orig: cur.points.map((q) => ({ ...q })), b: cb, origSize: cur.size };
            cancelLongPress();
            return;
          }
        }
      }

      const hit = pickShape(shapes.current, p, v, tol);

      // فراغ → نبدأ إطار تحديد بدل أن نكتفي بإلغاء التحديد
      if (!hit) {
        clearMulti();
        marquee.current = { a: p, b: p };
      }

      setSelectedId(hit ? hit.id : null);
      selectedRef.current = hit ? hit.id : null;
      if (hit) clearMulti();
      /* يُسحب من أوّل ضغطة: لا حاجة لتحديده ثمّ سحبه */
      const hb = night && canDraw && hit ? boundsOf(hit) : null;
      if (hit && hb) dragRef.current = { mode: "move", start: p, orig: hit.points.map((q) => ({ ...q })), b: hb, origSize: hit.size };
      scheduleRedraw();

      // ضغط مطوّل على عنصر → درج الإجراءات (بديل النقر الأيمن على الهاتف)
      if (hit) {
        pressStart.current = { x: e.clientX, y: e.clientY };
        if (longPress.current) clearTimeout(longPress.current);
        longPress.current = setTimeout(() => setActionsOpen(true), 550);
      }
      return;
    }

    // ختم رمز رياضي — يُوضع مرّة واحدة ثم يعود المستخدم لأداته
    // (كان يبقى مفعّلاً فيُبطل الرسم بالقلم حتى يُلغيه المستخدم يدويّاً)
    if (stampRef.current) {
      commit(newShape("text", p, stampRef.current));
      stampRef.current = null;
      setStamp(null);
      return;
    }
    // نص حرّ
    if (t === "text" || t === "note") {
      if (night) return; // تُفتح الكتابة عند رفع الإصبع، فتظهر لوحة المفاتيح في كلّ هاتف
      setEditor({ x: p.x, y: p.y, value: "", note: t === "note" });
      // نؤجّل التركيز دورة: الحقل لم يُصيَّر بعد
      setTimeout(() => (t === "note" ? editorArea.current : editorInput.current)?.focus(), 0);
      return;
    }
    /* ── المدوّر ──
       كالمدوّر الحقيقي: الضغطة تغرز الإبرة، والسحب يضبط **نصف القطر
       وزاوية القوس معاً** — لا قطراً واحداً ولا زاوية ثابتة.
       نخزّن ثلاث نقاط: المركز · بداية القوس · نهايته. */
    if (t === "angle") {
      /* المنقلة بنفس إيماءة المدوّر المُختبَرة: الضغطة تضع الرأس،
         واتجاه أوّل حركة هو الشعاع الأوّل، والدوران يفتح الزاوية. */
      drawing.current = true;
      const sh = newShape("angle", p);
      sh.points = [p, p, p];
      currentShape.current = sh;
      arcStart.current = null;
      return;
    }

    if (t === "arc") {
      drawing.current = true;
      const sh = newShape("arc", p);
      sh.points = [p, p, p];
      currentShape.current = sh;
      arcStart.current = null;
      return;
    }

    // أدوات الرسم — "select" استُبعد أعلاه، والحارس يوثّق ذلك للمترجم
    if (t === "select") return;
    if (t === "laser") {
      drawing.current = true;
      stage.current!.myRay(p);
      ink().laser(activePage, p);
      return;
    }
    drawing.current = true;
    currentShape.current = newShape(t, p);
    if (t === "eraser") { currentShape.current.size = RUB(sizeRef.current); ring(p); }
    if (t === "pen" || t === "highlighter") {
      currentShape.current.f = 1;
      paintInk();
      ink().begin(currentShape.current, activePage);
    }
    if (t === "line" || t === "arrow" || t === "rect" || t === "ellipse") {
      currentShape.current.points.push(p); // نقطة نهاية مبدئية
    }
  }

  /* الخطّ كلّه يُعاد رسمه أملس في كلّ إطار على طبقة المعاينة، ولا يُلمس ما تحته */
  const inkFrame = useRef(0);
  function paintInk() {
    if (inkFrame.current) return;
    inkFrame.current = requestAnimationFrame(() => {
      inkFrame.current = 0;
      const s = currentShape.current, ctx = previewRef.current?.getContext("2d");
      if (!s || !ctx || (s.kind !== "pen" && s.kind !== "highlighter")) return;
      clearPreview();
      drawShape({ ...s, points: tidy(s.points) }, ctx);
    });
  }
  /** إطار الممحاة: يرى الأستاذ ما سيُمحى قبل أن يمحوه */
  function ring(p: Point | null) {
    const c = previewRef.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!p) return;
    const U = nightRef.current ? c.width / BOARD_REF_W : dpr();
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x * c.width, p.y * c.height, (RUB(sizeRef.current) * U) / 2, 0, Math.PI * 2);
    ctx.fillStyle = nightRef.current ? "rgba(255,255,255,.12)" : "rgba(19,23,34,.06)";
    ctx.strokeStyle = nightRef.current ? "rgba(255,255,255,.85)" : "rgba(19,23,34,.55)";
    ctx.lineWidth = 1.5 * dpr();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function cancelLongPress() {
    if (longPress.current) { clearTimeout(longPress.current); longPress.current = null; }
    pressStart.current = null;
  }

  /* النقر الأيمن على الحاسوب — يفتح إجراءات العنصر مباشرة.
     كان الوصول الوحيد هو ضغط مطوّل ٥٥٠ms في وضع الاختيار، وهو غير مكتشَف
     على الحاسوب إطلاقاً، فبدت ميزتا العلامات الذكية وإجراءات العناصر معطّلتين. */
  function onContextMenu(e: React.MouseEvent) {
    if (!user) return;
    const c = mainRef.current;
    const r = previewRef.current?.getBoundingClientRect();
    if (!r) return;
    e.preventDefault();
    const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    const v = { w: c?.clientWidth ?? 1, h: c?.clientHeight ?? 1 };
    const hit = pickShape(shapes.current, p, v, 12);
    if (!hit) return;
    setSelectedId(hit.id);
    selectedRef.current = hit.id;
    scheduleRedraw();
    setActionsOpen(true);
  }

  /** هامش الإمساك بخطّ الجدول، بوحدات اللوح: الإصبع أعرض من المؤشّر */
  function gripTol(type: string) {
    return ((type === "mouse" ? 7 : 16) * REF_W) / ((mainRef.current?.clientWidth || REF_W) * viewRef.current.k);
  }
  /** شكل المؤشّر يقول ما سيفعله السحب هنا */
  function hover(e: React.PointerEvent) {
    const el = previewRef.current;
    if (!el || e.pointerType !== "mouse" || e.buttons) return;
    if (canDraw && toolRef.current === "eraser" && !stampRef.current) { ring(getPoint(e)); el.style.cursor = "none"; return; }
    let to = canDraw && toolRef.current === "laser" ? "crosshair" : "";
    const cur = selectingRef.current && canDraw && selectedRef.current ? shapes.current.find((x) => x.id === selectedRef.current) : null, b = cur ? boundsOf(cur) : null;
    if (cur && b) {
      const p = getPoint(e), c = hitCorner(p, b, 12), g = !c && cur.kind === "table" ? gripAt(cur, p, gripTol("mouse")) : null;
      if (c) to = c === "nw" || c === "se" ? "nwse-resize" : "nesw-resize";
      else if (g) to = g.k === "col" || g.k === "e" || g.k === "w" ? "col-resize" : "row-resize";
      else if (p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) to = "move";
    }
    if (el.style.cursor !== to) el.style.cursor = to;
  }

  function onPointerMove(e: React.PointerEvent) {
    hover(e);
    if (e.pointerType === "pen" && e.buttons) penAt.current = Date.now();
    if (e.pointerType === "touch" && (gesture.current || !touches.current.has(e.pointerId))) return;
    // تحريك الإصبع يعني تمريراً لا ضغطاً مطوّلاً
    if (longPress.current && pressStart.current) {
      const d = Math.hypot(e.clientX - pressStart.current.x, e.clientY - pressStart.current.y);
      if (d > 10) cancelLongPress();
    }

    /* رجفة الإصبع ليست سحباً */
    const tp = tapRef.current;
    if (tp && !tp.far) {
      if (Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 7) { if (dragRef.current || groupDrag.current) return; }
      else tp.far = true;
    }

    // سحب عنصر محدَّد (تحريك/تحجيم) — يسبق منطق الرسم
    if (groupDrag.current) {
      e.preventDefault();
      const p = getPoint(e);
      const g = groupDrag.current;

      if (g.mode === "resize" && g.corner) {
        /* التحجيم يثبّت الزاوية المقابلة ويقيس النسبة من الإطار الأصلي.
           MIN يمنع الانهيار إلى نقطة — ولولاه لصار عكس الاتجاه مسحاً
           فعلياً للمجموعة، ولا سبيل للرجوع. */
        const MIN = 0.02;
        const { x0, y0, x1, y1 } = g.b;
        // نقطة الارتكاز = الزاوية المقابلة للمقبض المسحوب
        const ax = g.corner === "nw" || g.corner === "sw" ? x1 : x0;
        const ay = g.corner === "nw" || g.corner === "ne" ? y1 : y0;
        // الزاوية المتحرّكة نفسها
        const mx = g.corner.includes("w") ? x0 : x1;
        const my = g.corner.startsWith("n") ? y0 : y1;
        /* النسبة **مُوقَّعة** لا مطلقة: القيمة المطلقة تُفقد الاتجاه،
           فتعمل زاوية se وحدها وتنكسر الثلاث الأخرى — وهو ما كشفه
           الاختبار قبل الشحن. الإشارة السالبة تعني قلباً حول المحور،
           وهو سلوك صحيح ومتوقّع في كل محرّر. */
        const ow = mx - ax;
        const oh = my - ay;
        let sx = Math.abs(ow) < 1e-6 ? 1 : (p.x - ax) / ow;
        let sy = Math.abs(oh) < 1e-6 ? 1 : (p.y - ay) / oh;
        // حارس الانهيار: يمنع السحق إلى نقطة بلا رجعة، ويحفظ الإشارة
        if (Math.abs(sx) < MIN) sx = (sx < 0 ? -1 : 1) * MIN;
        if (Math.abs(sy) < MIN) sy = (sy < 0 ? -1 : 1) * MIN;
        /* رسم فيه كتابة: يكبر بنسبة واحدة، وكتابته معه */
        const worded = night && [...g.orig.keys()].some((id) => ["text", "table", "note"].includes(shapes.current.find((x) => x.id === id)?.kind ?? ""));
        if (worded) sx = sy = Math.max(0.2, Math.min(5, (Math.abs(sx) + Math.abs(sy)) / 2));
        for (const [id, orig] of g.orig) {
          const sh = shapes.current.find((x) => x.id === id);
          if (sh && worded && ["text", "table", "note"].includes(sh.kind)) sh.size = Math.max(0.8, Math.min(14, (g.sizes?.get(id) ?? sh.size) * sx));
          if (sh) sh.points = orig.map((q) => ({
            x: ax + (q.x - ax) * sx,
            y: ay + (q.y - ay) * sy,
          }));
        }
        fullRedraw();
        streamGroup(g.orig.keys());
        return;
      }

      const dx = p.x - g.start.x;
      const dy = p.y - g.start.y;
      for (const [id, orig] of g.orig) {
        const sh = shapes.current.find((x) => x.id === id);
        if (sh) sh.points = orig.map((q) => ({ x: q.x + dx, y: q.y + dy }));
      }
      fullRedraw();
      streamGroup(g.orig.keys());
      return;
    }

    if (marquee.current) {
      e.preventDefault();
      marquee.current.b = getPoint(e);
      fullRedraw();
      return;
    }

    if (dragRef.current) {
      e.preventDefault();
      const sel = selectedRef.current;
      const shape = sel ? shapes.current.find((x) => x.id === sel) : null;
      const dp = getPoint(e);
      if (dragRef.current.mode === "table") {
        const d = dragRef.current;
        if (!shape || !d.grip) return;
        const next = pullTable({ text: d.origText ?? "", points: d.orig, size: d.origSize ?? shape.size }, d.grip, (dp.x - d.start.x) * REF_W, (dp.y - d.start.y) * REF_H);
        shape.text = next.text; shape.points = next.points;
        fullRedraw();
        streamDrag(shape);
        return;
      }
      const pts = applyDrag(dp);
      if (shape && pts) {
        shape.points = pts;
        /* البطاقة والنصّ لهما **نقطة واحدة**، فتحجيم النقاط لا يغيّر
           شيئاً مرئياً — لهذا لم تكن البطاقة تكبر ولا تصغر. حجمهما
           يعيش في `size`، فنُحجّمه هو. */
        /* البطاقة صندوق بنقطتين، فتحجيمها يمرّ بمسار تحجيم النقاط
           العادي — لا حاجة لتكبير الخطّ يدوياً كما كنت أفعل، وهو ما كان
           يُفيض النصّ خارج الصندوق. النصّ يتبع الصندوق عند الرسم.
           أمّا النصّ الحرّ فله نقطة واحدة، فيُحجَّم بمقاسه. */
        if (shape.kind === "table" && dragRef.current?.mode === "resize") {
          /* الجدول يكبر بنسبة واحدة، وكتابته معه */
          const d = dragRef.current, c = d.corner ?? "se";
          const ax = c.includes("w") ? d.b.x1 : d.b.x0, ay = c.startsWith("n") ? d.b.y1 : d.b.y0;
          const ow = (c.includes("w") ? d.b.x0 : d.b.x1) - ax;
          const f = Math.max(0.3, Math.min(4, Math.abs((dp.x - ax) / (ow || 1))));
          shape.size = Math.max(0.9, Math.min(12, (d.origSize ?? shape.size) * f));
          shape.points = d.orig.map((q) => ({ x: ax + (q.x - ax) * f, y: ay + (q.y - ay) * f }));
        }
        if (shape.kind === "text" && dragRef.current?.mode === "resize") {
          const d = dragRef.current;
          const b0 = d.b;
          const corner = d.corner ?? "se";
          const ax = corner.includes("w") ? b0.x1 : b0.x0;
          const mx = corner.includes("w") ? b0.x0 : b0.x1;
          const ow = mx - ax;
          if (Math.abs(ow) > 1e-6) {
            const f = Math.max(0.35, Math.min(4, Math.abs((dp.x - ax) / ow)));
            shape.size = Math.max(0.8, Math.min(12, (d.origSize ?? shape.size) * f));
          }
          shape.points = d.orig.map((q) => ({ ...q }));
        }
        fullRedraw();
        streamDrag(shape);
      }
      return;
    }

    if (drawing.current && !currentShape.current && toolRef.current === "laser") {
      e.preventDefault();
      const p = getPoint(e);
      stage.current!.myRay(p);
      ink().laser(activePage, p);
      return;
    }
    if (!drawing.current || !currentShape.current) return;
    e.preventDefault();
    const p = getPoint(e);
    const s = currentShape.current;

    if (s.kind === "arc" || s.kind === "angle") {
      /* المسافة = نصف القطر · الزاوية = مدى القوس.
         نتراكم على المدى بدل أن نأخذ الفرق الخام، وإلّا انقلب القوس
         فجأة عند عبور ±π (حدّ atan2) فقفز من 359° إلى 1°. */
      const c = s.points[0];
      const r = Math.hypot(p.x - c.x, p.y - c.y);
      const ang = Math.atan2(p.y - c.y, p.x - c.x);
      if (arcStart.current === null) {
        if (r < 0.004) return;            // اهتزاز اليد لا نيّة رسم
        arcStart.current = ang;
        arcSweep.current = 0;
        arcPrev.current = ang;
      } else {
        let d = ang - (arcPrev.current ?? ang);
        if (d > Math.PI) d -= 2 * Math.PI;      // عبور الحدّ
        if (d < -Math.PI) d += 2 * Math.PI;
        arcSweep.current = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, (arcSweep.current ?? 0) + d));
        arcPrev.current = ang;
      }
      const a0 = arcStart.current;
      const a1 = a0 + (arcSweep.current ?? 0);
      s.points = [
        c,
        { x: c.x + r * Math.cos(a0), y: c.y + r * Math.sin(a0) },
        { x: c.x + r * Math.cos(a1), y: c.y + r * Math.sin(a1) },
      ];
      setArcHint({
        r,
        deg: Math.round(Math.abs((arcSweep.current ?? 0) * 180) / Math.PI),
      });
      const pc = previewRef.current?.getContext("2d");
      if (pc) {
        pc.clearRect(0, 0, previewRef.current!.width, previewRef.current!.height);
        drawShape(s, pc);
      }
      return;
    }

    if (s.kind === "pen" || s.kind === "highlighter" || s.kind === "eraser") {
      /* المتصفّح يجمع حركات اليد السريعة في حدث واحد: نأخذها كلّها */
      const native = e.nativeEvent as PointerEvent;
      const moves = native.getCoalescedEvents?.() ?? [];
      const r = previewRef.current!.getBoundingClientRect();
      const ctx = s.kind === "eraser" ? mainRef.current?.getContext("2d") : null;
      for (const m of moves.length ? moves : [native]) {
        const q = { x: (m.clientX - r.left) / r.width, y: (m.clientY - r.top) / r.height };
        const last = s.points[s.points.length - 1];
        if (inkDist(last, q) < (s.kind === "eraser" ? 4 : INK_STEP)) continue;
        s.points.push(q);
        if (ctx) drawShape({ ...s, points: [last, q] }, ctx);
        else ink().add(q);
      }
      if (ctx) ring(p); else paintInk();
    } else {
      /* الكوس يقيّد الخطّ والسهم وحدهما — المستطيل والدائرة يُرسمان
         بزاويتين متقابلتين فلا معنى لتقييد اتجاههما. */
      s.points[1] = p;
      clearPreview();
      const ctx = previewRef.current?.getContext("2d");
      if (ctx) drawShape(s, ctx);
    }
  }

  /* تحويل رسمة حرّة إلى شكل مثالي.
     الإحداثيات مخزّنة نسبيّة (0..1)، لكن خوارزمية التعرّف تعمل بالبكسل
     (عتبتها الدنيا 8px)، فنحوّل ذهابًا وإيابًا. */
  /* مقابض التحجيم عند زوايا الإطار */
  function cornersOf(b: { x0: number; y0: number; x1: number; y1: number }) {
    return {
      nw: { x: b.x0, y: b.y0 }, ne: { x: b.x1, y: b.y0 },
      sw: { x: b.x0, y: b.y1 }, se: { x: b.x1, y: b.y1 },
    } as const;
  }

  /** أي مقبض تحت النقطة؟ tol بالبكسل يُحوّل إلى نسبي */
  function hitCorner(
    p: Point,
    b: { x0: number; y0: number; x1: number; y1: number },
    tolPx: number
  ): "nw" | "ne" | "sw" | "se" | null {
    const c = mainRef.current;
    const tx = tolPx / (c?.clientWidth || 1);
    const ty = tolPx / (c?.clientHeight || 1);
    for (const [k, pt] of Object.entries(cornersOf(b))) {
      if (Math.abs(p.x - pt.x) <= tx && Math.abs(p.y - pt.y) <= ty) {
        return k as "nw" | "ne" | "sw" | "se";
      }
    }
    return null;
  }

  /** يطبّق التحريك/التحجيم على نقاط الشكل انطلاقًا من الأصل */
  /* ── بثّ التحريك أثناء السحب ──
     كان الموضع يُكتب **عند الإفلات فقط**، فيرى التلاميذ العنصر يقفز إلى
     مكانه الجديد بدل أن يتحرّك. الآن نبثّ أثناء السحب.

     لماذا خنق 80ms وليس كل حركة: مؤشّر الفأرة يُطلق ~120 حدثاً في
     الثانية، وكل واحد كتابة في قاعدة البيانات — ذلك يستهلك حصّة Spark
     المجانية في دقائق. 80ms = ~12 كتابة/ثانية، وهي أنعم من معدّل
     تحديث العين ولا تُرهق الحصّة.

     نكتب `points` وحدها (كتابة على مستوى الحقل) فلا نمسّ بقيّة العنصر. */
  const dragBeat = useRef(0);
  /* أوّل زاوية بعد غرز الإبرة = بداية القوس. نلتقطها مرّة واحدة فلا
     تتغيّر بينما يدور المستخدم، وإلّا لدار القوس معه ولم ينمُ أبداً. */
  const arcStart = useRef<number | null>(null);
  const arcPrev = useRef<number | null>(null);
  const arcSweep = useRef<number>(0);
  /** قراءة حيّة لنصف القطر والزاوية — كالمدوّر الحقيقي الذي تقرأ عليه */
  const [arcHint, setArcHint] = useState<{ r: number; deg: number } | null>(null);

  /* ── محرّر النصّ على اللوح ──
     كان النصّ يُكتب في `window.prompt` — نافذة نظام تقطع الشرح، ولا
     ترى فيها أين سيقع النصّ ولا بأيّ مقاس. الآن حقل يظهر **في مكانه
     على اللوح** بنفس الخطّ والمقاس واللون، فما تكتبه هو ما تراه. */
  const [editor, setEditor] = useState<Editing | null>(null);
  const edRef = useRef<Editing | null>(null);
  const tapRef = useRef<{ p: Point; x: number; y: number; at: number; sel: string | null; kit: Set<string> | null; had: boolean; far: boolean } | null>(null);
  const [textSize, setTextSize] = useState(night ? NIGHT_TEXT[1] : TEXT_SIZES[1]);
  const [noteColor, setNoteColor] = useState(0);
  const noteColorRef = useRef(noteColor);
  noteColorRef.current = noteColor;
  const textSizeRef = useRef(textSize);
  textSizeRef.current = textSize;
  const editorInput = useRef<HTMLInputElement>(null);
  const editorArea = useRef<HTMLTextAreaElement>(null);

  /* ── التحديد بإطار (marquee) ──
     «أرسم معادلة فأحدّدها كاملة عبر إطار يغطّيها».
     المعادلة المكتوبة بخطّ اليد ليست عنصراً واحداً بل عشرات الضربات؛
     النقر يلتقط ضربة واحدة فقط. الإطار يلتقطها كلّها.

     نختار كل عنصر **يتقاطع** مع الإطار لا الذي يقع داخله بالكامل:
     ذيل الحرف أو امتداد الأس كثيراً ما يخرج قليلاً عن الإطار الذي
     يرسمه المستخدم بسرعة، والاشتراط الصارم كان سيُسقطه. */
  const marquee = useRef<{ a: Point; b: Point } | null>(null);
  const multiRef = useRef<Set<string>>(new Set());
  const [multiCount, setMultiCount] = useState(0);

  /* سحب المجموعة: نلتقط لقطة من نقاط **كل** عنصر محدَّد عند بدء السحب،
     ثم نزيح الجميع بالفرق نفسه. نبني من اللقطة الأصلية في كل حركة لا
     من الموضع السابق — وإلّا تراكمت أخطاء الفاصلة العائمة وانحرفت
     العناصر عن بعضها تدريجياً. */
  const groupDrag = useRef<{
    mode: "move" | "resize";
    corner?: "nw" | "ne" | "sw" | "se";
    start: Point;
    b: Bounds;
    orig: Map<string, Point[]>;
    sizes?: Map<string, number>;
  } | null>(null);

  function clearMulti() {
    if (multiRef.current.size === 0) return;
    multiRef.current = new Set();
    setMultiCount(0);
  }

  /** الإطار الجامع لكل العناصر المحدَّدة — يُستعمل للرسم وللإجراءات */
  function multiBounds(): Bounds | null {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0, found = false;
    for (const id of multiRef.current) {
      const sh = shapes.current.find((x) => x.id === id);
      const b = sh ? boundsOf(sh) : null;
      if (!b) continue;
      found = true;
      x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1);
    }
    return found ? { x0, y0, x1, y1 } : null;
  }

  function streamDrag(shape: Shape) {
    const now = Date.now();
    if (now - dragBeat.current < 80) return;
    dragBeat.current = now;
    // نبثّ `size` أيضاً: تحجيم البطاقة والنصّ يعيش فيه لا في النقاط
    update(ref(rtdb, `${strokesPath}/${shape.id}`), clean({ points: shape.points, size: shape.size, text: shape.kind === "table" ? shape.text : undefined }));
  }

  /* بثّ المجموعة أثناء السحب/التحجيم.
     كنت أكتب عند الإفلات فقط خوفاً على الحصّة، فكانت المجموعة تقفز عند
     التلاميذ بدل أن تتحرّك. الحلّ ليس المنع بل **الخنق الأبطأ**: 140ms
     للمجموعة بدل 80 للعنصر المفرد، وكتابة واحدة مجمّعة (`update` على
     المسار الأب) بدل كتابة لكل عنصر — فعشرون عنصراً تكلّف طلباً واحداً. */
  const groupBeat = useRef(0);

  function streamGroup(ids: Iterable<string>, force = false) {
    const now = Date.now();
    if (!force && now - groupBeat.current < 140) return;
    groupBeat.current = now;
    const patch: Record<string, Point[] | number> = {};
    for (const id of ids) {
      const sh = shapes.current.find((x) => x.id === id);
      if (sh && groupDrag.current?.mode === "resize") patch[`${id}/size`] = sh.size;
      if (sh) patch[`${id}/points`] = sh.points;
    }
    if (Object.keys(patch).length) update(ref(rtdb, strokesPath), patch);
  }

  /* تثبيت ما كُتب في الحقل — نصّاً عادياً أو بطاقة لاصقة.
     البطاقة تُحفظ فوراً في بطاقات المراجعة، وهذا نصّ طلبه:
     «هاته البطاقات هي من تضاف كبطاقات مراجعة». */
  /** العربية تبدأ من مكان الضغط وتمتدّ يساراً. تُخزَّن بزاويتها اليسرى كغيرها، فتُقرأ
      صحيحة في كلّ نسخة من الغرفة. */
  function startOf(sh: Shape, ed: { x: number; y: number; right?: number }): Point {
    const b = ARABIC_START.test(sh.text ?? "") ? boundsOf(sh) : null;
    if (!b) return { x: ed.x, y: ed.y };
    return { x: Math.max(0.005, (ed.right ?? ed.x) - (b.x1 - b.x0 - 2 * TEXT_PAD)), y: ed.y };
  }
  /** خانة الكتابة داخل الجزء الظاهر من اللوح دائماً: على الهاتف يظهر ثلثه فقط */
  function editorPlace(ed: { x: number; right?: number; value: string }): React.CSSProperties {
    const s = seen(), least = Math.min(0.9, 130 / ((boardRef.current?.clientWidth ?? BOARD_REF_W) * viewRef.current.k));
    if (ed.value && !ARABIC_START.test(ed.value)) {
      const l = Math.max(s.x0, Math.min(ed.x, s.x1 - least));
      return { left: `${l * 100}%`, maxWidth: `${(s.x1 - l) * 100}%` };
    }
    const r = Math.min(s.x1, Math.max(ed.right ?? ed.x, s.x0 + least));
    return { right: `${(1 - r) * 100}%`, maxWidth: `${(r - s.x0) * 100}%` };
  }
  function commitTyped(v: string, ed: { x: number; y: number; right?: number; note?: boolean; editId?: string }) {
    /* تعديل عنصر قائم: نُحدّث نصّه ولا نُنشئ عنصراً ثانياً — وإلّا
       تكرّرت البطاقة وبقيت القديمة تحتها. */
    if (ed.editId) {
      const sh = shapes.current.find((x) => x.id === ed.editId);
      if (sh) {
        sh.text = ed.note || !night ? v : typedToTex(v);
        const at = ed.note || !night ? sh.points[0] : startOf(sh, ed);
        sh.points = [at, ...sh.points.slice(1)];
        update(ref(rtdb, `${strokesPath}/${sh.id}`), { text: sh.text, points: sh.points });
        fullRedraw();
        return;
      }
    }
    if (ed.note) {
      const c = NOTE_COLORS[noteColorRef.current] ?? NOTE_COLORS[0];
      const sh = newShape("note", { x: ed.x, y: ed.y }, v);
      /* البطاقة **صندوق** لا نقطة: نخزّن زاويتين.
         كان لها نقطة واحدة وعرض ثابت 190px، والتحجيم يُكبّر **الخطّ** —
         فيفيض النصّ خارج الصندوق ويختلف موضع الثلاثة (الصندوق والنصّ
         والإطار) كما في لقطتك.
         بنقطتين: التحجيم يُكبّر الصندوق والنصّ يلتفّ داخله، وحدود
         التحديد تطابقه بالضبط لأنّها هي نفسها. */
      const W = 190 / 1600, H = 84 / 1000;
      sh.points = [{ x: ed.x, y: ed.y }, { x: ed.x - W, y: ed.y + H }];
      sh.color = c.bg;
      sh.size = textSizeRef.current;
      commit(sh);
      if (user) {
        void saveFlashcard({
          uid: user.uid,
          front: c.label,
          back: v,
          subject: subject ?? undefined,
          source: roomName ? `غرفة ${roomName}` : undefined,
        }).catch(() => {});
      }
      return;
    }
    /* ‎x^2+1‎ أو ‎(2x+1)/(x-1)‎ بأداة الكتابة: تُرسم معادلة لا حروفاً متتالية */
    const sh = newShape("text", { x: ed.x, y: ed.y }, night ? typedToTex(v) : v);
    sh.size = textSizeRef.current;
    if (night) sh.points = [startOf(sh, ed)];
    commit(sh);
  }

  /* ══ الكتابة في «القسم»: نصّ وبطاقة وجدول بطريقة واحدة ══ */
  const [docked, setDocked] = useState(false);
  function edit(ed: Editing | null) { edRef.current = ed; setEditor(ed); }
  /** يفتح الكتابة ويضع المؤشّر داخل اللمسة نفسها: iPhone لا يُظهر لوحة المفاتيح بعدها */
  function openEd(ed: Editing) {
    const phone = (wrapRef.current?.clientWidth ?? 999) < 640 || window.matchMedia("(pointer: coarse) and (max-height: 560px)").matches;
    if (!ed.cell && !ed.note) {
      const v = seen(), b = ed.editId ? boundsOf(shapes.current.find((x) => x.id === ed.editId)!) : null;
      if (v.x1 - v.x0 < 0.97) ed = { ...ed, max: Math.max(b ? (b.x1 - b.x0) * REF_W : 0, ed.editId ? (v.x1 - v.x0) * REF_W - 40 : ((ed.right ?? ed.x) - v.x0) * REF_W - 20, 170) };
    }
    flushSync(() => { setDocked(phone); edit(ed); });
    const a = editorArea.current;
    a?.focus({ preventScroll: true });
    a?.setSelectionRange(ed.value.length, ed.value.length);
    const show = () => { const now = edRef.current; if (now) reveal(edBounds(now)); };
    show();
    // لوحة المفاتيح تقصّر المكان بعد فتحها: على كلّ شاشة لمس لا على الهاتف وحده
    if (phone || window.matchMedia("(pointer: coarse)").matches) window.setTimeout(show, 380);
  }
  function edBounds(ed: Editing): Bounds | null {
    if (ed.cell) {
      const sh = shapes.current.find((x) => x.id === ed.cell!.id);
      if (!sh) return null;
      const l = layoutTable(sh), { r, c } = ed.cell;
      return { x0: l.left[c] / REF_W, x1: (l.left[c] + l.cw[c]) / REF_W, y0: l.top[r] / REF_H, y1: (l.top[r] + l.rh[r]) / REF_H };
    }
    return boundsOf(built(ed));
  }
  /** العنصر كما سيُحفظ */
  function built(ed: Editing): Shape {
    const old = ed.editId ? shapes.current.find((x) => x.id === ed.editId) : undefined;
    const sh: Shape = old ? { ...old } : newShape(ed.note ? "note" : "text", { x: ed.x, y: ed.y });
    sh.size = ed.size ?? sh.size;
    if (ed.note) {
      sh.text = ed.value;
      sh.color = NOTE_COLORS[ed.card ?? 0].bg;
      if (!old) sh.points = [{ x: ed.x, y: ed.y }, { x: ed.x - CARD_W / REF_W, y: ed.y + 0.1 }];
      return sh;
    }
    sh.color = ed.color ?? sh.color;
    const rtl = !ed.value.trim() || ARABIC_START.test(ed.value);
    const max = Math.max(170, Math.min(ed.max ?? REF_W, (rtl ? ed.right ?? ed.x : 1 - ed.x) * REF_W - 14));
    sh.text = wrapTyped(ed.value.replace(/\s+$/, ""), sh.size * 8, max).map(typedToTex).join("\n");
    sh.points = [startOf(sh, ed)];
    return sh;
  }
  /** يحفظ ما كُتب ويُغلق الكتابة */
  function finish() {
    const ed = edRef.current;
    if (!ed) return;
    edit(null);
    draft.current = null; hidden.current = null; liveCell.current = null;
    if (ed.cell) {
      pushCell(ed.cell.id, true);
      /* الجدول كاملاً أمامه، وزواياه الأربع ظاهرة للتكبير */
      const sh = shapes.current.find((x) => x.id === ed.cell!.id);
      if (sh) reveal(boundsOf(sh));
      fullRedraw();
      return;
    }
    if (!ed.value.trim()) { if (ed.editId) deleteShape(ed.editId); fullRedraw(); return; }
    const sh = built(ed);
    if (ed.editId) {
      shapes.current = shapes.current.map((x) => (x.id === sh.id ? sh : x));
      void update(ref(rtdb, `${strokesPath}/${sh.id}`), { text: sh.text, points: sh.points, size: sh.size, color: sh.color });
    } else {
      commit(sh);
      if (ed.note && user) void saveFlashcard({ uid: user.uid, front: cardLook(sh.color).label, back: ed.value.trim(), subject: subject ?? undefined, source: roomName ? `غرفة ${roomName}` : undefined }).catch(() => {});
    }
    /* محدَّد بدوائره: يُسحب أو يُكبَّر مباشرة */
    pickTool("select");
    clearMulti();
    setSelectedId(sh.id);
    selectedRef.current = sh.id;
    fullRedraw();
  }
  function change(value: string) {
    const ed = edRef.current;
    if (!ed) return;
    if (ed.cell) {
      const { id, r, c } = ed.cell;
      tableEdit(id, (d) => { d.r[r][c] = value; });
    }
    edit({ ...ed, value });
  }

  /* ── الجدول ── */
  const cellTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** التلاميذ يرون الخانة تُملأ، بكتابة واحدة كلّ نصف ثانية */
  function pushCell(id: string, now = false) {
    const send = () => {
      cellTimer.current = null;
      const sh = shapes.current.find((x) => x.id === id);
      if (sh) void update(ref(rtdb, `${strokesPath}/${id}`), { text: sh.text, size: sh.size, points: sh.points });
    };
    if (now) { if (cellTimer.current) clearTimeout(cellTimer.current); send(); }
    else if (!cellTimer.current) cellTimer.current = setTimeout(send, 500);
  }
  function tableEdit(id: string, f: (d: TableData) => void, now = false) {
    const sh = shapes.current.find((x) => x.id === id);
    if (!sh) return;
    const d = JSON.parse(JSON.stringify(parseTable(sh.text))) as TableData;
    f(d);
    sh.text = JSON.stringify(d);
    pushCell(id, now);
  }
  function openCell(id: string, r: number, c: number) {
    const sh = shapes.current.find((x) => x.id === id);
    if (!sh) return;
    pickTool("select");
    clearMulti();
    setSelectedId(id);
    selectedRef.current = id;
    openEd({ x: 0, y: 0, value: parseTable(sh.text).r[r]?.[c] ?? "", cell: { id, r, c } });
  }
  function openTable(sh: Shape) {
    const d = parseTable(sh.text);
    for (let r = 0; r < d.r.length; r++) { const c = d.r[r].findIndex((t) => !t.trim()); if (c >= 0) { openCell(sh.id, r, c); return; } }
    openCell(sh.id, Math.min(1, d.r.length - 1), 0);
  }
  function stepCell(dir: 1 | -1) {
    const cell = edRef.current?.cell, sh = shapes.current.find((x) => x.id === cell?.id);
    if (!cell || !sh) return;
    const d = parseTable(sh.text), n = d.w.length, at = cell.r * n + cell.c + dir;
    if (at < 0) return;
    if (at < n * d.r.length) { openCell(sh.id, Math.floor(at / n), at % n); return; }
    /* آخر خانة: سطر جديد، إلّا إن كان الأخير فارغاً فقد انتهى */
    if (d.r[d.r.length - 1].every((t) => !t.trim()) || d.r.length >= MAX_ROWS) { finish(); return; }
    addRow();
  }
  /** سطر يُضاف أو يُحذف: الأسطر الأخرى تبقى بارتفاعها، والجدول يطول أو يقصر */
  function rowRoom(id: string, d: TableData, r: number, dir: 1 | -1) {
    const sh = shapes.current.find((x) => x.id === id);
    if (!sh || !d.h) return;
    const l = layoutTable(sh), rh = [...l.rh];
    if (dir > 0) rh.splice(r + 1, 0, Math.max(l.px * 1.5 + l.pad, Math.min(...l.rh))); else rh.splice(r, 1);
    d.h = rh.map((v) => Math.round(v * 10) / 10);
    sh.points = [{ x: l.x / REF_W, y: l.y / REF_H }, { x: (l.x + l.w) / REF_W, y: (l.y + rh.reduce((a, b) => a + b, 0)) / REF_H }];
  }
  function addRow() {
    const cell = edRef.current?.cell;
    if (!cell) return;
    let ok = false;
    tableEdit(cell.id, (d) => { if (d.r.length < MAX_ROWS) { rowRoom(cell.id, d, cell.r, 1); d.r.splice(cell.r + 1, 0, d.w.map(() => "")); ok = true; } }, true);
    if (ok) openCell(cell.id, cell.r + 1, 0);
  }
  function addCol() {
    const cell = edRef.current?.cell;
    if (!cell) return;
    let ok = false;
    tableEdit(cell.id, (d) => {
      if (d.w.length >= MAX_COLS) return;
      d.w.splice(cell.c + 1, 0, d.w.reduce((a, b) => a + b, 0) / d.w.length);
      d.r.forEach((r) => r.splice(cell.c + 1, 0, ""));
      ok = true;
    }, true);
    if (ok) openCell(cell.id, 0, cell.c + 1);
  }
  function dropRow() {
    const cell = edRef.current?.cell;
    if (!cell) return;
    tableEdit(cell.id, (d) => { rowRoom(cell.id, d, cell.r, -1); d.r.splice(cell.r, 1); }, true);
    openCell(cell.id, Math.max(0, cell.r - 1), cell.c);
  }
  function dropCol() {
    const cell = edRef.current?.cell;
    if (!cell) return;
    tableEdit(cell.id, (d) => { d.w.splice(cell.c, 1); d.r.forEach((r) => r.splice(cell.c, 1)); }, true);
    openCell(cell.id, cell.r, Math.max(0, cell.c - 1));
  }
  function resizeTyped(dir: 1 | -1) {
    const ed = edRef.current;
    if (!ed) return;
    const f = dir > 0 ? 1.14 : 1 / 1.14, cl = (v: number) => Math.max(1.4, Math.min(9, v * f));
    if (ed.cell) {
      const sh = shapes.current.find((x) => x.id === ed.cell!.id);
      if (sh) { sh.size = cl(sh.size); pushCell(sh.id); }
      edit({ ...ed });
      return;
    }
    const size = cl(ed.size ?? 3);
    if (!ed.editId && !ed.note) setTextSize(size);
    edit({ ...ed, size });
  }
  function newCard() {
    if (!user || !canDraw) return;
    finish();
    const s = seen(), w = CARD_W / REF_W, h = 0.2;
    const busy = shapes.current.filter((x) => x.kind !== "eraser").map((x) => boundsOf(x)).filter((b): b is Bounds => !!b);
    const mid = Math.min(0.99, Math.max(w + 0.01, (s.x0 + s.x1 + w) / 2));
    /* مكان فارغ في الجزء الظاهر، من الأعلى إلى الأسفل */
    let top = s.y0 + (s.y1 - s.y0) * 0.12;
    for (let y = s.y0 + 0.04; y + h < s.y1; y += 0.03) if (busy.every((b) => b.x1 < mid - w || b.x0 > mid || b.y1 < y - 0.02 || b.y0 > y + h)) { top = y; break; }
    const spot = s.x1 - s.x0 > 0.97 ? placeKit([{ kind: "note", points: [{ x: 0.5 + w / 2, y: 0.12 }, { x: 0.5 - w / 2, y: 0.32 }], size: 2.6, text: " " }]) : null;
    const right = spot ? spot[0].points[0].x : mid;
    pickTool("select");
    clearMulti();
    openEd({ x: right, y: spot ? spot[0].points[0].y : top, value: "", note: true, size: 2.6, card: noteColorRef.current });
  }
  /** ضغطة قصيرة: تفتح ما تحتها للكتابة */
  function onTap() {
    const tp = tapRef.current;
    tapRef.current = null;
    if (!tp || tp.far || Date.now() - tp.at > 450 || !night || !canDraw) return;
    const c = mainRef.current, t = toolRef.current;
    if (t !== "select" && t !== "text" && t !== "note") return;
    const hit = pickShape(shapes.current, tp.p, { w: c?.clientWidth ?? 1, h: c?.clientHeight ?? 1 }, 12);
    if (hit?.kind === "table") {
      const at = cellAt(hit, tp.p);
      if (at) { openCell(hit.id, at.r, at.c); return; }
    }
    if (hit && (hit.kind === "text" || hit.kind === "note") && (t !== "select" || hit.id === tp.sel || tp.kit?.has(hit.id))) { editText(hit); return; }
    if (t === "text" && !tp.had) openEd({ x: tp.p.x, y: tp.p.y, right: Math.max(0.28, tp.p.x), value: "", size: textSizeRef.current, color: colorRef.current });
    if (t === "note") openEd({ x: Math.max(CARD_W / REF_W, tp.p.x), y: tp.p.y, value: "", note: true, size: 2.6, card: noteColorRef.current });
  }
  /** الخانة على اللوح مباشرة (حاسوب ولوح)، بموضع ما سيُرسم وخطّه */
  function inlineStyle(ed: Editing): React.CSSProperties {
    const k = (boardRef.current?.clientWidth ?? REF_W) / REF_W, u = (v: number) => `${v * k}px`;
    if (ed.cell) {
      const sh = shapes.current.find((x) => x.id === ed.cell!.id);
      if (!sh) return { display: "none" };
      const l = layoutTable(sh), { r, c } = ed.cell, b = l.cells[r]?.[c];
      if (!b) return { display: "none" };
      return {
        left: u(l.left[c] + 2), top: u(l.top[r] + 2), width: u(l.cw[c] - 4), height: u(l.rh[r] - 4), fontSize: u(l.px),
        padding: `${u(Math.max(0, (l.rh[r] - 4 - Math.max(b.h, l.px * 1.5)) / 2))} ${u(Math.max(0, l.pad - 2))} 0`,
        textAlign: b.lines.length > 1 && r > 0 ? "start" : "center", color: r === 0 ? "#FFD66B" : l.d.side && c === 0 ? "#8FC7FF" : "#F4F5FF", background: "#232C6B",
      };
    }
    const sh = built(ed);
    if (ed.note) {
      const l = layoutCard(sh), look = cardLook(sh.color);
      return { left: u(l.x), top: u(l.y), width: u(l.w), height: u(l.h), fontSize: u(l.px), padding: `${u(l.head)} ${u(l.pad + 6)} 0 ${u(l.pad)}`, background: look.bg, color: look.ink, borderRadius: u(14), borderInlineStart: `${u(6)} solid ${look.bar}`, paddingInlineStart: u(l.pad) };
    }
    const px = sh.size * 8, b = stored(sh.text || " ", px), rtl = !ed.value.trim() || ARABIC_START.test(ed.value);
    const room = rtl ? (ed.right ?? ed.x) * REF_W : (1 - ed.x) * REF_W;
    const h = u(Math.max(px * 1.5, b.h + (/\n$/.test(ed.value) ? px * 1.5 : 0)));
    const base = { top: `${ed.y * 100}%`, width: u(Math.min(room, Math.max(px * 6, b.w + px * 1.2))), height: h, fontSize: u(px), color: toChalk(sh.color), padding: 0 };
    return rtl ? { ...base, right: `${(1 - (ed.right ?? ed.x)) * 100}%` } : { ...base, left: `${ed.x * 100}%` };
  }
  useEffect(() => {
    if (!night) return;
    draft.current = editor && docked && !editor.cell && editor.value.trim() ? built(editor) : null;
    hidden.current = editor?.editId ?? null;
    liveCell.current = editor?.cell ? { ...editor.cell, hide: !docked } : null;
    fullRedraw();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, docked, night, fullRedraw]);

  function applyDrag(p: Point): Point[] | null {
    const d = dragRef.current;
    if (!d) return null;
    if (d.mode === "move") {
      const dx = p.x - d.start.x;
      const dy = p.y - d.start.y;
      return d.orig.map((q) => ({ x: q.x + dx, y: q.y + dy }));
    }
    // تحجيم: الزاوية المقابلة تبقى مثبّتة
    const { x0, y0, x1, y1 } = d.b;
    const anchor = {
      nw: { x: x1, y: y1 }, ne: { x: x0, y: y1 },
      sw: { x: x1, y: y0 }, se: { x: x0, y: y0 },
    }[d.corner || "se"];
    const w0 = x1 - x0, h0 = y1 - y0;
    if (w0 < 1e-6 || h0 < 1e-6) return null;
    const MIN = 0.01; // لا نسمح بانهيار الشكل إلى نقطة
    let sx = (p.x - anchor.x) / (d.corner === "nw" || d.corner === "sw" ? -w0 : w0);
    let sy = (p.y - anchor.y) / (d.corner === "nw" || d.corner === "ne" ? -h0 : h0);
    if (Math.abs(sx) < MIN) sx = sx < 0 ? -MIN : MIN;
    if (Math.abs(sy) < MIN) sy = sy < 0 ? -MIN : MIN;
    // الإشارة محسوبة أصلًا في المقام أعلاه — لا تُعكس مرّة ثانية
    return d.orig.map((q) => ({
      x: anchor.x + (q.x - anchor.x) * sx,
      y: anchor.y + (q.y - anchor.y) * sy,
    }));
  }

  function trySnap(s: Shape): Shape | null {
    const c = mainRef.current;
    if (!c) return null;
    const w = c.clientWidth || 1;
    const h = c.clientHeight || 1;
    const px = s.points.map((pt) => ({ x: pt.x * w, y: pt.y * h }));
    /* الحدّ الأدنى للأشكال المغلقة يتبع مقاس اللوح: ما يُكتب بالقلم
       («0»، «ه»، «o») صغير، وما يُرسم شكلاً هندسياً أكبر منه بوضوح. */
    const r = recognize(px, { snapAngles: true, minClosedSize: Math.max(40, Math.min(w, h) * 0.085) });
    if (!r) return null;

    const base = {
      id: `${user!.uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uid: s.uid,
      color: s.color,
      size: s.size,
    };
    const norm = (p: { x: number; y: number }) => ({ x: p.x / w, y: p.y / h });

    /* 🐛 المثلّث (والمستطيل والبيضاوي المائلان) لا نوع لها في نموذج الأشكال،
       فكان المثلّث يُترك رسمةً مهتزّة. نخزّنها **مضلّعاً مغلقاً من نوع القلم**:
       القلم يُرسم خطوطاً مستقيمة بين نقاطه، فالمثلّث بأربع نقاط (أوّلها
       آخرها) يظهر مثلّثاً حادّ الأضلاع — بلا نوع جديد في قاعدة البيانات،
       فيراه حتى من لم يحدّث تطبيقه بعد، ويُحدَّد ويُحرَّك ويُحجَّم كأيّ رسمة. */
    const closedPath = (pts: { x: number; y: number }[]): Shape => ({
      ...base, kind: "pen", points: [...pts, pts[0]].map(norm),
    });

    if (r.type === "triangle" || r.type === "polygon") return closedPath(r.pts);
    if (r.type === "rect" && r.angle !== 0) return closedPath(r.pts);
    if (r.type === "ellipse" && r.pts) return closedPath(r.pts);

    return {
      ...base,
      kind: r.type as Kind,
      points: [norm({ x: r.x, y: r.y }), norm({ x: r.x + r.w, y: r.y + r.h })],
    };
  }

  /** استعادة الرسمة الحرّة بعد تحويل غير مرغوب */
  function undoSnap() {
    if (!snapUndo) return;
    const { shapedId, original } = snapUndo;
    setSnapUndo(null);
    // احذف الشكل المثالي
    shapes.current = shapes.current.filter((x) => x.id !== shapedId);
    drawnIds.current.delete(shapedId);
    remove(ref(rtdb, `${strokesPath}/${shapedId}`));
    // أعد الرسمة الأصلية
    commit(original);
    fullRedraw();
  }

  function onPointerUp(e?: React.PointerEvent) {
    if (e?.pointerType === "touch") {
      const mine = touches.current.delete(e.pointerId);
      if (gesture.current) { if (!touches.current.size) gesture.current = false; return; }
      if (!mine) return;
    }
    cancelLongPress();

    // نهاية سحب المجموعة → كتابة واحدة لكل عنصر
    if (groupDrag.current) {
      streamGroup(groupDrag.current.orig.keys(), true);   // كتابة أخيرة مضمونة
      groupDrag.current = null;
      return;
    }

    // إغلاق إطار التحديد → التقاط كل عنصر يتقاطع معه
    if (marquee.current) {
      const { a, b } = marquee.current;
      marquee.current = null;
      const r = {
        x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y),
        x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y),
      };
      // إطار أصغر من 1.5% يعني نقرة لا سحباً — لا نُحوّلها إلى تحديد
      if (r.x1 - r.x0 > 0.015 || r.y1 - r.y0 > 0.015) {
        const picked = new Set<string>();
        for (const sh of shapes.current) {
          const sb = boundsOf(sh);
          if (!sb) continue;
          const overlaps = sb.x0 <= r.x1 && sb.x1 >= r.x0 && sb.y0 <= r.y1 && sb.y1 >= r.y0;
          if (overlaps) picked.add(sh.id);
        }
        multiRef.current = picked;
        setMultiCount(picked.size);
        setSelectedId(null);
        selectedRef.current = null;
      }
      fullRedraw();
      return;
    }

    // انتهاء سحب عنصر → احفظ الموضع الجديد مرّة واحدة
    if (dragRef.current) {
      const d = dragRef.current;
      dragRef.current = null;
      const sel = selectedRef.current;
      const shape = sel ? shapes.current.find((x) => x.id === sel) : null;
      const before = { points: d.orig, size: d.origSize ?? shape?.size ?? 3, text: d.origText ?? shape?.text };
      const same = !!shape && shape.size === before.size && shape.text === before.text && JSON.stringify(shape.points) === JSON.stringify(before.points);
      // كتابة أخيرة مضمونة: آخر حركة قد تكون سقطت داخل نافذة الخنق
      if (shape && !same) {
        dragBeat.current = 0;
        remember(shape.id, before);
        saveShape(shape);
      }
      if (d.mode === "table") fullRedraw();
      return;
    }

    if (drawing.current && !currentShape.current) { drawing.current = false; sender.current?.laserEnd(); return; }
    if (!drawing.current || !currentShape.current) return;
    drawing.current = false;
    const s = currentShape.current;
    if (s.kind === "arc") {
      arcStart.current = null;
      arcPrev.current = null;
      arcSweep.current = 0;
      setArcHint(null);
    }
    currentShape.current = null;
    clearPreview();
    if (s.kind === "pen" || s.kind === "highlighter" || s.kind === "eraser") {
      // القلم فقط: حاول التعرّف على شكل مقصود قبل حفظ الرسمة الحرّة
      if (s.kind === "pen" && smartShapes && s.points.length >= 4) {
        const shaped = trySnap(s);
        if (shaped) {
          commit(shaped, ink().end());
          s.points = slim(s.points);
          setSnapUndo({ shapedId: shaped.id, original: s, label: describeShape(shaped) });
          window.setTimeout(
            () => setSnapUndo((cur) => (cur && cur.shapedId === shaped.id ? null : cur)),
            2600
          );
          return;
        }
      }
      if (s.f) {
        s.points = slim(s.points);
        commit(s, ink().end());
        return;
      }
      // الممحاة رُسمت حيّاً؛ خزّنها وادفعها
      setCanUndo(true);
      s.points = s.points.map((q) => ({ x: Math.round(q.x * 1e4) / 1e4, y: Math.round(q.y * 1e4) / 1e4 }));
      drawnIds.current.add(s.id);
      sigs.current.set(s.id, shapeSig(s));
      shapes.current.push(s);
      dropRedo();
      const { id, ...data } = s;
      set(ref(rtdb, `${strokesPath}/${id}`), clean(data));
      if (e?.pointerType === "mouse" && e.type === "pointerup") ring(getPoint(e));
    } else {
      commit(s); // الأشكال: ارسمها على الرئيسية وادفعها
    }
  }

  function saveShape(sh: Shape) {
    void update(ref(rtdb, `${strokesPath}/${sh.id}`), clean({ points: sh.points, size: sh.size, text: sh.text }));
  }
  function remember(id: string, back: { points: Point[]; size: number; text?: string }) {
    editLog.current = [...editLog.current.slice(-29), { at: Date.now(), page: activePage, id, back }];
  }
  /** يُرجع آخر تعديل إن كان أحدث من آخر رسمة */
  function undoEdit(since: number): boolean {
    for (;;) {
      const last = editLog.current[editLog.current.length - 1];
      if (!last) return false;
      if ("id" in last) {
        const sh = last.page === activePage ? shapes.current.find((x) => x.id === last.id) : undefined;
        if (!sh) { editLog.current.pop(); continue; }
        if (last.at < since) return false;
        editLog.current.pop();
        sh.points = last.back.points; sh.size = last.back.size; sh.text = last.back.text;
        saveShape(sh);
        fullRedraw();
        return true;
      }
      if (last.at < since) return false;
      editLog.current.pop();
      setWiped(null);
      void update(ref(rtdb, `roomLive/${roomId}/whiteboard`), last.back);
      return true;
    }
  }
  function undo() {
    const mine = [...shapes.current].reverse().find((s) => s.uid === user?.uid);
    if (undoEdit(mine ? Number(mine.id.slice((user?.uid.length ?? 0) + 1).split("-")[0]) || 0 : 0)) return;
    if (!mine) return;
    const g = (mine as Shape & { g?: string }).g;
    if (g) {
      /* الرسم الجاهز يُدرَج قطعاً كثيرة، والتراجع عنه ضغطة واحدة */
      const patch: Record<string, null> = {};
      for (const x of shapes.current) if ((x as Shape & { g?: string }).g === g) patch[x.id] = null;
      void update(ref(rtdb, strokesPath), patch);
      return;
    }
    redoStack.current.push(mine);
    setRedoN(redoStack.current.length);
    remove(ref(rtdb, `${strokesPath}/${mine.id}`));
  }
  function redo() {
    const s = redoStack.current.pop();
    setRedoN(redoStack.current.length);
    if (!s) return;
    const { id, ...data } = s;
    set(ref(rtdb, `${strokesPath}/${id}`), clean(data));
  }
  function clearAll() {
    if (!confirm("مسح هذه الصفحة بالكامل للجميع؟")) return;
    remove(ref(rtdb, strokesPath));
  }
  /** تنظيف اللوح الحاليّ أو الألواح كلّها. يعود كلّ شيء بضغطة «تراجع» */
  async function wipe(all: boolean) {
    if (!user || !canClear) return;
    if (edRef.current) finish();
    clearMulti();
    setSelectedId(null);
    selectedRef.current = null;
    const root = `roomLive/${roomId}/whiteboard`, back: Record<string, unknown> = {}, gone: Record<string, unknown> = {};
    try {
      if (all) {
        const pages = (await get(ref(rtdb, `${root}/pages`))).val() as Record<string, { strokes?: unknown } | null> | null;
        for (const [i, pg] of Object.entries(pages ?? {})) if (pg?.strokes) { back[`pages/${i}/strokes`] = pg.strokes; gone[`pages/${i}/strokes`] = null; }
        back["meta/pageCount"] = pageCount; back["meta/activePage"] = activePage;
        gone["meta/pageCount"] = 1; gone["meta/activePage"] = 0;
      } else {
        const strokes = (await get(ref(rtdb, strokesPath))).val();
        if (strokes) { back[`pages/${activePage}/strokes`] = strokes; gone[`pages/${activePage}/strokes`] = null; }
      }
      if (!Object.keys(gone).some((k) => k.endsWith("strokes")) && !(all && pageCount > 1)) { notify.info("السبورة نظيفة"); return; }
      await update(ref(rtdb, root), gone);
      editLog.current = [...editLog.current.slice(-29), { at: Date.now(), back }];
      dropRedo();
      setWiped({ all });
    } catch { notify.error("لم تُنظَّف السبورة. تحقّق من الاتصال وأعد المحاولة"); }
  }
  useEffect(() => {
    if (!wiped) return;
    const t = window.setTimeout(() => setWiped(null), 9000);
    return () => window.clearTimeout(t);
  }, [wiped]);
  useEffect(() => { setSizing(false); }, [selectedId]);
  function fit(f: TableFit) {
    const sh = shapes.current.find((x) => x.id === selectedRef.current);
    if (!sh || sh.kind !== "table") return;
    const before = { points: sh.points, size: sh.size, text: sh.text };
    const next = fitTable({ text: sh.text ?? "", points: sh.points, size: sh.size }, f);
    if (next.text === before.text && JSON.stringify(next.points) === JSON.stringify(before.points)) return;
    sh.points = next.points; sh.text = next.text;
    remember(sh.id, before);
    saveShape(sh);
    fullRedraw();
    reveal(boundsOf(sh));
  }
  function typeSize(dir: 1 | -1) {
    const sh = shapes.current.find((x) => x.id === selectedRef.current);
    if (!sh) return;
    remember(sh.id, { points: sh.points, size: sh.size, text: sh.text });
    sh.size = Math.max(1.2, Math.min(9, sh.size * (dir > 0 ? 1.12 : 1 / 1.12)));
    saveShape(sh);
    fullRedraw();
  }

  // ── إدارة الصفحات ──
  function gotoPage(idx: number) {
    if (idx < 0 || idx >= pageCount) return;
    // الأستاذ ينقل الغرفة كلها. التلميذ يتصفّح لنفسه فقط ويتوقّف عن
    // المتابعة تلقائياً — كان أي تلميذ ينقل الجميع، وهذا يُربك الحصة.
    if (!canDraw) {
      setActivePage(idx);
      setFollowing(false);
      return;
    }
    update(ref(rtdb, `roomLive/${roomId}/whiteboard/meta`), { activePage: idx, pageCount });
  }
  function addPage() {
    const newCount = pageCount + 1;
    update(ref(rtdb, `roomLive/${roomId}/whiteboard/meta`), { pageCount: newCount, activePage: newCount - 1 });
  }
  function deletePage() {
    if (pageCount <= 1) { clearAll(); return; }
    if (!confirm("حذف هذه الصفحة؟")) return;
    // امسح أشكال الصفحة الحالية وأزل الصفحة بإعادة فهرسة الصفحات اللاحقة
    remove(ref(rtdb, strokesPath));
    const target = Math.max(0, activePage - 1);
    update(ref(rtdb, `roomLive/${roomId}/whiteboard/meta`), { pageCount: pageCount - 1, activePage: target });
  }

  function pickTool(k: ToolId) {
    if (toolRef.current === "eraser" && k !== "eraser") ring(null);
    if (previewRef.current) previewRef.current.style.cursor = "";
    setTool(k);
    setStamp(null);
    stampRef.current = null; // مزامنة فوريّة — لا ننتظر إعادة الرسم
    toolRef.current = k;
    // مغادرة وضع الاختيار تُسقط التحديد حتى لا يبقى إطار معلّق
    if (k !== "select" && selectedRef.current) {
      setSelectedId(null);
      selectedRef.current = null;
      scheduleRedraw();
    }
  }

  /* ── اختصارات لوحة المفاتيح ──
     `keyCode` لا `key`: يعطي حرف الزرّ نفسه ولوحة المفاتيح بالعربية */
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    if (!canDraw || !night || replay.current || edRef.current || e.altKey) return;
    const el = e.target as HTMLElement | null;
    if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
    if (!rootRef.current?.offsetParent || rootRef.current.closest("[inert]") || document.querySelector("[role=dialog],[aria-modal=true]")) return;
    const k = String.fromCharCode(e.keyCode).toLowerCase();
    const go = (f: () => void) => { e.preventDefault(); f(); };
    if (e.ctrlKey || e.metaKey) {
      if (k === "z") go(e.shiftKey ? redo : undo);
      else if (k === "y") go(redo);
      return;
    }
    if (e.key === "PageDown") go(() => gotoPage(activePage + 1));
    else if (e.key === "PageUp") go(() => gotoPage(activePage - 1));
    else if (e.key === "Escape") { if (tool === "laser" || tool === "eraser") pickTool("pen"); }
    else if (e.repeat || e.shiftKey) return;
    else if (["1", "2", "3", "4"].includes(k)) go(() => { setColor(["#111827", "#f59e0b", "#2563eb", "#ef4444"][Number(k) - 1]); pickTool("pen"); });
    else {
      const to = ({ p: "pen", e: "eraser", l: "laser", t: "text", v: "select", r: "line", h: "highlighter" } as Record<string, ToolId>)[k];
      if (to) go(() => pickTool(to));
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  /* ══ أوامر الغرفة للسبورة ══ */
  /* مكان فارغ للرسم الجاهز: في موضعه إن خلا، ثمّ حيث يتّسع اللوح له
     بالحجم نفسه، ثمّ أصغر قليلاً. ولا مكان إطلاقاً ⇒ لوح جديد. رسمٌ ينزل
     فوق ما كتبه الأستاذ يُفسد الاثنين. */
  function placeKit(list: KitShape[]): KitShape[] | null {
    const busy = shapes.current.filter((x) => x.kind !== "eraser").map((x) => boundsOf(x)).filter((b): b is Bounds => !!b);
    if (busy.length === 0) return list;
    let k: Bounds | null = null;
    list.forEach((x, i) => {
      const b = boundsOf({ id: `kit${i}`, uid: "", kind: x.kind, color: "", size: x.size ?? 3, points: x.points, text: x.text } as Shape);
      if (b) k = k ? { x0: Math.min((k as Bounds).x0, b.x0), y0: Math.min((k as Bounds).y0, b.y0), x1: Math.max((k as Bounds).x1, b.x1), y1: Math.max((k as Bounds).y1, b.y1) } : b;
    });
    const box = k as Bounds | null;
    if (!box) return list;
    const free = (x0: number, y0: number, w: number, h: number) =>
      busy.every((b) => b.x1 < x0 - 0.015 || b.x0 > x0 + w + 0.015 || b.y1 < y0 - 0.02 || b.y0 > y0 + h + 0.02);
    const W = box.x1 - box.x0, H = box.y1 - box.y0;
    if (free(box.x0, box.y0, W, H)) return list;
    for (const s of [1, 0.8, 0.62, 0.5]) {
      const w = W * s, h = H * s;
      for (let y = 0.02; y + h <= 0.985; y += 0.04) {
        for (let x = 0.015; x + w <= 0.985; x += 0.03) {
          if (!free(x, y, w, h)) continue;
          return list.map((sh) => ({
            ...sh,
            size: (sh.size ?? 3) * (sh.kind === "text" || sh.kind === "table" ? s : 1),
            points: sh.points.map((p) => ({ x: x + (p.x - box.x0) * s, y: y + (p.y - box.y0) * s })),
          }));
        }
      }
    }
    return null;
  }

  /* ما يُضاف يجب أن يُرى: في اللوح المكبّر نحرّك النظر إليه، ونبتعد إن كان أعرض من الشاشة */
  function reveal(b: Bounds | null) {
    const v = viewRef.current, w = wrapRef.current, bd = boardRef.current;
    if (!night || !b || !w || !bd || v.k <= 1.02) return;
    const fit = Math.min(w.clientWidth * 0.94 / (bd.clientWidth * Math.max(0.01, b.x1 - b.x0)), w.clientHeight * 0.94 / (bd.clientHeight * Math.max(0.01, b.y1 - b.y0)));
    const k = Math.max(1, Math.min(v.k, fit));
    setView(lookAt(k, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2));
  }
  /** النظر إلى نقطة من اللوح (نسبة 0..1) دون الخروج عن حافّته */
  function lookAt(k: number, fx: number, fy: number) {
    const w = wrapRef.current, bd = boardRef.current;
    if (!w || !bd || k <= 1.02) return { k: 1, tx: 0, ty: 0 };
    const W = bd.clientWidth * k, H = bd.clientHeight * k;
    const mx = Math.max(0, (W - w.clientWidth) / 2), my = Math.max(0, (H - w.clientHeight) / 2);
    return { k, tx: Math.min(mx, Math.max(-mx, -(fx - 0.5) * W)), ty: Math.min(my, Math.max(-my, -(fy - 0.5) * H)) };
  }
  /** الجزء الظاهر من اللوح */
  function seen(): Bounds {
    const v = viewRef.current, w = wrapRef.current, bd = boardRef.current;
    if (!w || !bd || v.k <= 1.02) return { x0: 0, y0: 0, x1: 1, y1: 1 };
    const W = bd.clientWidth * v.k, H = bd.clientHeight * v.k;
    const x0 = Math.max(0, ((W - w.clientWidth) / 2 - v.tx) / W), y0 = Math.max(0, ((H - w.clientHeight) / 2 - v.ty) / H);
    return { x0, y0, x1: Math.min(1, x0 + w.clientWidth / W), y1: Math.min(1, y0 + w.clientHeight / H) };
  }

  function insertKit(kit: KitShape[]) {
    if (!user || !canDraw || kit.length === 0) return;
    const placed = placeKit(kit);
    const list = placed ?? kit;
    /* جدول وحده: يدخل مباشرة، والمؤشّر في أوّل خانة فارغة */
    if (placed && list.length === 1 && list[0].kind === "table") {
      const k = list[0], sh = newShape("table", k.points[0], k.text);
      sh.points = k.points; sh.size = k.size ?? 2.6; sh.color = COLORS[0];
      commit(sh);
      openTable(sh);
      return;
    }
    const path = placed ? strokesPath : `roomLive/${roomId}/whiteboard/pages/${pageCount}/strokes`;
    if (!placed) { addPage(); notify.success("لا مكان في هذا اللوح، فأضفناه إلى لوح جديد"); }
    const g = `g${Date.now().toString(36)}`;
    const patch: Record<string, unknown> = {};
    const ids: string[] = [];
    list.forEach((k, i) => {
      const id = `${user.uid}-${Date.now()}-${g}${String(i).padStart(3, "0")}`;
      ids.push(id);
      patch[id] = clean({ uid: user.uid, kind: k.kind, color: k.color ?? "#111827", size: k.size ?? 3, points: k.points, text: k.text, g });
    });
    dropRedo();
    void update(ref(rtdb, path), patch);
    /* محدَّد كمجموعة: يسحبه الأستاذ لمكانه مباشرة */
    pickTool("select");
    setSelectedId(null);
    selectedRef.current = null;
    window.setTimeout(() => {
      multiRef.current = new Set(ids);
      setMultiCount(ids.length);
      scheduleRedraw();
      reveal(multiBounds());
    }, placed ? 120 : 600);
  }

  /* نصّ خرج من محرّر المعادلات يُرسم دائماً بمحرّكها، ولو كان ‎F=ma‎ */
  const asMath = (t: string) => (looksLikeMath(t) ? t : `${t}{}`);
  const lastMath = useRef<string | null>(null);

  /** المعادلات تتوالى سطراً تحت سطر كما يكتبها الأستاذ */
  function writeMath(raw: string) {
    if (!user || !canDraw) return;
    const text = asMath(raw);
    const at = (x: number, y: number): KitShape => ({ kind: "text", points: [{ x, y }], text, size: MATH_SIZE, color: colorRef.current });
    const box = (k: KitShape) => boundsOf({ id: "", kind: "text", size: k.size!, points: k.points, text: k.text });
    const busy = shapes.current.filter((x) => x.kind !== "eraser").map((x) => ({ id: x.id, b: boundsOf(x) }));
    const free = (k: KitShape) => {
      const b = box(k);
      return !!b && b.x1 <= 0.99 && b.y1 <= 0.99 && busy.every(({ b: o }) => !o || o.x1 < b.x0 || o.x0 > b.x1 || o.y1 < b.y0 + 0.012 || o.y0 > b.y1 - 0.012);
    };
    const prev = shapes.current.find((x) => x.id === lastMath.current);
    const pb = prev ? boundsOf(prev) : null;
    const tries: KitShape[] = [];
    const v = seen();
    /* على الهاتف: نبدأ من الجزء الذي ينظر إليه الآن */
    if (v.x1 - v.x0 < 0.97 && !(prev && pb && pb.x0 >= v.x0 - 0.01 && pb.x1 <= v.x1 + 0.01)) {
      const x = Math.min(v.x0 + 0.02, 0.98 - (() => { const b = box(at(0, 0)); return b ? b.x1 - b.x0 : 0.2; })());
      for (let y = Math.max(0.06, v.y0 + 0.03); y < Math.min(0.92, v.y1); y += 0.03) tries.push(at(Math.max(0.02, x), y));
    }
    if (prev && pb) for (let y = pb.y1 + 0.02; y < 0.92; y += 0.03) tries.push(at(prev.points[0].x, y));
    for (const x of [0.05, 0.36, 0.66]) for (let y = 0.06; y < 0.92; y += 0.03) tries.push(at(x, y));
    const spot = tries.find(free);
    if (!spot) { insertKit([at(0.05, 0.06)]); return; }
    const sh = newShape("text", spot.points[0], text);
    sh.size = spot.size!;
    commit(sh);
    lastMath.current = sh.id;
    reveal(boundsOf(sh));
    /* محدَّدة وحدها: تُسحب أو تُعدَّل فوراً */
    pickTool("select");
    clearMulti();
    setSelectedId(sh.id);
    selectedRef.current = sh.id;
    scheduleRedraw();
  }

  /** ضغطتان على نصّ أو معادلة في وضع الاختيار تفتحانها للتعديل */
  function editText(shape: Shape) {
    const a = shape.points[0];
    if (!a) return;
    if (night && shape.kind === "table") { openTable(shape); return; }
    if (night && shape.kind === "note") {
      openEd({ x: a.x, y: a.y, value: shape.text ?? "", note: true, editId: shape.id, size: shape.size, card: Math.max(0, NOTE_COLORS.findIndex((c) => c.bg === shape.color)) });
      return;
    }
    if (night && shape.kind === "text") {
      /* كلّ سطر يعود كما كُتب. ما لا يعود بلا نقص يُفتح في لوحة المعادلات */
      const back = (shape.text ?? "").split("\n").map((l) => {
        if (!looksLikeMath(l)) return l;
        const v = toPlain(parseTex(l.replace(/\{\}$/, ""))).replace(/\^\((\w)\)/g, "^$1");
        return typedToTex(v) === l ? v : null;
      });
      const one = back.length === 1 && looksLikeMath(shape.text ?? "") && !ARABIC_START.test(shape.text ?? "");
      if ((back.includes(null) || one) && onEditMath) { onEditMath(shape.id, (shape.text ?? "").replace(/\{\}$/, "")); return; }
      const b = boundsOf(shape);
      openEd({ x: a.x, y: a.y, right: b ? b.x1 - TEXT_PAD : a.x, value: back.map((l, i) => l ?? (shape.text ?? "").split("\n")[i]).join("\n"), editId: shape.id, size: shape.size, color: shape.color });
      return;
    }
    /* جملة عربية فيها معادلة: تُعدَّل كما كُتبت، إن أمكن ردّها بلا نقص */
    const back = night && shape.kind === "text" && ARABIC_START.test(shape.text ?? "") ? toPlain(parseTex(shape.text!.replace(/\{\}$/, ""))).replace(/\^\((\w)\)/g, "^$1") : null;
    if (shape.kind === "text" && night && ARABIC_START.test(shape.text ?? "") && (!looksLikeMath(shape.text!) || typedToTex(back!) === shape.text)) {
      const b = boundsOf(shape);
      setEditor({ x: a.x, y: a.y, right: b ? b.x1 - TEXT_PAD : a.x, value: looksLikeMath(shape.text!) ? back! : shape.text!, editId: shape.id });
      setTimeout(() => editorInput.current?.focus(), 0);
      return;
    }
    if (shape.kind === "text" && onEditMath && looksLikeMath(shape.text ?? "")) { onEditMath(shape.id, (shape.text ?? "").replace(/\{\}$/, "")); return; }
    setEditor({ x: a.x, y: a.y, value: shape.text ?? "", note: shape.kind === "note", editId: shape.id });
    setTimeout(() => (shape.kind === "note" ? editorArea.current : editorInput.current)?.focus(), 0);
  }
  function onDoubleClick(e: React.MouseEvent) {
    if (night || !canDraw || toolRef.current !== "select") return;
    const r = previewRef.current?.getBoundingClientRect(), c = mainRef.current;
    if (!r) return;
    const hit = pickShape(shapes.current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, { w: c?.clientWidth ?? 1, h: c?.clientHeight ?? 1 }, 14);
    if (hit && (hit.kind === "text" || hit.kind === "note")) editText(hit);
  }

  const [rewinding, setRewinding] = useState<RewindView | null>(null);
  const rewindTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const showRewind = () => {
    const r = replay.current, h = history.current;
    if (!r) return;
    const step = h.steps[Math.max(0, h.stepAt(r.pos).i)];
    setRewinding({ pos: r.pos, total: h.total, playing: r.playing, speed: r.speed, ago: step ? agoText(Date.now() - step.t) : "", fresh: r.fresh });
  };
  function stopRewind() {
    if (rewindTimer.current) clearInterval(rewindTimer.current);
    rewindTimer.current = null;
    if (!replay.current) return;
    replay.current = null;
    setRewinding(null);
    onRewind?.(false);
    fullRedraw();
  }
  stopRewindRef.current = stopRewind;
  showRewindRef.current = showRewind;
  function startRewind() {
    const h = history.current;
    h.build();
    if (!h.steps.length) { notify.info("لم يُكتب شيء على هذا اللوح بعد"); return; }
    if (rewindTimer.current) clearInterval(rewindTimer.current);
    replay.current = { pos: h.startPos(), playing: true, speed: 1, last: Date.now(), cached: -2, fresh: false };
    onRewind?.(true);
    showRewind();
    fullRedraw();
    rewindTimer.current = setInterval(() => {
      const r = replay.current;
      if (!r) return;
      const now = Date.now(), dt = Math.min(250, now - r.last);
      r.last = now;
      if (!r.playing) return;
      r.pos += dt * r.speed;
      if (r.pos >= h.total + 500) { stopRewind(); return; }
      r.pos = Math.min(r.pos, h.total + 500);
      fullRedraw();
      showRewind();
    }, 40);
  }
  const seekRewind = (pos: number) => {
    const r = replay.current;
    if (!r) return;
    r.pos = pos; r.playing = false;
    fullRedraw(); showRewind();
  };
  const toggleRewind = () => {
    const r = replay.current;
    if (!r) return;
    r.playing = !r.playing; r.last = Date.now();
    if (r.playing && r.pos >= history.current.total) r.pos = 0;
    showRewind();
  };
  const speedRewind = () => { const r = replay.current; if (r) { r.speed = r.speed === 1 ? 2 : r.speed === 2 ? 4 : 1; showRewind(); } };
  useEffect(() => () => { if (rewindTimer.current) clearInterval(rewindTimer.current); }, []);

  const shapesInView = (): Shape[] => {
    const r = replay.current;
    if (!r) return shapes.current;
    const { i, f } = history.current.stepAt(r.pos), { before, now } = history.current.frame(i);
    return [...before, ...(f >= 1 ? now : now.flatMap((s) => partial(s, f) ?? []))];
  };
  function snapshot(): string | null {
    const c = mainRef.current;
    if (!c || c.width < 2) return null;
    const w = Math.min(1280, c.width), h = Math.round((w * c.height) / c.width);
    const o = document.createElement("canvas");
    o.width = w; o.height = h;
    const cx = o.getContext("2d");
    if (!cx) return null;
    cx.fillStyle = night ? NIGHT.board : "#ffffff";
    cx.fillRect(0, 0, w, h);
    cx.drawImage(c, 0, 0, w, h);
    try { return o.toDataURL("image/jpeg", 0.82); } catch { return null; }
  }

  if (apiRef) {
    apiRef.current = {
      insert: insertKit,
      write: writeMath,
      card: newCard,
      replace: (id, t) => {
        const sh = shapes.current.find((x) => x.id === id);
        if (!sh || !canDraw) return;
        sh.text = asMath(t);
        void update(ref(rtdb, `${strokesPath}/${id}`), { text: sh.text });
        fullRedraw();
      },
      snapshot,
      /* أثناء الإعادة يُنسخ ما تراه العين، نصّاً وصورة، لا ما بلغه المباشر */
      shapes: () => shapesInView().map((s) => ({ kind: s.kind as KitShape["kind"], points: s.points, text: s.text })),
      rewind: startRewind,
      live: stopRewind,
      page: activePage,
      isEmpty: () => shapes.current.length === 0,
    };
  }

  /* ── الشاشة الواقفة: لوح الأستاذ يملأ الارتفاع ويتحرّك، وخريطة صغيرة
     تُريه السبورة كاملة ── */
  const mapRef = useRef<HTMLCanvasElement>(null);
  const [wrapEl, setWrapEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => { setWrapEl(wrapRef.current); }, []);
  const zoomed = view.k > 1.02;
  const fitTall = useCallback(() => {
    const w = wrapRef.current, b = boardRef.current;
    if (!w || !b || b.clientHeight < 2) return;
    const k = Math.min(4, Math.max(1, (w.clientHeight - 4) / b.clientHeight));
    if (k < TALL) { setView({ k: 1, tx: 0, ty: 0 }); return; }
    setView({ k, tx: -Math.max(0, (b.clientWidth * k - w.clientWidth) / 2), ty: 0 });
  }, []);
  const didFit = useRef(0);
  // انتهى من الكتابة (أو سُحب القلم): تعود السبورة كاملة، ويتكرّر الملء إن كتب ثانيةً.
  useEffect(() => {
    if (!night || canDraw || !didFit.current) return;
    didFit.current = 0;
    setView({ k: 1, tx: 0, ty: 0 });
  }, [night, canDraw]);
  useEffect(() => {
    /* مرّة لكلّ عرض: من عاد بيده إلى السبورة كاملة لا نكبّرها عليه، ومن
       أدار جهازه أو فتح لوحة بجانبها يُملأ له المكان الجديد. ولوحة المفاتيح
       تغيّر الارتفاع وحده فلا تحرّك شيئاً. */
    if (!night || !canDraw || !tallW || didFit.current === tallW) return;
    const t = window.setTimeout(() => { didFit.current = tallW; fitTall(); }, 350);
    return () => window.clearTimeout(t);
  }, [night, canDraw, tallW, fitTall]);
  useEffect(() => {
    if (!night || !canDraw) return;
    const read = () => {
      const w = wrapRef.current;
      if (!didFit.current || !w || Math.abs(w.clientWidth - didFit.current) < 2) return;
      // صار الإطار عريضاً (تدوير): السبورة كاملة فيه بلا تكبير
      if (w.clientHeight / (w.clientWidth / BOARD_AR) < TALL) { didFit.current = 0; setView({ k: 1, tx: 0, ty: 0 }); }
    };
    const t = window.setTimeout(read, 400);
    return () => window.clearTimeout(t);
  }, [night, canDraw, tallW]);
  useEffect(() => {
    if (!night || !zoomed) return;
    const paint = () => {
      const m = mapRef.current, c = mainRef.current;
      const cx = m?.getContext("2d");
      if (!m || !c || !cx) return;
      cx.clearRect(0, 0, m.width, m.height);
      cx.drawImage(c, 0, 0, m.width, m.height);
    };
    paint();
    const t = window.setInterval(paint, 900);
    return () => window.clearInterval(t);
  }, [night, zoomed]);

  function mapGo(e: React.PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setView(lookAt(viewRef.current.k, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
  }

  /* ── شريط الكتابة ── */
  const cellData = editor?.cell ? parseTable(shapes.current.find((x) => x.id === editor.cell!.id)?.text) : null;
  const typingDir: "rtl" | "ltr" = !editor?.value.trim() ? (cellData?.ltr ? "ltr" : "rtl") : ARABIC_START.test(editor.value) ? "rtl" : "ltr";
  const typingTitle = !editor ? "" : editor.note ? "بطاقة" : !editor.cell ? "كتابة على السبورة"
    : editor.cell.r === 0 ? `عنوان العمود ${editor.cell.c + 1}` : `${cellData?.r[0]?.[editor.cell.c]?.trim() || `العمود ${editor.cell.c + 1}`}، السطر ${editor.cell.r}`;
  function typingKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    const cell = !!edRef.current?.cell;
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); finish(); return; }
    if (cell && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); stepCell(1); return; }
    if (cell && e.key === "Tab") { e.preventDefault(); stepCell(e.shiftKey ? -1 : 1); }
  }
  function leaveTyping() {
    if (!document.hasFocus()) return; // انتقل إلى نافذة أخرى وسيعود
    window.setTimeout(() => { if (document.activeElement !== editorArea.current) finish(); }, 0);
  }

  const tableSizing = sizing && !!selectedId && shapes.current.find((x) => x.id === selectedId)?.kind === "table";
  const overBoard = (node: ReactNode) => (night && wrapEl ? createPortal(node, wrapEl) : node);

  return (
    <div ref={rootRef} className={`bz-wbroot flex h-full flex-col ${night ? "bz-night" : ""}`}>

      <div
        ref={wrapRef}
        /* المتصفّح يزيح الحاوية ليُظهر المؤشّر أثناء الكتابة، فينفصل اللوح عن مكانه */
        onScroll={night ? (e) => { if (e.target === e.currentTarget) { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0; } } : undefined}
        /* `min-w-0` و`min-h-0` ضروريّتان: القيمة الافتراضية في flexbox هي
           `min-width: auto`، فيستطيع العنصر **تجاوز حاويته** حين يكون
           محتواه عريضاً. فتُقاس المنصّة أوسع من الشاشة على الهاتف،
           ويُبنى اللوح على ذلك القياس فيظهر مقصوصاً. */
        /* الحشوة صارت أدقّ ما يمكن: كل بكسل هنا يُقتطع من ضلع اللوح
           مضروباً في اثنين. الهامش الرمادي ليس زينة — هو مساحة تدريس
           ضائعة، وشكوى «اللوح يبدو صغيراً على الحاسوب» نصفها منه. */
        className={night
          ? "bz-nb-frame relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
          : "bz-stage relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden p-1 sm:p-1.5"}
      >
        {night && arriving && <div className="bz-nb-load" role="status">نحمّل السبورة…</div>}
        {/* ══ زرّ ملء الشاشة — وهو نفسه تنبيه التلميذ متوسّعاً ══

            عنصر واحد في حالتين، لا عنصران:
            • عادةً: أيقونة دائرية ٣٦×٣٦ في الزاوية.
            • للتلميذ على هاتف رأسيّ: يتوسّع فقاعةً تحمل النصّ و«×»،
              ثمّ يعود أيقونةً بعد الإغلاق.

            الحاوية `div` لا `button`: زرٌّ داخل زرّ ليس HTML صحيحاً،
            ويكسر التنقّل بالكيبورد وقارئ الشاشة. فالجسم زرّ، والإغلاق
            زرٌّ شقيقه، ويجمعهما إطار واحد. */}
        <div
          className={
            showHint
              ? "bz-fshint absolute start-2 top-2 z-30 flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-2xl border border-white/10 bg-slate-900/85 py-1 pe-1 ps-2 text-white shadow-lg backdrop-blur-sm"
              : night
                /* العربية تبدأ من أعلى اليمين، فالزرّ في الأسفل كي لا يغطّي أوّل الجملة */
                ? `bz-nb-fs${isFs ? " bz-nb-fs-on" : ""}`
                : "absolute start-2 top-2 z-30"
          }
        >
          <button
            onClick={toggleFs}
            title={
              isFs
                ? "خروج من ملء الشاشة"
                : canLock
                  ? "ملء الشاشة — وعلى الهاتف يُدار اللوح أفقياً ليكبر"
                  : "ملء الشاشة (أدر هاتفك بنفسك ليكبر اللوح)"
            }
            aria-label={isFs ? "خروج من ملء الشاشة" : "ملء الشاشة"}
            className={
              showHint
                ? "flex min-w-0 items-center gap-1.5 rounded-xl px-1 py-0.5 text-start transition active:scale-[0.98]"
                : "grid h-9 w-9 place-items-center rounded-full bg-slate-900/55 text-white backdrop-blur-sm transition hover:bg-slate-900/75 active:scale-95"
            }
          >
            <Icon name={isFs ? "collapse" : "expand"} size={15} className="shrink-0" />
            {/* النصّ لا يُقطع بنقاط على أيّ عرض: يلتفّ سطرين على أضيق
                هاتف ويبقى سطراً واحداً حيث يتّسع. `text-balance` توزّع
                السطرين بالتساوي فلا تبقى كلمة وحدها في سطر. */}
            {showHint && (
              <span className="min-w-0 whitespace-normal text-balance text-[11.5px] font-extrabold leading-[1.35] min-[380px]:text-[12px] min-[430px]:text-[12.5px]">
                أدر هاتفك أفقياً لترى السبورة أكبر
              </span>
            )}
          </button>

          {showHint && (
            <button
              /* `stopPropagation` ضروريّة: بلاها تصعد النقرة إلى جسم
                 الفقاعة فتُملأ الشاشة في اللحظة التي أراد التلميذ فيها
                 إخفاء التنبيه وحده. */
              onClick={(e) => { e.stopPropagation(); dismissHint(); }}
              aria-label="إخفاء التنبيه"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/65 transition hover:bg-white/15 hover:text-white active:scale-95"
            >
              <Icon name="close" size={12} />
            </button>
          )}
        </div>

        {/* إرشاد التدوير داخل ملء الشاشة — حيث لا يملك النظام قفل اتجاه
            (iPhone) فلا نعِد بما لا نقدر عليه. ويُكتم إن كان تنبيه
            التلميذ ظاهراً: رسالتان بالمعنى نفسه على شاشة واحدة تُقرأ
            خللاً لا تأكيداً. */}
        {isFs && portrait && (!canLock || document.documentElement.dataset.app === "1") && !showHint && (
          <div className="bz-turnhint pointer-events-none absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-slate-900/80 px-4 py-2 text-[14px] font-extrabold text-white backdrop-blur-sm">
            <Icon name="expand" size={12} />
            أدر هاتفك أفقياً ليكبر اللوح
          </div>
        )}

        {/* شارة التكبير — تظهر عند التكبير وحده، وتُعيد اللوح بنقرة */}
        {night && zoomed && !editor && !selectedId && multiCount === 0 && !(canDraw && tool === "text") && (
          <button
            type="button"
            className="bz-nb-map"
            aria-label="خريطة السبورة: اسحب لتتنقّل"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); mapGo(e); }}
            onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") mapGo(e); }}
          >
            <canvas ref={mapRef} width={208} height={117} />
            <i
              aria-hidden="true"
              style={(() => {
                const b = boardRef.current, w = wrapRef.current;
                if (!b || !w) return undefined;
                const W = b.clientWidth * view.k, H = b.clientHeight * view.k;
                const l = ((W - w.clientWidth) / 2 - view.tx) / W, t = ((H - w.clientHeight) / 2 - view.ty) / H;
                const cl = (n: number) => Math.min(1, Math.max(0, n));
                return {
                  left: `${cl(l) * 100}%`, top: `${cl(t) * 100}%`,
                  width: `${Math.min(1, w.clientWidth / W) * 100}%`, height: `${Math.min(1, w.clientHeight / H) * 100}%`,
                };
              })()}
            />
          </button>
        )}
        {night && rewinding && (
          <RewindBar v={rewinding} onToggle={toggleRewind} onSeek={seekRewind} onSpeed={speedRewind} onLive={stopRewind} />
        )}
        {!night && (view.k > 1.02 || view.tx !== 0 || view.ty !== 0) && (
          <button
            onClick={() => setView({ k: 1, tx: 0, ty: 0 })}
            className="absolute end-3 top-3 z-20 flex min-h-9 items-center gap-1.5 rounded-full bg-slate-900/80 px-3 text-[11.5px] font-extrabold text-white backdrop-blur-sm transition active:scale-95"
          >
            {Math.round(view.k * 100)}٪ — ملء اللوح
          </button>
        )}

        {/* اللوح — نسبة ثابتة، موسّط، وما حوله هامش محايد بدل تمطيط المحتوى */}
        <div
          ref={boardRef}
          className={night ? "bz-board bz-nb-board relative shrink-0 overflow-hidden" : "bz-board relative shrink-0 overflow-hidden rounded-xl bg-white"}
          style={{
            transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.k})`,
            transformOrigin: "center center",
            transition: view.k === 1 && view.tx === 0 && view.ty === 0 ? "transform .22s cubic-bezier(.22,1,.36,1)" : "none",
            boxShadow: night
              ? undefined
              : "0 0 0 1px rgba(19,23,34,.07), 0 1px 3px rgba(19,23,34,.05), 0 12px 32px -8px rgba(19,23,34,.14)",
            ...(night ? (grid ? { backgroundImage: NIGHT.grid, backgroundSize: `${100 / 32}% ${100 / 18}%` } : {}) : grid
              ? {
                  backgroundImage:
                    "linear-gradient(#e9ecf2 1px, transparent 1px), linear-gradient(90deg, #e9ecf2 1px, transparent 1px)",
                  backgroundSize: "24px 24px",
                }
              : {}),
          }}
        >
          <canvas ref={mainRef} className="pointer-events-none absolute inset-0" />
          <canvas ref={liveRef} className="pointer-events-none absolute inset-0" />
        {/* ══ الشريط السياقي ══
            كان شريط تحديد في أعلى اللوح يحمل زرّ «إجراءات» يفتح درجاً.
            صار شريط إجراءات حقيقياً فوق الرصيف مباشرة: الإجراء الأشيع
            (الحفظ كبطاقة) صار ضغطة واحدة بدل ضغطتين، وموضعه قرب الإبهام
            لا في أبعد نقطة عنه. */}
        {/* شريط سياقي للتحديد بالإطار — إجراءات تُطبَّق على المجموعة كلّها */}
        {multiCount > 0 && !editor && overBoard(
          <ContextBar label={isKitGroup() ? "رسم جاهز" : `${multiCount} عنصراً محدَّداً`} onClose={() => { clearMulti(); fullRedraw(); }}>
            {canDraw && (
              <>
                <ContextButton icon="target" label="مهم" tone="red" onClick={() => markMulti("important")} />
                <ContextButton icon="star" label="للحفظ" tone="amber" onClick={() => markMulti("memorize")} />
                {!isKitGroup() && (
                  <ContextButton
                    icon="sigma"
                    label={mathBusy ? "..." : "معادلة"}
                    tone="primary"
                    disabled={mathBusy}
                    onClick={mathWrite}
                  />
                )}
                <ContextButton icon="trash" label="حذف" tone="red" onClick={deleteMulti} />
              </>
            )}
          </ContextBar>
        )}

        {selectedId && !(night && editor) && (() => {
          const shape = shapes.current.find((x) => x.id === selectedId);
          if (!shape) return null;
          const tag = marks[selectedId]?.tag ?? null;
          return overBoard(
            <ContextBar
              label={describeShape(shape)}
              onClose={() => { setSelectedId(null); selectedRef.current = null; scheduleRedraw(); }}
            >
              <ContextButton
                icon="star"
                label={savedIds.has(selectedId) ? "محفوظة" : "بطاقة"}
                tone="amber"
                disabled={savedIds.has(selectedId)}
                onClick={() => captureCard(shape)}
              />
              {canDraw && !(night && shape.kind === "table") && (
                <ContextButton
                  icon="target"
                  label={tag ? tagInfo(tag).label : "علّم"}
                  tone={tag ? "red" : "default"}
                  onClick={() => setActionsOpen(true)}
                />
              )}
              {/* كان يفتح درج «علّم» نفسه — زرّان بفعل واحد. الآن يسأل فعلاً.
                  ويُعطَّل على الرسم الخالص لأنّ الخبّاشة تحتاج نصّاً. */}
              {canDraw && (shape.kind === "note" || shape.kind === "text" || shape.kind === "table") && (
                /* لم تكن هناك أيّ طريقة لتعديل نصّ كُتب — يُحذف ويُكتب
                   من جديد. الآن يُفتح المحرّر نفسه على النصّ الحالي،
                   وعند التثبيت نُحدّث العنصر مكانه بدل إنشاء آخر. */
                <ContextButton
                  icon="pen"
                  label="تعديل"
                  tone="primary"
                  onClick={() => editText(shape)}
                />
              )}
              {night && canDraw && shape.kind === "table" && (
                <ContextButton named icon="table" label="المقاسات" tone="primary" onClick={() => { if (!sizing) window.setTimeout(() => reveal(boundsOf(shape)), 60); setSizing(!sizing); }} />
              )}
              <ContextButton
                icon="ai"
                label="اسأل"
                disabled={!plainOf(shape)?.trim()}
                onClick={() => {
                  const t = plainOf(shape)?.trim();
                  if (t) router.push(`/aibot?q=${encodeURIComponent(`اشرح لي هذا: ${t}`)}`);
                }}
              />
              {canDraw && (
                <ContextButton
                  icon="copy"
                  label="تكرار"
                  onClick={() => duplicateShape(shape)}
                />
              )}
              {canDraw && (
                <ContextButton
                  icon="trash"
                  label="حذف"
                  tone="red"
                  onClick={() => deleteShape(selectedId)}
                />
              )}
              <ContextButton icon="more" label="المزيد" onClick={() => setActionsOpen(true)} />
            </ContextBar>
          );
        })()}

        {night && canDraw && tool === "text" && !editor && overBoard(<p className="bz-ty-hint">اضغط حيث تريد أن تكتب</p>)}

        {night && wiped && overBoard(
          <div className="bz-wiped" role="status">
            <span>{wiped.all ? "نُظّفت السبورة كاملة" : "نُظّف هذا اللوح"}</span>
            <button type="button" onClick={undo}>تراجع</button>
          </div>
        )}

        {/* تنبيه العلامة — يظهر ويختفي دون مقاطعة */}
        {toast && (
          <div
            className="bz-radial-in pointer-events-none absolute left-1/2 top-3 z-30 flex max-w-[80%] -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-2 shadow-glass"
            style={{ background: `${tagInfo(toast.tag).color}1f`, border: `1px solid ${tagInfo(toast.tag).color}55` }}
          >
            <Icon name={tagInfo(toast.tag).icon} size={14} style={{ color: tagInfo(toast.tag).color }} />
            <span className="truncate text-[11px] font-bold" style={{ color: tagInfo(toast.tag).color }}>
              {tagInfo(toast.tag).label}
              {toast.text ? " — حُفظت في بطاقاتك" : ""}
            </span>
          </div>
        )}

        <ShapeActionsSheet
          open={actionsOpen}
          onClose={() => setActionsOpen(false)}
          shape={(() => { const s = shapes.current.find((x) => x.id === selectedId); return s ? { ...s, text: plainOf(s) } : null; })()}
          uid={user?.uid ?? ""}
          roomName={roomName}
          subject={subject}
          canDelete={canDraw}
          canMark={canDraw}
          currentTag={selectedId ? marks[selectedId]?.tag ?? null : null}
          onMark={(tag) => {
            if (!selectedId) return;
            const sh = shapes.current.find((x) => x.id === selectedId);
            if (tag === null) clearMark(roomId, activePage, selectedId);
            else setMark(roomId, activePage, selectedId, tag, plainOf(sh));
          }}
          onDelete={() => {
            if (!selectedId) return;
            remove(ref(rtdb, `${strokesPath}/${selectedId}`));
            setSelectedId(null);
            selectedRef.current = null;
            scheduleRedraw();
          }}
        />

        <canvas
          ref={previewRef}
          className={`absolute inset-0 ${canDraw || selecting ? "touch-none" : "pointer-events-none"}`}
          onPointerDown={canDraw || selecting ? onPointerDown : undefined}
          onPointerMove={canDraw || selecting ? onPointerMove : undefined}
          onPointerUp={canDraw || selecting ? (e) => { onPointerUp(e); onTap(); } : undefined}
          onMouseDown={(e) => { if (night && edRef.current) e.preventDefault(); }}
          onPointerLeave={canDraw || selecting ? (e) => { onPointerUp(e); if (toolRef.current === "eraser" && !drawing.current) ring(null); } : undefined}
          onPointerCancel={canDraw || selecting ? onPointerUp : undefined}
          onContextMenu={canDraw || selecting ? onContextMenu : undefined}
          onDoubleClick={onDoubleClick}
        />

        {/* ── محرّر النصّ في مكانه على اللوح ──
            موضعه بالنِّسَب (%) لا بالبكسل: اللوح يتغيّر حجمه مع النافذة،
            والنسبة تُبقي الحقل مثبّتاً على النقطة نفسها من اللوح. */}
        {editor && canDraw && night && !docked && (
          <textarea
            ref={editorArea}
            value={editor.value}
            onChange={(e) => change(e.target.value)}
            onKeyDown={typingKey}
            onBlur={leaveTyping}
            dir={typingDir}
            aria-label={typingTitle}
            placeholder={editor.cell ? "" : editor.note ? "اكتب البطاقة" : "اكتب هنا"}
            className="bz-ty-inline"
            style={inlineStyle(editor)}
          />
        )}

        {editor && canDraw && !night && editor.note && (
          /* البطاقة تُحرَّر **بشكلها النهائي**: نفس العرض ونفس اللون ونفس
             اللفّ. كان يُستعمل حقل سطر واحد، فالنصّ الطويل يخرج من إطار
             البطاقة أثناء الكتابة ثم ينضغط داخلها بعد التثبيت — فما ترى
             ليس ما تحصل عليه. */
          <textarea
            ref={editorArea}
            value={editor.value}
            onChange={(e) => setEditor({ ...editor, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                const v = editor.value.trim();
                if (v) commitTyped(v, editor);
                setEditor(null);
              } else if (e.key === "Escape") {
                setEditor(null);
              }
              e.stopPropagation();
            }}
            onBlur={() => {
              if (!document.hasFocus()) return; // انتقل إلى نافذة أخرى وسيعود
              const v = editor.value.trim();
              if (v) commitTyped(v, editor);
              setEditor(null);
            }}
            dir="auto"
            rows={3}
            placeholder="اكتب… ثم Enter"
            className="absolute z-30 resize-none overflow-hidden rounded-md border p-2 font-bold leading-snug outline-none"
            style={{
              // يُرسم من نقطته يساراً، فنطابق ذلك بالضبط
              left: `calc(${editor.x * 100}% - 190px)`,
              top: `${editor.y * 100}%`,
              width: 190,
              minHeight: 64,
              background: (NOTE_COLORS[noteColor] ?? NOTE_COLORS[0]).bg,
              borderColor: (NOTE_COLORS[noteColor] ?? NOTE_COLORS[0]).ink,
              color: (NOTE_COLORS[noteColor] ?? NOTE_COLORS[0]).ink,
              fontSize: `${Math.max(11, textSize * 7)}px`,
              boxShadow: "0 2px 8px rgba(19,23,34,.14)",
            }}
          />
        )}

        {editor && canDraw && !night && !editor.note && (
          <input
            ref={editorInput}
            value={editor.value}
            onChange={(e) => setEditor({ ...editor, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const v = editor.value.trim();
                if (v) commitTyped(v, editor);
                setEditor(null);
              } else if (e.key === "Escape") {
                setEditor(null);
              }
              e.stopPropagation();
            }}
            onBlur={() => {
              if (!document.hasFocus()) return; // انتقل إلى نافذة أخرى وسيعود
              const v = editor.value.trim();
              if (v) commitTyped(v, editor);
              setEditor(null);
            }}
            dir={!night ? "auto" : !editor.value || ARABIC_START.test(editor.value) ? "rtl" : "ltr"}
            size={night ? Math.max(12, editor.value.length + 3) : undefined}
            placeholder={night ? "اكتب هنا" : "اكتب ثم Enter"}
            enterKeyHint="done"
            className={`absolute z-30 rounded-md border-2 bg-white/95 px-1.5 py-0.5 font-bold outline-none ${night ? "bz-typing" : "min-w-[120px]"}`}
            style={{
              ...(night ? editorPlace(editor) : { left: `${editor.x * 100}%`, maxWidth: `calc(100% - ${editor.x * 100}% - 8px)` }),
              top: `${editor.y * 100}%`,
              borderColor: "var(--bz-blue)",
              color: colorRef.current,
              ...(night ? { fontFamily: CHALK_FONT } : {}),
              fontSize: night
                ? `${(textSize * 8 * (boardRef.current?.clientWidth ?? BOARD_REF_W)) / BOARD_REF_W}px`
                : `${textSize * 8}px`,
              lineHeight: 1.2,
            }}
          />
        )}
        </div>

        {/* لوحة الرموز الرياضية — سياقية، تظهر فوق الكونسول عند الطلب */}
        {symbolsOpen && canDraw && (
          <div
            className="bz-nb-low pointer-events-auto absolute bottom-[64px] left-1/2 z-20 flex max-w-[calc(100%-20px)]
              -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-xl border p-1.5"
            style={{
              background: "rgba(255,255,255,.98)",
              borderColor: "var(--bz-line-2)",
              boxShadow: "0 10px 28px rgba(19,23,34,.14)",
            }}
          >
            {/* تبويبات المواد — تُظهر رموز المادّة الحالية فقط */}
            <div className="mb-1 flex w-full shrink-0 items-center gap-1 border-b border-[var(--bz-line)] pb-1">
              {FORMULA_GROUPS.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setFormulaGroupId(g.id)}
                  aria-pressed={formulaGroupId === g.id}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                    formulaGroupId === g.id
                      ? "bg-[var(--bz-blue-050)] text-[var(--bz-blue-700)]"
                      : "text-[var(--bz-ink-3)] hover:bg-[var(--bz-canvas)]"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="bz-noscroll flex max-h-[104px] w-full flex-wrap items-center justify-center gap-1 overflow-y-auto">
              {formulaGroup(formulaGroupId).symbols.map((sym) => (
                <button
                  key={sym}
                  onClick={() => setStamp((cur) => (cur === sym ? null : sym))}
                  title={`ختم الرمز ${sym}`}
                  className={`grid h-7 min-w-7 place-items-center rounded-md px-1.5 text-sm font-bold transition ${
                    stamp === sym ? "text-white" : "hover:bg-[var(--bz-blue-050)]"
                  }`}
                  style={stamp === sym ? { background: "var(--bz-blue)" } : { color: "var(--bz-ink)" }}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* تحوّل شكل — شارة تراجع لثانيتين: الذكاء الذي لا يمكن رفضه إزعاج */}
        {snapUndo && (
          <div
            className="bz-nb-low pointer-events-auto absolute bottom-[64px] left-1/2 z-30 flex -translate-x-1/2
              items-center gap-2 rounded-full border py-1 pe-1 ps-3 text-[11px] font-semibold shadow-lg"
            style={{
              background: "rgba(255,255,255,.98)",
              borderColor: "var(--bz-line-2)",
              color: "var(--bz-ink-2)",
            }}
          >
            <Icon name="check" size={13} style={{ color: "var(--bz-green)" }} />
            حُوّلت إلى {snapUndo.label}
            <button
              onClick={undoSnap}
              className="rounded-full px-2.5 py-1 text-[11px] font-bold text-white transition active:scale-95"
              style={{ background: "var(--bz-blue)" }}
            >
              تراجع
            </button>
          </div>
        )}

        {/* ══ متابعة الأستاذ ══
            «إذا الأستاذ انتقل، التلميذ ينتقل معه — لكن يمكنه إيقاف ذلك».
            كان الإيقاف **ضمنياً** فقط: يحدث حين يتصفّح التلميذ صفحة أخرى،
            ولا مؤشّر يقول له إنّه متابع أصلاً. صار مفتاحاً صريحاً يعرض
            الحالة دائماً، فيعرف التلميذ لماذا تقفز الصفحة تحته. */}
        {!canDraw && (!night || (pageCount > 1 && !rewinding && !following)) && (
          <button
            onClick={() => {
              if (following) { setFollowing(false); return; }
              setFollowing(true);
              setActivePage(teacherPage);
            }}
            aria-pressed={following}
            title={following ? "أنت تتابع صفحة الأستاذ — اضغط للتصفّح بحرّية" : "عُد إلى صفحة الأستاذ وتابعه"}
            /* 🐛 كان `bottom-[64px]` — رقماً مخمَّناً لارتفاع الكونسول.
               والكونسول لا ارتفاع ثابت له: يلتفّ عند الضيق، ويكبر مع
               خطّ النظام. فكانت البطاقة تعوم فوقه أو تركبه بحسب
               الجهاز. الآن تقرأ ارتفاعه **مقيساً** كما ينشره هو. */
            className="pointer-events-auto absolute left-1/2 z-20 flex -translate-x-1/2
              items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold shadow-lg
              transition active:scale-95"
            style={{
              bottom: night ? "0.6rem" : "calc(0.75rem + var(--bz-console-h, 48px) + 8px)",
              ...(following
                ? { background: "var(--bz-surface, #fff)", borderColor: "var(--bz-line)", color: "var(--bz-ink-2)" }
                : { background: "var(--bz-blue)", borderColor: "var(--bz-blue)", color: "#fff" }),
            }}
          >
            <Icon name={following ? "eye" : "target"} size={12} />
            {following
              ? `تتابع الأستاذ (${teacherPage + 1})`
              : `عُد إلى صفحة الأستاذ (${teacherPage + 1})`}
          </button>
        )}

        {/* ══ الكونسول: شريط واحد يستبدل الشريطين العلويين وشريط الصفحات ══ */}
        {!night && <FloatingConsole>
          {/* المراحل — ثابتة */}
          <ConsoleZone>
            <ConsoleButton
              icon="chevRight" label="الصفحة السابقة"
              disabled={activePage === 0} onClick={() => gotoPage(activePage - 1)}
            />
            <StageIndicator count={pageCount} current={activePage} onSelect={gotoPage} />
            <ConsoleButton
              icon="chevLeft" label="الصفحة التالية"
              disabled={activePage >= pageCount - 1} onClick={() => gotoPage(activePage + 1)}
            />
            {canDraw && <ConsoleButton icon="plus" label="إضافة صفحة" onClick={addPage} />}
          </ConsoleZone>

          {/* الأدوات — تتبدّل بالسياق */}
          {canDraw && (
            <>
              <ConsoleDivider />
              <ConsoleZone scroll>
                {TOOLS.map((t) => (
                  <ConsoleButton
                    key={t.id} icon={TOOL_ICON[t.id]} label={t.label}
                    active={tool === t.id && !stamp} onClick={() => pickTool(t.id)}
                  />
                ))}
                <ConsoleButton
                  icon="sigma" label="رموز رياضية"
                  active={symbolsOpen} onClick={() => setSymbolsOpen((o) => !o)}
                />
                <ConsoleButton
                  icon="shapes"
                  label={smartShapes ? "تحويل الأشكال: مفعّل" : "تحويل الأشكال: معطّل — رسم حرّ"}
                  active={smartShapes}
                  onClick={() => setSmartShapes((v) => !v)}
                />
                <ConsoleDivider />
                {COLORS.map((c) => (
                  <ConsoleSwatch
                    key={c} color={c} label="لون القلم" active={color === c}
                    onClick={() => { setColor(c); if (tool === "eraser") pickTool("pen"); }}
                  />
                ))}
                <ConsoleDivider />

                {/* ألوان البطاقة اللاصقة — كل لون معنى لا زينة */}
                {tool === "note" &&
                  NOTE_COLORS.map((c, i) => (
                    <button
                      key={c.bg}
                      onClick={() => setNoteColor(i)}
                      title={`بطاقة: ${c.label}`}
                      aria-label={`بطاقة: ${c.label}`}
                      aria-pressed={noteColor === i}
                      className="grid h-[30px] w-[26px] shrink-0 place-items-center rounded-lg transition hover:bg-[var(--bz-blue-050)]"
                    >
                      <span
                        className="block h-[18px] w-[18px] rounded-[5px]"
                        style={{
                          background: c.bg,
                          boxShadow:
                            noteColor === i
                              ? `0 0 0 2px var(--bz-blue)`
                              : `inset 0 0 0 1px ${c.ink}33`,
                        }}
                      />
                    </button>
                  ))}

                {/* مقاس النصّ — يحلّ محلّ سماكة القلم حين تكون أداة
                    النصّ نشطة، فلا يزدحم الرصيف بمجموعتين معاً. */}
                {tool === "text"
                  ? TEXT_SIZES.map((ts, i) => (
                      <button
                        key={ts}
                        onClick={() => setTextSize(ts)}
                        title={`مقاس النصّ: ${TEXT_SIZE_LABEL[i]}`}
                        aria-label={`مقاس النصّ: ${TEXT_SIZE_LABEL[i]}`}
                        aria-pressed={textSize === ts}
                        className={`grid h-[30px] min-w-[30px] shrink-0 place-items-center rounded-lg px-1 font-bold transition ${
                          textSize === ts
                            ? "bg-[var(--bz-blue)] text-white"
                            : "text-[var(--bz-ink-2)] hover:bg-[var(--bz-blue-050)]"
                        }`}
                        style={{ fontSize: 9 + i * 2.5 }}
                      >
                        أ
                      </button>
                    ))
                  : SIZES.map((sz) => (
                  <button
                    key={sz} onClick={() => setSize(sz)} title={`سماكة ${sz}`} aria-label={`سماكة ${sz}`}
                    className="grid h-[30px] w-[26px] shrink-0 place-items-center rounded-lg transition
                      hover:bg-[var(--bz-blue-050)]"
                  >
                    <span
                      className="block rounded-full"
                      style={{
                        width: sz + 6, height: sz + 2,
                        background: size === sz ? "var(--bz-blue)" : "var(--bz-ink-3)",
                      }}
                    />
                  </button>
                  ))}
              </ConsoleZone>
            </>
          )}

          {/* اللوح — ثابتة */}
          <ConsoleDivider />
          <ConsoleZone>
            <ConsoleButton icon="grid" label="شبكة" active={grid} onClick={() => setGrid((g) => !g)} />
            {canDraw && (
              <>
                <ConsoleButton icon="undo" label="تراجع" onClick={undo} />
                <ConsoleButton icon="redo" label="إعادة" onClick={redo} />
                <ConsoleButton icon="trash" label="مسح اللوح" onClick={clearAll} />
              </>
            )}
          </ConsoleZone>

          {/* منطقة الغرفة — تُملأ من صفحة الغرفة إن وُجدت */}
          {consoleExtras ? (
            <>
              <ConsoleDivider />
              <ConsoleZone scroll>{consoleExtras}</ConsoleZone>
            </>
          ) : null}
        </FloatingConsole>}
      </div>
      {night && canDraw && editor && (
        <TypingBar
          kind={editor.cell ? "cell" : editor.note ? "note" : "text"}
          title={typingTitle}
          area={docked ? { ref: editorArea, value: editor.value, placeholder: typingTitle, dir: typingDir, onChange: change, onKeyDown: typingKey, onBlur: leaveTyping } : undefined}
          onDone={finish}
          onSize={resizeTyped}
          colors={!editor.cell && !editor.note ? { value: "", now: editor.color ?? color, list: [COLORS[0], COLORS[4], COLORS[2], COLORS[1]], pick: (c) => { if (!editor.editId) setColor(c); edit({ ...editor, color: c }); } } : undefined}
          cards={editor.note ? { now: editor.card ?? 0, list: NOTE_COLORS, pick: (i) => { setNoteColor(i); edit({ ...editor, card: i }); } } : undefined}
          cell={cellData && editor.cell ? {
            onPrev: editor.cell.r + editor.cell.c > 0 ? () => stepCell(-1) : undefined,
            onNext: () => stepCell(1),
            onRow: cellData.r.length < MAX_ROWS ? addRow : undefined,
            onCol: cellData.w.length < MAX_COLS ? addCol : undefined,
            delRow: cellData.r.length > 1 ? dropRow : undefined,
            delCol: cellData.w.length > 1 ? dropCol : undefined,
          } : undefined}
        />
      )}
      {night && canDraw && !editor && tableSizing && <TableBar onFit={fit} onText={typeSize} onUndo={undo} onDone={() => setSizing(false)} />}
      {night && canDraw && !editor && !tableSizing && (
        <ChalkTray
          tool={stamp ? null : tool}
          onTool={(t) => (t === "note" ? newCard() : pickTool(t))}
          colors={COLORS}
          color={color}
          onColor={(c) => { setColor(c); if (tool === "eraser" || tool === "select") pickTool("pen"); }}
          size={size}
          sizes={SIZES}
          onSize={setSize}
          textSizes={NIGHT_TEXT}
          textSize={textSize}
          onTextSize={setTextSize}
          symbolsOpen={symbolsOpen}
          onSymbols={() => setSymbolsOpen((o) => !o)}
          smart={smartShapes}
          onSmart={() => setSmartShapes((v) => !v)}
          grid={grid}
          onGrid={() => setGrid((g) => !g)}
          onUndo={undo}
          onRedo={redo}
          canUndo={canUndo || !!wiped}
          canRedo={redoN > 0}
          onClear={canClear ? (all) => void wipe(all) : undefined}
          page={activePage}
          pages={pageCount}
          onPage={gotoPage}
          onAddPage={addPage}
          kitOpen={kitOpen}
          onToggleKit={onToggleKit}
          quick={quick}
          zoomed={zoomed}
          onZoom={() => (zoomed ? setView({ k: 1, tx: 0, ty: 0 }) : fitTall())}
          tall={tallW > 0 || (isPhone && portrait)}
        />
      )}

    </div>
  );
}

