"use client";

import "./qism.css";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
import { useMediaQuery } from "@/lib/use-media";
import { enterFullscreen, exitFullscreen, useFullscreenState, canHideBrowserChrome } from "@/lib/fullscreen";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { bzConfirm, bzPrompt } from "@/components/ui/confirm";
import { toast } from "@/components/ui/toast";
import dynamic from "next/dynamic";
import { subjectName } from "@/lib/constants";
import { sellPath } from "@/features/paid/item-link";
import { ChatPanel } from "@/features/chat/chat-panel";
import { RoomVoiceBar } from "@/features/voice/room-voice-bar";
import { useScreen } from "@/features/voice/screen-store";
import { useSpeaking } from "@/features/voice/speaking-store";
import { createAccessCode } from "@/features/paid/paid-access";
import { RoomStage } from "@/features/rooms/room-stage";
import { PeopleList } from "@/features/rooms/qism/people-list";
import { RoomActivityToasts } from "@/features/rooms/room-activity-toasts";
import { COPY_EVENT, CopyPage, type CopiedPage } from "@/features/rooms/copy-page";
import { RoomFiles } from "@/features/rooms/room-files";
import { RoomNotes } from "@/features/rooms/room-notes";
import { InviteSheet } from "@/features/rooms/invite-sheet";
import { CreateChallengeSheet, StudentChallengeLayer, TeacherChallengePanel, useChallenge } from "@/features/rooms/room-challenge";
import { ExamStage } from "@/features/rooms/exam-sim/exam-stage";
import { ExamSetupSheet } from "@/features/rooms/exam-sim/exam-setup-sheet";
import { ExamGradingSheet } from "@/features/rooms/exam-sim/exam-papers";
import { isExamPaused, listenPapers, pauseExam, resumeExam } from "@/features/rooms/exam-sim/exam-session";
import { RateTeacherSheet } from "@/features/community/teacher-rating-ui";
import { ContentRatingSheet } from "@/features/community/content-rating";
import { AskPanel, QuestionCard, QuestionsPanel, questionShapes, useMyQuestions } from "@/features/rooms/qism/questions";
import {
  type OwnerStatus, type Room, demoteMod, givePen, kickUser, promoteToMod, setOwnerStatus, setRoomVisibility,
} from "@/features/rooms/rooms";
import type { BoardApi, KitShape } from "@/features/whiteboard/night";
import { Glyph, type GlyphName } from "@/features/rooms/qism/glyph";
import { PollCard } from "@/features/rooms/qism/poll-card";
import { PollNew } from "@/features/rooms/qism/poll-new";
import { Clock, ClockSetup } from "@/features/rooms/qism/clock";
import { FocusDock } from "@/features/rooms/qism/focus-dock";
import { HandsCard } from "@/features/rooms/qism/hands-card";
import { NetLine } from "@/features/rooms/qism/net-line";
import { minutes } from "@/features/rooms/qism/minutes";
import { STEP_NAMES, chosenSteps, useMics, usePulse, useQism, type HalqaWay } from "@/features/rooms/qism/use-qism";
import { useRoomLogic } from "@/features/rooms/qism/use-room-logic";
import { useNotebook } from "@/features/rooms/qism/notebook";
import { RecBadge, Recordings, useRecorder } from "@/features/rooms/recording/recordings";
import type { SheetInfo } from "@/features/rooms/qism/sheet";
import { BoardPage, savePage } from "@/features/rooms/qism/board-page";
import { boardText, handImage } from "@/features/rooms/qism/board-text";
import { Tips, useTips } from "@/features/rooms/qism/tips";
import { BossWord, OwnerRoleTag, useOwnerIsTeacher } from "@/features/rooms/use-room-roles";
import { Guide, guideTitle } from "@/features/rooms/qism/guide";
import { Door, markInside, wasInside } from "@/features/rooms/qism/door";
import { Desks } from "@/features/rooms/qism/desks";
import { shortName } from "@/features/rooms/qism/short-name";
import { MatesRow } from "@/features/rooms/qism/mates-row";
import { SplitGrip } from "@/features/rooms/qism/split-grip";
import { Halqa, HalqaSetup, TURN_SEC } from "@/features/rooms/qism/halqa";
import { setStuck } from "@/features/rooms/use-presence";
import { Tools, type ToolGroup } from "@/features/rooms/qism/tools";
import { KitPanel } from "@/features/rooms/qism/kit-panel";
import { NowPlaying, WatchCards, WatchQueue, useWatch } from "@/features/rooms/qism/watch";
import { EquationBuilder } from "@/features/rooms/qism/equation";
import { MathView } from "@/features/rooms/qism/math-field";
import { mixed, plainToTex } from "@/features/rooms/qism/plain-math";
import { CurvePanel } from "@/features/rooms/qism/curve-panel";
import { quickFor, subjectId } from "@/features/rooms/qism/quick";
import { KITS, kitForSubject } from "@/features/rooms/qism/kits";

/* ════════════════════════════════════════════════════════════
   القسم — الشكل الجديد للغرفة

   نفس بيانات الغرفة القديمة، فيدخل إليها تطبيق أو جهاز على الشكل
   القديم في الحصّة نفسها. وما هو جديد (مسار الحصّة، المثبّت، نبض
   القسم، الجلسة) في `roomLive/{id}/qism` وحدها.
   ════════════════════════════════════════════════════════════ */

type PanelId = "class" | "chat" | "ask" | "questions" | "tools" | "files" | "notes" | "book" | "equation" | "curve" | "guide" | "halqa" | "pin" | "steps" | "poll" | "exit" | "kit" | "status" | "privacy" | "second" | "recs";

type WallId = "whiteboard" | "video" | "files" | "notes";
const WALL: Record<string, string> = { welcome: "السبورة", whiteboard: "السبورة", video: "شاشة الفيديو", files: "الملفّات", notes: "مطويّة الدرس" };
const SECONDS: { id: WallId; g: GlyphName; d: string }[] = [
  { id: "whiteboard", g: "pen", d: "تشرح عليها والمحتوى ظاهر" },
  { id: "video", g: "play", d: "يوتيوب أو Drive بجانب الشرح" },
  { id: "files", g: "file", d: "تمرين أو صورة أمام الجميع" },
  { id: "notes", g: "note", d: "نصّ الدرس يُقرأ مع الشرح" },
];

/* ما يقرؤه التلاميذ حين يغيب صاحب القسم: الجملة نفسها يراها هو قبل أن يختار */
const AWAY_SAYS = { brb: "عودة بعد قليل. القسم يبقى مفتوحاً.", busy: "انشغال قصير. اكتب سؤالك وسيصل." };

export function QismRoom({ room, user, role, access, onClassic }: {
  room: Room; user: User; role?: string; access: boolean; onClassic?: () => void;
}) {
  const router = useRouter();
  const [entered, setEntered] = useState(() => wasInside(room.id));
  if (!entered) {
    return (
      <Door
        room={room}
        name={user.displayName || "تلميذ"}
        mine={room.ownerId === user.uid}
        onBack={() => router.push("/rooms")}
        onEnter={() => { markInside(room.id); setEntered(true); }}
      />
    );
  }
  return <Inside room={room} user={user} role={role} access={access} onClassic={onClassic} />;
}

function Inside({ room, user, role, access, onClassic }: { room: Room; user: User; role?: string; access: boolean; onClassic?: () => void }) {
  const router = useRouter();
  const x = useRoomLogic({ room, user, role, access, entered: true });
  const { roomId, isOwner, isPrivileged, live, exam } = x;
  const q = useQism(roomId, isOwner, live);
  const mates = !!(q.state.mates ?? q.state.peers);
  const rec = useRecorder(user.uid, roomId, isOwner, live, (on) => q.patch({ rec: on ? Date.now() : null }), !!q.state.rec);
  /** التسجيل للأساتذة: المساحة محدودة، والقائمة تظهر لمن في القسم */
  const teacherRoom = useOwnerIsTeacher(room);
  /** السبورة مفتوحة للجميع بقرار صاحب الغرفة */
  const openBoard = !!q.state.peers && q.state.mates !== undefined;
  const boss = teacherRoom ? "الأستاذ" : "صاحب الغرفة";
  const steps = chosenSteps(q.state.steps);
  const step = Math.max(0, Math.min(q.state.step ?? 0, steps.length - 1));
  const running = !!q.state.stepAt && steps.length > 0;
  const pulse = usePulse(roomId, q.state.round ?? 0, live);
  const mics = useMics(roomId, live);
  const speaking = useSpeaking();
  const sc = useScreen();
  const challenge = useChallenge(roomId);
  const book = useNotebook(user.uid, roomId, room.name);
  const kind = mates ? "peers" : isOwner ? "host" : "guest";
  const canDraw = isPrivileged || openBoard || x.pens.has(user.uid);
  /* الهاتف: من أخذ الإذن يرى السبورة صغيرة بلا أدوات حتى يضغط «اكتب» */
  const [pen, setPen] = useState(false);
  const could = useRef<boolean | null>(null);
  useEffect(() => {
    if (!live || isOwner) return;
    if (could.current === false && canDraw) toast.success("يمكنك الكتابة على السبورة الآن");
    if (!canDraw) setPen(false);
    could.current = canDraw;
  }, [canDraw, live, isOwner]);
  const wasMod = useRef<boolean | null>(null);
  useEffect(() => {
    if (!live || isOwner) return;
    if (wasMod.current === false && x.isMod) toast.success("أنت الآن من مشرفي هذا القسم");
    wasMod.current = x.isMod;
  }, [x.isMod, live, isOwner]);
  const setMod = (uid: string) => void (x.mods.has(uid) ? demoteMod(roomId, uid) : promoteToMod(roomId, uid));
  const setPenFor = (uid: string) => void (x.pens.has(uid) ? demoteMod(roomId, uid) : givePen(roomId, uid));
  const kick = (uid: string) => {
    const name = x.members.find((m) => m.uid === uid)?.name ?? "التلميذ";
    void bzConfirm({ title: `إخراج ${name} من القسم؟`, body: "لن يستطيع العودة إلى هذا القسم بعدها.", confirmLabel: "إخراج", danger: true }).then((ok) => { if (ok) void kickUser(roomId, uid); });
  };
  const w = useWatch(roomId, user.uid, isOwner, live);
  const [picking, setPicking] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const inside = useMemo(() => new Set(x.members.map((m) => m.uid)), [x.members]);

  const wide = useMediaQuery("(min-width: 1000px)");
  const small = useMediaQuery("(max-width: 699px)");
  const roomy = useMediaQuery("(min-height: 640px)");
  const mid = useMediaQuery("(max-width: 1240px)");
  /* حاسوب قصير الشاشة: مقاعد أقلّ بأسمائها، خير من صور بلا أسماء */
  const low = useMediaQuery("(min-width: 1000px) and (max-height: 760px)");
  const flat = useMediaQuery("(max-height: 520px) and (orientation: landscape)");
  const full = useFullscreenState();
  const main = useRef<HTMLElement>(null);
  const board = useRef<BoardApi | null>(null);

  const [panel, setPanel] = useState<PanelId | null>(null);
  /* حقيبة المادّة مفتوحة من البداية حيث لا تأخذ من السبورة شيئاً: ما يبقى من العرض
     بعدها (268 + حافّتان) يسع سبورة 16:9 بارتفاع الشاشة المتاح، وحافّة الطباشير في
     سطر واحد. وإلّا تُفتح بزرّها. واختيار الأستاذ السابق يغلب في الحالتين. */
  const [kitOpen, setKitOpen] = useState(() => {
    try { const was = localStorage.getItem("bz-kit"); return canDraw && (was ? was === "1" : window.innerWidth - 314 >= Math.max(985, (window.innerHeight - 236) * 16 / 9)); } catch { return false; }
  });
  const [kitStart, setKitStart] = useState<string>();
  const [edit, setEdit] = useState<{ id: string; tex: string } | null>(null);
  const [fn, setFn] = useState<string>();
  const [rewound, setRewound] = useState(false);
  const [invite, setInvite] = useState(false);
  const [pollNew, setPollNew] = useState(false);
  const [timer, setTimer] = useState(false);
  const [chNew, setChNew] = useState(false);
  const [chPanel, setChPanel] = useState(false);
  const [exSetup, setExSetup] = useState(false);
  const [exGrade, setExGrade] = useState(false);
  const [exLeft, setExLeft] = useState(0);
  /* أوراق آخر محاكاة تبقى بعد العودة إلى القسم: طريقها من الأدوات */
  useEffect(() => { if (isOwner && !exam && panel === "tools") return listenPapers(roomId, (l) => setExLeft(l.length)); }, [isOwner, exam, panel, roomId]);
  const [rate, setRate] = useState(false);
  const [rateRoom, setRateRoom] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const tips = useTips(kind, live && q.ready && !exam && !q.state.halqa);

  /* نافذة واحدة في كلّ وقت: فتح شيء يغلق ما قبله */
  const shut = useCallback(() => { setInvite(false); setPollNew(false); setTimer(false); setChNew(false); setChPanel(false); setExSetup(false); setExGrade(false); }, []);
  const open = useCallback((p: PanelId | null) => { setPanel(p); setEdit(null); setFn(undefined); setKitStart(undefined); shut(); }, [shut]);
  /* حاسوب المتابع: الدردشة مغلقة حتى يطلبها، والسبورة أوّلاً */
  const watching = x.tool === "video" && !x.split.b && !exam;
  /* شاشتان على الهاتف: لا يبقى تحتهما مكان لدردشة تُقرأ، فتُفتح وحدها بضغطة */
  const two = !!x.split.b && x.split.b !== (x.tool === "welcome" ? "whiteboard" : x.tool);
  useEffect(() => { x.onChat(panel === "chat" || (watching && !flat) || (small && !two && !isOwner && !exam)); }, [panel, small, two, isOwner, exam, watching, flat, x.onChat]);
  useEffect(() => { if (x.startExam) { setExSetup(true); x.setStartExam(false); } }, [x.startExam, x.setStartExam]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 15_000); return () => window.clearInterval(t); }, []);
  useEffect(() => { markInside(roomId); }, [roomId, now]);

  /* ── زرّ الرجوع ──
     كان يُخرج من القسم في لمسة. الآن: يُغلق اللوحة المفتوحة، وإلّا يسأل.
     والتطبيق يسأل `__bzBack` قبل أن يغلق الشاشة (true: عولج هنا). */
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const tipsRef = useRef(tips);
  tipsRef.current = tips;
  useEffect(() => {
    const back = () => { if (tipsRef.current.i >= 0) { tipsRef.current.stop(); return; } open(panelRef.current ? null : "exit"); };
    const w = window as unknown as { __bzBack?: () => boolean };
    w.__bzBack = () => { if (panelRef.current === "exit") return false; back(); return true; };
    window.history.pushState({ bzRoom: 1 }, "");
    const pop = () => {
      if (!window.location.pathname.includes(`/rooms/${roomId}`)) return;
      window.history.pushState({ bzRoom: 1 }, "");
      back();
    };
    window.addEventListener("popstate", pop);
    return () => { delete w.__bzBack; window.removeEventListener("popstate", pop); };
  }, [roomId, open]);

  /* لوحة المفاتيح على الهاتف: نُخلي لها المكان. المهلة عند الإغلاق كي لا
     يتحرّك زرّ الإرسال من تحت الإصبع قبل أن تُحسب الضغطة. */
  const [kb, setKb] = useState(false);
  useEffect(() => {
    if (!small) { setKb(false); return; }
    let t: ReturnType<typeof setTimeout> | undefined;
    const typing = (e: EventTarget | null) => e instanceof HTMLElement && e.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="file"])') && !!e.closest(".q-under, .q-feed")
      /* والمطويّة: من يكتبها من هاتفه يحتاج الأسطر أكثر من الأزرار السفليّة */
      || e instanceof HTMLElement && e.matches(".bz-sheet[contenteditable]");
    const inn = (e: FocusEvent) => { if (typing(e.target)) { clearTimeout(t); low = tall(); setKb(true); } };
    const out = (e: FocusEvent) => { if (typing(e.target)) { clearTimeout(t); t = setTimeout(() => setKb(false), 260); } };
    /* زرّ الرجوع في أندرويد يغلق لوحة المفاتيح ويُبقي المؤشّر في الخانة: نعرف
       ذلك من عودة الارتفاع، فتعود الأدوات */
    const vv = window.visualViewport, tall = () => vv?.height ?? window.innerHeight;
    let low = tall();
    const size = () => {
      const el = document.activeElement;
      if (!typing(el)) return;
      low = Math.min(low, tall());
      if (tall() - low > 120) (el as HTMLElement).blur();
    };
    document.addEventListener("focusin", inn);
    document.addEventListener("focusout", out);
    vv?.addEventListener("resize", size);
    return () => { clearTimeout(t); document.removeEventListener("focusin", inn); document.removeEventListener("focusout", out); vv?.removeEventListener("resize", size); };
  }, [small]);

  useEffect(() => {
    document.documentElement.classList.add("bz-room-open");
    return () => document.documentElement.classList.remove("bz-room-open");
  }, []);
  /* لوحة المفاتيح على iPhone: الارتفاع الحقيقي حين تكون مفتوحة فقط */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const f = () => {
      if (vv.height < window.innerHeight * 0.75) root.style.setProperty("--q-vh", `${vv.height}px`);
      else root.style.removeProperty("--q-vh");
    };
    f();
    vv.addEventListener("resize", f);
    return () => { vv.removeEventListener("resize", f); root.style.removeProperty("--q-vh"); };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { setPanel(null); setChPanel(false); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  /* «مرحباً» لا معنى لها في القسم: السبورة على الجدار من أوّل لحظة */
  const tool = x.tool === "welcome" ? "whiteboard" : x.tool;
  const onBoard = !exam && (tool === "whiteboard" || x.split.b === "whiteboard");
  const showBoard = useCallback(() => {
    if (isOwner && x.tool !== "whiteboard" && x.split.b !== "whiteboard") x.pickTool("whiteboard");
  }, [isOwner, x]);

  const onRewind = useCallback((on: boolean) => setRewound(on), []);
  const toggleKit = useCallback(() => {
    if (!wide || full) { open(panel === "kit" ? null : "kit"); return; }
    /* لوحة أخرى مفتوحة مكانها: تعود الحقيبة بدل أن تُغلق */
    const on = panel ? true : !kitOpen;
    setKitOpen(on);
    try { localStorage.setItem("bz-kit", on ? "1" : "0"); } catch { /* وضع خاصّ */ }
    open(null);
  }, [wide, full, panel, kitOpen, open]);
  const insert = (s: KitShape[]) => {
    showBoard();
    board.current?.insert(s);
    if (!wide) open(null);
  };
  const putCard = () => {
    showBoard();
    board.current?.card();
    if (!wide) open(null);
  };
  /* الزرّان الظاهران في حافّة الطباشير، حسب المادّة */
  const subj = subjectId(room.subject);
  const quick = quickFor(subj).map((k) => ({
    ...k, on: panel === (k.id === "eq" ? "equation" : k.id),
    run: () => {
      const p: PanelId | null = k.id === "eq" ? "equation" : k.id === "curve" ? "curve" : null;
      if (p) { open(panel === p ? null : p); return; }
      const item = KITS[kitForSubject(subj)].items.find((i) => i.id === k.id);
      if (!item) return;
      if (!item.fields) { if (panel) open(null); const s = item.build({}); if (s) insert(s); return; }
      open("kit"); setKitStart(k.id);
    },
  }));
  const editMath = useCallback((id: string, tex: string) => { open("equation"); setEdit({ id, tex }); }, [open]);
  const asked = useMyQuestions(roomId, !isOwner && x.live);
  const putQuestion = (a: { text: string }) => {
    /* السبورة قد تُركَّب الآن فقط (كان الفيديو على الجدار) */
    const now = !!board.current && onBoard;
    showBoard();
    const put = (n: number) => { if (board.current) board.current.insert(questionShapes(a.text)); else if (n) window.setTimeout(() => put(n - 1), 250); };
    if (now) put(0); else window.setTimeout(() => put(12), 350);
    if (!wide) open(null);
  };
  const putMath = (t: string) => {
    showBoard();
    if (edit) { board.current?.replace(edit.id, t); open(null); return; }
    board.current?.write(t);
    if (!wide) open(null);
  };

  /* ── الجلسة ── */
  const halqa = q.state.halqa ?? null;
  const ids = x.members.map((m) => m.uid).join(",");
  const give = useCallback((uid: string) => {
    if (!halqa) return;
    if (halqa.turn && halqa.turn !== room.ownerId && halqa.turn !== uid) x.revoke(halqa.turn);
    if (uid !== room.ownerId) x.grant(uid);
    q.patch({ halqa: { ...halqa, turn: uid, turnAt: Date.now() } });
  }, [halqa, q.patch, room.ownerId, x.grant, x.revoke]);
  const next = useCallback(() => {
    const all = ids.split(",").filter(Boolean);
    if (!halqa || !all.length) return;
    give(all[(all.indexOf(halqa.turn ?? "") + 1) % all.length]);
  }, [halqa, ids, give]);
  const openHalqa = (topic: string, way: HalqaWay) => {
    const first = x.hands[0]?.uid ?? x.members.find((m) => m.uid !== room.ownerId)?.uid ?? room.ownerId;
    q.patch({ halqa: { q: topic, way, ...(way === "turn" ? { turn: first, turnAt: Date.now(), sec: TURN_SEC } : { open: x.voiceOpen }) } });
    if (way === "turn" && first !== room.ownerId) x.grant(first);
    if (way === "free") x.setVoiceOpen(true);
    open(null);
  };
  const endHalqa = () => {
    if (halqa?.turn && halqa.turn !== room.ownerId) x.revoke(halqa.turn);
    if (halqa?.way === "free" && !halqa.open) x.setVoiceOpen(false);
    q.patch({ halqa: null });
  };

  /* ── «ما فهمتش هنا» بالاسم ──
     التلميذ يطفئها بـ«فهمت». والأستاذ يُخفيها عنده بعد إعادة الشرح، فإن
     ضغطها التلميذ من جديد ظهرت من جديد. */
  const [cleared, setCleared] = useState<Record<string, number>>({});
  const stuck = x.members.filter((m) => m.stuck && m.uid !== room.ownerId && cleared[m.uid] !== m.stuck).sort((a, b) => a.stuck! - b.stuck!);
  const stuckMine = x.members.some((m) => m.uid === user.uid && m.stuck);
  const pressStuck = () => {
    setStuck(roomId, user.uid, !stuckMine)
      .then(() => { if (!stuckMine) toast.info(`ظهر اسمك عند ${boss}. اضغط «فهمت» حين تتّضح الفكرة.`); })
      .catch(() => toast.error("لم تصل. أعد المحاولة."));
  };

  const leaveHalqa = () => { if (!halqa) return; endHalqa(); toast.info("انتهت الجلسة وعدنا إلى السبورة."); };

  /* ── الميكروفون ── */
  const canTalk = isOwner || x.voiceOpen || !!mics[user.uid]?.allowed;
  const micText = !sc.toggleMic ? "نوصل الصوت…"
    : sc.micBusy ? "لحظة…"
    : sc.micOn ? (isOwner ? "القسم يسمعك" : "الجميع يسمعك")
    : canTalk ? (isOwner || x.voiceOpen ? "الميكروفون مغلق" : "لك الكلمة") : `الميكروفون بإذن ${boss}`;
  const pressMic = () => {
    if (!canTalk) { if (!x.myHand) x.toggleHand(); toast.info(`رفعنا يدك. يُفتح الميكروفون حين يعطيك ${boss} الكلمة.`); return; }
    sc.toggleMic?.();
  };
  const muteAll = () => {
    x.setVoiceOpen(false);
    for (const [uid, m] of Object.entries(mics)) if (uid !== room.ownerId && (m.allowed || m.on)) x.revoke(uid);
    toast.success("أُغلقت كلّ الميكروفونات");
  };

  const copyBoard = () => {
    const img = board.current?.isEmpty() ? null : board.current?.snapshot();
    if (!img) { toast.info("السبورة فارغة الآن"); return; }
    const on = board.current?.shapes() ?? [];
    book.addPage({ img, text: boardText(on), hand: handImage(on) ?? undefined });
    toast.success("نُسخت السبورة إلى كرّاسك");
    /* يرى صفحته في الكرّاس مباشرة. على الشاشة العريضة الكرّاس ظاهر بجانبه أصلاً */
    if (panel !== "exit" && !(wide && !panel && !isOwner && !exam && !watch)) open("book");
  };
  /** ورقة الملفّ وعليها ما كتبه الأستاذ، إلى الكرّاس */
  const copyDoc = (pages: CopiedPage[], what = "الورقة") => {
    if (!pages.length) { toast.error("لا تُنسخ هذه الورقة. نزّل الملفّ بدل ذلك."); return; }
    for (const p of pages) book.addPage({ img: p.img, text: p.text ?? "", from: what === "الورقة" ? "الملفّات" : what });
    toast.success(`نُسخت ${what} إلى كرّاسك`);
  };
  const share = () => {
    /* الغرفة المدفوعة تُرسَل برابط البيع: يقرأ الزائر ما فيها وثمنها ويدفع في المكان نفسه */
    const url = `${window.location.origin}${room.isPaid ? sellPath("room", roomId) : `/rooms/${roomId}`}`;
    navigator.clipboard?.writeText(url).then(() => toast.success(room.isPaid ? "نُسخ رابط البيع" : "نُسخ رابط القسم"))
      .catch(() => void bzPrompt({ title: "رابط القسم", defaultValue: url, readOnly: true }));
  };
  const accessCode = async () => {
    const c = await createAccessCode({
      itemType: "room", itemId: roomId, itemTitle: room.name, price: room.price ?? 0,
      ownerId: room.ownerId, ownerName: room.ownerName, createdBy: user.uid,
    });
    void bzPrompt({ title: "كود الدخول", body: "أعطه للتلميذ بعد وصول الدفع. يصلح لتلميذ واحد.", defaultValue: c, readOnly: true });
  };
  const goFull = () => { if (full) void exitFullscreen(); else void enterFullscreen(main.current, { landscape: small && !paged }); };
  const leave = async () => { if (full) void exitFullscreen(); if (rec.on) await rec.stop(); router.push("/rooms"); };

  const cur = steps[step];
  const passed = running && q.state.stepAt ? Math.max(0, Math.floor((now - q.state.stepAt) / 60_000)) : 0;
  const rest = cur?.min && running ? cur.min - passed : null;
  const stepLine = running ? `${cur.t}${rest !== null ? (rest > 0 ? `، الوقت الباقي ${minutes(rest)}` : "، انتهى الوقت") : ""}` : "";
  const stepClock = rest !== null && <em className="q-left" data-end={rest <= 0 || undefined} title="الوقت الباقي لهذه المرحلة"><Glyph name="clock" size={15} />{rest > 0 ? minutes(rest) : "انتهى الوقت"}</em>;
  const goStep = (i: number) => {
    /* الضغط على المرحلة الجارية: وقتها ومراحلها، لا إعادة العدّ من أوّله */
    if (i === step && running) { open("steps"); return; }
    if (steps[i]?.t === "الجلسة" && !halqa) { open("halqa"); }
    toast.info(`بدأت مرحلة «${steps[i].t}»${steps[i].min ? `، ومدّتها ${minutes(steps[i].min!)}` : ""}. يراها التلاميذ معك.`);
    q.patch({ step: i, stepAt: Date.now() });
  };
  const ownerLoud = !!speaking[room.ownerId];
  const others = x.members.length;
  const unanswered = x.anon.filter((a) => !a.answered).length;
  const subject = room.subject ? subjectName(room.subject) : "";
  const copySheet = () => { if (window.dispatchEvent(new Event(COPY_EVENT, { cancelable: true }))) toast.info("لا شيء معروض لنسخه الآن"); };
  const sheetInfo: SheetInfo = { room: room.name, subject: subject || undefined, student: isOwner ? undefined : user.displayName || undefined };
  const night = !!halqa && !exam;
  /* غرفة المشاهدة: الفيديو وحده على الجدار ⇒ الدردشة وبطاقات الدعوة بجانبه */
  const watch = tool === "video" && !x.split.b && !exam && !night && !sc.active;
  /* ملء الشاشة، والهاتف النائم: السبورة تأخذ كلّ شيء، والأدوات عمود في الهامش */
  const focus = (full || flat) && !exam && !night && !watch;

  const wall = (t: "whiteboard" | "video" | "files" | "notes") => () => { leaveHalqa(); x.pickTool(t); open(null); };
  const act = (f: () => void) => () => { open(null); f(); };
  /* ما يُعرض على الجدار يُنهي الجلسة أوّلاً، وإلّا ظهر خلفها ولم يره أحد */
  const onWall = (f: () => void) => act(() => { leaveHalqa(); f(); });

  const micBtn = (
    <button
      type="button" className="q-mic" data-tour="mic" data-on={sc.micOn || undefined} data-ready={(!sc.micOn && canTalk && !isOwner && !x.voiceOpen) || undefined}
      data-off={!canTalk || undefined} disabled={!sc.toggleMic || sc.micBusy} onClick={pressMic}
      aria-label={sc.micOn ? "إغلاق الميكروفون" : canTalk ? "فتح الميكروفون" : `الميكروفون يُفتح بإذن ${boss}`}
    ><Glyph name={sc.micOn ? "mic" : "micoff"} size={26} /></button>
  );
  const pulseBox = (
    <div className="q-pulse" data-tour="pulse">
      <div><strong>هل فهم الجميع؟</strong><span>{q.state.round ? `${pulse.ok} نعم، ${pulse.no} لا` : stuck.length ? `${stuck.length} لم يفهموا` : "لم تسأل بعد"}</span></div>
      <i aria-hidden="true"><b style={{ flex: pulse.ok }} /><b className="q-no" style={{ flex: pulse.no }} />{pulse.ok + pulse.no === 0 && <b className="q-nil" style={{ flex: 1 }} />}</i>
      {q.state.round
        ? <button type="button" className="q-btn" onClick={() => { q.patch({ round: 0 }); pulse.clear(); }}>إنهاء السؤال</button>
        : <button type="button" className="q-btn" onClick={() => { pulse.clear(); q.patch({ round: Date.now() }); }}>سؤال: فهمتم؟</button>}
    </div>
  );
  /* السؤال لمن في القسم لا لمن أرسله */
  const askNow = !!q.state.round && !isOwner && !pulse.done;

  /* ── اللوحة الجانبيّة ── */
  const second = x.split.b && (exam || x.split.b !== tool) ? (x.split.b as WallId) : null;
  const sheet = tool === "files" || second === "files" ? "انسخ الورقة" : tool === "notes" || second === "notes" ? "انسخ المطويّة" : null;

  const panelTitle: Record<PanelId, string> = {
    class: others > 0 ? `الحاضرون (${others})` : "الحاضرون", chat: "الدردشة", ask: mates ? "سؤال دون اسمك" : `اسأل ${boss}`, questions: "أسئلة بلا أسماء", tools: isOwner ? "أدوات الحصّة" : "أدواتي", files: "ملفّات القسم",
    notes: "مطويّة الدرس", book: "كرّاسي", equation: edit ? "تعديل المعادلة" : "معادلة", curve: "منحنى دالّة", guide: guideTitle(kind), halqa: "الجلسة", pin: "يبقى مكتوباً", steps: "مسار الحصّة", poll: "الاستطلاع",
    exit: "الخروج من القسم", kit: "حقيبة المادّة", status: "سأغيب قليلاً", privacy: "نوع الغرفة", second: "شاشة ثانية", recs: "تسجيلات الحصّة",
  };
  const panelBody = (): ReactNode => {
    switch (panel) {
      case "chat": return <ChatPanel roomId={roomId} isOwner={isOwner} canModerate={isPrivileged} />;
      case "class": return (
        <div className="q-pad">
          <div className="q-two">
            <button type="button" className="q-btn q-soft" onClick={act(() => (isPrivileged ? setInvite(true) : share()))}><Glyph name="link" />دعوة</button>
            {isOwner && <button type="button" className="q-btn" onClick={muteAll}><Glyph name="micoff" />إيقاف كلّ الميكروفونات</button>}
          </div>
          {isOwner && (
            <>
              <label className="q-switch"><input type="checkbox" checked={x.voiceOpen} onChange={(e) => x.setVoiceOpen(e.target.checked)} /><span><strong>الكلام مفتوح للجميع</strong>كلّ واحد يفتح ميكروفونه دون إذن.</span></label>
              <label className="q-switch"><input type="checkbox" checked={openBoard} onChange={(e) => q.patch({ mates, peers: e.target.checked })} /><span><strong>الكتابة مفتوحة للجميع</strong>كلّ واحد يكتب على السبورة. لشخص واحد فقط: زرّ «القلم» بجانب اسمه.</span></label>
            </>
          )}
          <PeopleList
            members={x.members} hands={x.hands} mods={x.mods} mics={mics} ownerId={room.ownerId} myUid={user.uid} isOwner={isOwner}
            voiceOpen={x.voiceOpen} boardOpen={openBoard} onGrant={x.grant} onRevoke={x.revoke}
            pens={x.pens} onPen={setPenFor} onMod={setMod}
            onKick={isPrivileged ? kick : undefined}
          />
        </div>
      );
      case "ask": return <AskPanel mine={asked} onSent={() => open(null)} />;
      case "questions": return <QuestionsPanel roomId={roomId} questions={x.anon} onBoard={putQuestion} />;
      case "files": return <RoomFiles roomId={roomId} isOwner={isOwner} />;
      case "notes": return <RoomNotes roomId={roomId} isOwner={isOwner} canEdit={isPrivileged} roomName={room.name} />;
      case "book": return <Notebook book={book} info={sheetInfo} onCopy={copyBoard} canCopy={onBoard} />;
      case "equation": return <EquationBuilder key={edit?.id ?? "new"} subject={subj} initial={edit?.tex} onClose={() => open(null)} onPut={putMath} onCurve={(t) => { open("curve"); setFn(t); }} />;
      case "curve": return <CurvePanel key={fn ?? "f"} subject={subj} initial={fn} onInsert={insert} />;
      case "kit": return <KitPanel key={kitStart ?? "kit"} subject={subj} start={kitStart} onInsert={insert} onEquation={() => open("equation")} onCurve={() => open("curve")} onCard={putCard} onClose={() => open(null)} />;
      case "guide": return <Guide kind={kind} onTips={() => { open(null); tips.start(); }} />;
      case "halqa": return <HalqaSetup onOpen={openHalqa} />;
      case "pin": return <PinForm value={q.state.pinned ?? ""} onSave={(t) => { q.patch({ pinned: t }); open(null); }} />;
      case "steps": return <StepsForm steps={steps} onClear={steps.length ? () => { q.patch({ steps: null, step: 0, stepAt: 0 }); open(null); } : undefined} onStop={running ? () => { q.patch({ stepAt: 0 }); open(null); } : undefined} onSave={(s) => { q.patch({ steps: s, step: Math.min(step, s.length - 1) }); open(null); }} />;
      case "poll": return x.poll ? <PollCard key={x.poll.createdAt} inPanel roomId={roomId} poll={x.poll} isOwner={isOwner} myUid={user.uid} present={askable} /> : null;
      case "second": return (
        <Tools groups={[
          !!second && { t: `معاً الآن: ${exam ? "الامتحان" : WALL[tool]} و${WALL[second]}`, items: [
            !exam && { g: "swap" as GlyphName, t: "تبديل المكانين", d: "كلّ واحدة مكان الأخرى", run: act(x.swapPanes) },
            { g: "rect" as GlyphName, t: exam ? "الامتحان وحده" : `${WALL[tool]} وحدها`, d: "إغلاق الشاشة الثانية", run: act(x.closeSecond) },
            !exam && { g: "rect" as GlyphName, t: `${WALL[second]} وحدها`, d: "تملأ الجدار عند الجميع", run: act(() => x.expandPane(second)) },
          ] },
          { t: second ? "غيّر الشاشة الثانية" : `ماذا تفتح مع ${exam ? "الامتحان" : WALL[tool]}؟`, items: [
            ...SECONDS.filter((s) => s.id !== second && (exam ? s.id !== "video" : s.id !== tool)).map((s) => ({ g: s.g, t: WALL[s.id], d: s.d, run: onWall(() => { setKitOpen(false); x.openSecond(s.id); }) })),
            sc.canShare && !sc.sharing && !!sc.startWith && { g: "screen" as GlyphName, t: "شاشة حاسوبي", d: "عرض شرائح أو برنامج", run: onWall(() => sc.startWith?.("side")) },
          ] },
        ].filter(Boolean) as ToolGroup[]} />
      );
      case "status": return (
        <div className="q-pad q-list q-leave">
          <p>اختر، فتظهر الجملة فوق السبورة عند الجميع. القسم يبقى مفتوحاً.</p>
          {([["brb", "سأعود بعد قليل", AWAY_SAYS.brb], ["busy", "لا أستطيع الردّ الآن", AWAY_SAYS.busy], ["available", "أنا هنا", ""]] as [OwnerStatus, string, string][]).map(([id, t, d]) => (
            <button key={id} type="button" aria-pressed={x.ownerStatus === id} onClick={() => { void setOwnerStatus(roomId, id); open(null); }}>
              <strong>{t}</strong>{d ? <>يقرأ التلاميذ: <q>{ownerName}: {d}</q></> : "لا تظهر أيّ جملة"}
            </button>
          ))}
        </div>
      );
      case "privacy": return (
        <div className="q-pad q-list">
          {([["public", "عامّة", "تظهر في قائمة الغرف، ويدخلها أيّ تلميذ."], ["private", "خاصّة", "لا تظهر في القائمة. يدخلها من ترسل له الرابط."]] as ["public" | "private", string, string][]).map(([id, t, d]) => (
            <button
              key={id} type="button" aria-pressed={id === "private" ? room.type === "private" : room.type !== "private"}
              onClick={() => { setRoomVisibility(roomId, id).then(() => { toast.success(id === "private" ? "صارت الغرفة خاصّة" : "صارت الغرفة عامّة"); open(null); }).catch(() => toast.error("لم يُحفظ التغيير. أعد المحاولة.")); }}
            ><strong>{t}</strong>{d}</button>
          ))}
        </div>
      );
      case "exit": return (
        <div className="q-pad q-exit">
          {isOwner
            ? <p>{others > 1 ? `ما زال في القسم ${others - 1} غيرك. إن خرجت بقي القسم مفتوحاً لهم، وتعود إليه متى شئت.` : "السبورة والملفّات محفوظة. تعود إليها متى شئت."}</p>
            : <p>كرّاسك محفوظ في هذا الجهاز{book.pages.length ? `، وفيه ${book.pages.length} من صور السبورة` : ""}. تعود إلى القسم متى شئت.</p>}
          {rec.on && <><p>الحصّة تُسجَّل الآن. ينتهي التسجيل ويُحفظ قبل خروجك.</p><button type="button" className="q-btn q-primary" disabled={rec.phase !== "on"} onClick={() => void rec.stop().then(() => open("recs"))}><Glyph name="pause" />{rec.phase === "saving" ? "نحفظ التسجيل…" : "إنهاء التسجيل وحفظه"}</button></>}
          {!isOwner && onBoard && <button type="button" className="q-btn q-soft" onClick={copyBoard}><Glyph name="book" />انسخ السبورة قبل الخروج</button>}
          {!isOwner && (book.pages.length > 0 || !!book.text.trim()) && <button type="button" className="q-btn" onClick={() => open("book")}><Glyph name="save" />احفظ ورقة كرّاسي</button>}
          {!isOwner && teacherRoom && <button type="button" className="q-btn" onClick={act(() => setRate(true))}><Glyph name="star" />قيّم الأستاذ</button>}
          {!isOwner && room.isPaid && <button type="button" className="q-btn" onClick={act(() => setRateRoom(true))}><Glyph name="star" />قيّم الغرفة</button>}
          <button type="button" className="q-btn q-danger" onClick={() => void leave()} disabled={rec.phase === "saving"}><Glyph name="out" />{isOwner ? "خروج" : "الخروج من القسم"}</button>
          <button type="button" className="q-btn" onClick={() => open(null)}>البقاء في القسم</button>
        </div>
      );
      case "recs": return <div className="q-pad"><Recordings roomId={roomId} subject={room.subject} isOwner={isOwner} rec={isOwner ? rec : undefined} paid={!!room.isPaid} /></div>;
      case "tools": return (
        <Tools groups={isOwner ? [
          { t: "ما يراه القسم الآن", look: "board", items: [
            { g: "pen", t: "السبورة", d: "اكتب واشرح", on: tool === "whiteboard", run: wall("whiteboard") },
            { g: "play", t: "فيديو", d: "يوتيوب أو Drive، يُعرض عند الجميع معاً", on: tool === "video", run: wall("video") },
            { g: "file", t: "الملفّات", d: "PDF أو صورة من جهازك، تُعرض للجميع", on: tool === "files", run: wall("files") },
            { g: "note", t: "مطويّة الدرس", d: "خلاصة ببطاقات ومعادلات، يحفظها التلميذ", on: tool === "notes", run: wall("notes") },
            sc.canShare && { g: "screen" as GlyphName, t: sc.sharing ? "أوقف مشاركة الشاشة" : "مشاركة الشاشة", d: "عرض شرائح أو برنامج من حاسوبك", on: sc.sharing, run: onWall(() => (sc.sharing ? sc.stop?.() : (sc.startWith ? sc.startWith("main") : sc.start?.()))) },
            { g: "split", t: "شاشة ثانية", d: second ? `الآن: ${WALL[tool]} و${WALL[second]}` : `افتح شيئاً آخر مع ${WALL[tool]}`, on: !!second, run: () => open("second") },
          ] },
          { t: "مع التلاميذ", items: [
            { g: "poll", c: "amber", t: "استطلاع", d: "سؤال باختيارات والنتيجة فوراً", run: act(() => (x.poll?.open || x.poll?.show ? open("poll") : setPollNew(true))) },
            { g: "target", c: "coral", t: "تمرين مباشر", d: "كلّ تلميذ يحلّه عنده ويرسله", on: !!challenge, run: onWall(() => (challenge ? setChPanel(true) : setChNew(true))) },
            { g: "clock", t: "مؤقّت", d: "وقت ظاهر للجميع", run: act(() => setTimer(true)) },
            { g: "cap", c: "navy", t: exam ? "أوراق الامتحان" : "امتحان تجريبي", d: exam ? "المتابعة والتصحيح" : "موضوع بوقته الرسمي", on: !!exam, run: act(() => (exam ? setExGrade(true) : setExSetup(true))) },
            !exam && exLeft > 0 && { g: "check" as GlyphName, t: `أوراق آخر محاكاة (${exLeft})`, d: "التصحيح وإرسال العلامات", run: act(() => setExGrade(true)) },
            exam && exam.status === "running" && { g: (isExamPaused(exam) ? "play" : "pause") as GlyphName, t: isExamPaused(exam) ? "استئناف الامتحان" : "إيقاف الوقت مؤقّتاً", d: "لتشرح نقطة للجميع", run: act(() => void (isExamPaused(exam) ? resumeExam(roomId) : pauseExam(roomId, false))) },
            { g: "q", t: "أسئلة بلا أسماء", d: "ما أرسله التلاميذ", badge: unanswered, run: () => open("questions") },
            (!small || focus) && { g: "ring" as GlyphName, t: "الجلسة", d: "حلقة نقاش بالدور أو مفتوحة", on: !!halqa, run: () => (halqa ? endHalqa() : open("halqa")) },
          ] },
          { t: "القسم", look: "rows", items: [
            teacherRoom && { g: "mic" as GlyphName, t: rec.on ? "الحصّة تُسجَّل الآن" : "تسجيل الحصّة", d: rec.on ? "الإنهاء والحفظ من هنا" : "صوتك والسبورة، يعيدها التلاميذ متى شاؤوا", on: rec.on, run: () => open("recs") },
            { g: "pin", t: "يبقى مكتوباً", d: "قانون يظلّ ظاهراً طول الحصّة", on: !!q.state.pinned, run: () => open("pin") },
            { g: "flag", t: "مسار الحصّة", d: steps.length ? steps.map((k) => k.t).join("، ") : "اختياري: مراحل تحدّدها أنت", run: () => open("steps") },
            { g: "group", t: "الحاضرون", d: "الكلمة، القلم، والمشرفون", badge: x.hands.length, run: () => open("class") },
            { g: "door", t: "نوع الغرفة", d: "من يستطيع الدخول", now: room.type === "private" ? "خاصّة" : "عامّة", run: () => open("privacy") },
            room.isPaid && { g: "link" as GlyphName, t: "رابط البيع", d: "انشره: يقرأ التلميذ النبذة ويدفع", run: act(share) },
            room.isPaid && { g: "key" as GlyphName, t: "كود الدخول", d: "لتلميذ دفع ثمن الحصّة", run: act(() => void accessCode()) },
            away
              ? { g: "check" as GlyphName, t: "عدتُ إلى القسم", d: "تختفي الجملة من فوق السبورة", on: true, run: act(() => void setOwnerStatus(roomId, "available")) }
              : { g: "clock" as GlyphName, t: "سأغيب قليلاً", d: "جملة فوق السبورة تخبر التلاميذ", run: () => open("status") },
            !small && { g: "chat" as GlyphName, t: "الدردشة", d: "رسائل القسم", badge: x.unread, run: () => open("chat") },
          ] },
          { t: "على جهازي", look: "pills", items: [
            canHideBrowserChrome() && { g: "full" as GlyphName, t: full ? "الخروج من ملء الشاشة" : "ملء الشاشة", d: "السبورة على كامل الشاشة", on: full, run: act(goFull) },
            { g: "book", t: "كرّاسي", d: "صور السبورة وملاحظاتي", run: () => open("book") },
            { g: "q", t: guideTitle(kind), d: "دليل قصير والتلميحات", run: () => open("guide") },
            onClassic && { g: "swap" as GlyphName, t: "الشكل القديم", d: "العودة إلى الغرفة السابقة، للجميع", run: act(onClassic) },
          ] },
        ] : [
          { t: "الحصّة", items: [
            { g: "q", lead: true, t: mates ? "سؤال دون اسمك" : `اسأل ${boss}`, d: mates ? `يصل إلى ${boss}` : "سؤال مكتوب دون اسمك", run: () => open("ask") },
            { g: "file", t: "ملفّات القسم", d: "الدروس والتمارين", run: () => open("files") },
            teacherRoom && { g: "play" as GlyphName, c: "coral", t: "الحصص المسجّلة", d: "أعد مشاهدة ما فاتك", run: () => open("recs") },
            { g: "note", c: "amber", t: "مطويّة الدرس", d: `ما كتبه ${boss}`, run: () => open("notes") },
            { g: "group", t: "الحاضرون", d: "من معك في القسم", run: () => open("class") },
            { g: "chat", t: "الدردشة", d: "رسائل القسم", badge: small ? 0 : x.unread, run: () => open("chat") },
          ] },
          { t: "على جهازي", look: "pills", items: [
            { g: "book", t: "كرّاسي", d: "صور السبورة وملاحظاتي", run: () => open("book") },
            canHideBrowserChrome() && { g: "full" as GlyphName, t: full ? "الخروج من ملء الشاشة" : "ملء الشاشة", d: "السبورة على كامل الشاشة", on: full, run: act(goFull) },
            { g: "link", t: "رابط القسم", d: "أرسله إلى زميلك", run: act(share) },
            { g: "q", t: guideTitle(kind), d: "دليل قصير والتلميحات", run: () => open("guide") },
          ] },
        ]} />
      );
      default: return null;
    }
  };
  const bare = panel === "kit";
  const docked = wide && !!panel;

  const actions = (
    <>
      <button type="button" className="q-act q-act-hand" data-tour="hand" aria-pressed={!!x.myHand} onClick={x.toggleHand}>
        <Glyph name="hand" size={23} /><span>{x.myHand ? (x.hands.length > 1 ? (small ? `دورك ${x.myHand}` : `يدك مرفوعة، دورك ${x.myHand}`) : "يدك مرفوعة") : "ارفع يدك"}</span>
      </button>
      <button type="button" className="q-act q-act-stuck" data-tour="stuck" aria-pressed={stuckMine} onClick={pressStuck}>
        <Glyph name={stuckMine ? "check" : "q"} size={22} /><span>{stuckMine ? "فهمت" : "ما فهمتش هنا"}</span>
      </button>
      <button type="button" className="q-act" data-tour="rewind" disabled={!onBoard} aria-pressed={rewound} onClick={() => (rewound ? board.current?.live() : board.current?.rewind())}>
        <Glyph name="back" size={22} /><span>{rewound ? "إلى المباشر" : "قبل دقيقة"}</span>
      </button>
    </>
  );

  /* على الهاتف تنزل بطاقة السؤال تحت السبورة: التلميذ يجيب عمّا يراه */
  const under = small && !isOwner && !exam && !night && !watch && !focus;
  const penning = under && canDraw && pen && onBoard;
  const tray = canDraw && (!under || penning);
  /* الهاتف: الشاشتان معاً، الفيديو أو السبورة فوق والباقي تحته. ومن يكتب، أو
     شاشته قصيرة، أو لا فيديو عنده ولا سبورة: مبدّل بين الاثنتين */
  const pair = (t: string) => tool === t || second === t;
  const beside = !!sc.active && sc.dock === "side"; /* حاسوب الأستاذ بجانب الأداة */
  const canStack = under && roomy && !penning;
  const stack = small && !exam && (beside ? canStack : !!second && !sc.active && (pair("video") || (canStack && pair("whiteboard"))));
  /* ملفّ أو مطويّة: القراءة تحتاج الطول كلّه لا نصف الشاشة */
  const reading = (!!second || beside) && under && (pair("files") || pair("notes"));
  /* ورقة أو مطويّة وحدها على الهاتف: ارتفاعها مرن، والدردشة تحتها محجوزة */
  const paged = under && !two && !beside && (tool === "files" || tool === "notes");
  const fluid = paged && !kb && !penning;
  const chatBadge = x.unread > 0 && <b className="q-badge" key={x.unread}>{x.unread > 99 ? "99+" : x.unread}</b>;
  const chatPeek = x.peek && !exam && !panel && <button type="button" className="q-peek" onClick={() => open("chat")}><strong>{x.peek.name}</strong><span>{x.peek.text}</span></button>;
  const askCard = (
    <div className="q-ask" role="dialog" aria-label="هل فهمت؟" data-sent={pulse.mine ? "" : undefined}>
      <strong>هل فهمت هذه النقطة؟</strong>
      <div>
        <button type="button" className="q-btn q-primary" aria-pressed={pulse.mine === "ok"} onClick={() => pulse.send("ok")}><Glyph name="check" />نعم، فهمت</button>
        <button type="button" className="q-btn q-amber" aria-pressed={pulse.mine === "no"} onClick={() => pulse.send("no")}>لا، أعد الشرح</button>
      </div>
      <span role="status">{pulse.mine ? "وصل جوابك" : "جوابك يصل دون اسمك."}</span>
    </div>
  );

  /* حالة الأستاذ كما يراها الجميع. صيغ بلا تذكير ولا تأنيث */
  const ownerIn = isOwner || x.members.some((m) => m.uid === room.ownerId);
  const recBadge = isOwner ? rec.on && <RecBadge rec={rec} onOpen={() => open("recs")} /> : ownerIn && !!q.state.rec && <RecBadge />;
  const pres = !ownerIn ? "out" : x.ownerStatus === "busy" || x.ownerStatus === "brb" ? x.ownerStatus : ownerLoud ? "loud" : "in";
  const presText = { out: "خارج القسم الآن", busy: "انشغال قصير", brb: "عودة بعد قليل", loud: "على الميكروفون", in: "في القسم" }[pres];
  const ownerName = room.ownerName || boss;
  const away = pres === "busy" || pres === "brb";
  /* الخروج لحظةً (انقطاع قصير) لا يُعلن */
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (pres !== "out") { setGone(false); return; }
    const t = window.setTimeout(() => setGone(true), 8000);
    return () => window.clearTimeout(t);
  }, [pres]);

  const askable = Math.max(others - 1, 0);
  const pollCard = (x.poll?.open || x.poll?.show) && panel !== "poll" && <PollCard key={x.poll.createdAt} roomId={roomId} poll={x.poll} isOwner={isOwner} myUid={user.uid} present={askable} />;
  /* من معه الكلمة ومن ينتظرها */
  const talking = !isOwner || x.voiceOpen ? [] : x.members.filter((m) => m.uid !== room.ownerId && mics[m.uid]?.allowed).map((m) => ({ uid: m.uid, name: m.name, on: !!mics[m.uid]?.on }));
  const headClock = !small && !focus && !night && !exam;

  /* ما يخصّ الجميع الآن. أثناء الجلسة يُرسم فوقها لا خلفها على السبورة */
  const floats = (
    <>
      {isOwner && !exam && panel !== "questions" && !(small && (x.poll?.open || x.poll?.show)) && (
        <QuestionCard calm={night} roomId={roomId} questions={x.anon} onBoard={putQuestion} onAll={() => open("questions")} />
      )}
      {!under && pollCard}
      {isOwner && !exam && !night && <HandsCard hands={x.hands} talking={talking} onGive={x.grant} onEnd={x.revoke} onAll={() => open("class")} />}
      {!headClock && !exam && <Clock roomId={roomId} isOwner={isOwner} float />}
    </>
  );

  const matesRow = (as?: "card" | "stack") => (
    <MatesRow as={as} members={x.members} hands={x.hands} mics={mics} speaking={speaking} room={{ ownerId: room.ownerId, ownerRole: teacherRoom ? "teacher" : undefined }} myUid={user.uid} onAll={() => open("class")} />
  );

  return (
    <BossWord.Provider value={boss}>
    <CopyPage.Provider value={copyDoc}>
    <main
      ref={main} className="q-room" data-kind={isOwner ? "host" : "guest"} data-panel={docked || undefined} data-small={small || undefined} data-flat={flat || undefined} data-focus={focus ? (small && !flat ? "col" : "row") : undefined}
      data-watch={watch ? (picking ? "pick" : "on") : undefined} data-pen={penning || undefined} data-read={reading || undefined} data-fluid={fluid || undefined} data-exam={exam ? "" : undefined} data-night={night || undefined} data-kb={kb || undefined} data-wall={!exam && !watch ? tool : undefined} data-two={second || beside ? (!small ? "wide" : stack ? "stack" : "tabs") : undefined} dir="rtl"
    >
      {watch && w.thumb && <div className="q-amb" aria-hidden="true"><i style={{ backgroundImage: `url(${w.thumb})` }} /></div>}
      <header className="q-head">
        <div className="q-title">
          <h1>{q.state.topic || room.name}</h1>{!small && recBadge}
          <p>
            {isOwner ? !small && <button type="button" className="q-pres" data-s={away ? pres : "in"} onClick={() => open("status")} title="أخبر التلاميذ إن كنت ستغيب قليلاً">{x.ownerStatus === "busy" ? "لا أستطيع الردّ" : x.ownerStatus === "brb" ? "سأعود بعد قليل" : "أنا هنا"}<Glyph name="down" size={14} /></button>
              : (!small || away || gone) && <b className="q-pres" data-s={pres}>{small ? presText : <span><bdi>{ownerName}</bdi>: {presText}</span>}</b>}
            {small && recBadge}
            {small ? !recBadge && (isOwner || !(away || gone)) && (stepLine || subject) : <><span>{subject}</span>{others > 0 && (isOwner || !!exam || night || !!watch || docked) && <button type="button" className="q-count" onClick={() => open(panel === "class" ? null : "class")} title="كلّ الحاضرين"><Glyph name="group" size={16} />{others} في القسم</button>}</>}
          </p>
        </div>
        {!small && !flat && !exam && steps.length > 0 && (
          <ol className="q-steps" aria-label="مسار الحصّة" data-tour="steps">
            {steps.map((s, i) => (
              <li key={`${s.t}${i}`} data-cur={(i === step && running) || undefined} data-done={(i < step && running) || undefined}>
                {isOwner
                  ? <button type="button" onClick={() => goStep(i)}>{s.t}{i === step && stepClock}</button>
                  : <span>{s.t}{i === step && stepClock}</span>}
              </li>
            ))}
          </ol>
        )}
        {headClock && <Clock roomId={roomId} isOwner={isOwner} />}
        <div className="q-head-btns">
          {isOwner && !small && !exam && (
            <button type="button" className="q-btn q-ink" data-tour="halqa" onClick={() => (halqa ? endHalqa() : open("halqa"))}><Glyph name="ring" />{halqa ? "إنهاء الجلسة" : "افتح الجلسة"}</button>
          )}
          {!small && <button type="button" className="q-btn" onClick={() => (isPrivileged ? setInvite(true) : share())}><Glyph name="link" /><span className="q-lb">دعوة</span></button>}
          {isOwner && !small && <button type="button" className="q-btn" aria-pressed={!!second} onClick={() => open(panel === "second" ? null : "second")}><Glyph name="split" />شاشة ثانية</button>}
          {!small && (!watch || flat) && (
            <span className="q-chatbtn"><button type="button" className="q-btn" aria-pressed={panel === "chat"} aria-label={x.unread > 0 ? `الدردشة، ${x.unread} رسائل جديدة` : undefined} onClick={() => open(panel === "chat" ? null : "chat")}><Glyph name="chat" />الدردشة{chatBadge}</button>{chatPeek}</span>
          )}
          {/* على الهاتف لا رمز بلا اسم: الاستفهام والنقاط الثلاث لا تقول ما وراءها */}
          {small ? !watch && (isOwner
            ? <button type="button" className="q-btn q-named" aria-pressed={!!second} onClick={() => open("second")}><Glyph name="split" size={18} />شاشة ثانية</button>
            : <button type="button" className="q-btn q-named" onClick={() => open("guide")}><Glyph name="book" size={18} />{mates ? "كيفاش تقراو؟" : guideTitle(kind)}</button>)
            : <button type="button" className="q-btn q-sq" onClick={() => open(panel === "guide" ? null : "guide")} aria-label={guideTitle(kind)} title={guideTitle(kind)}><Glyph name="q" /></button>}
          {watch && isOwner && <button type="button" className={`q-btn${small ? " q-named" : ""}`} onClick={() => x.pickTool("whiteboard")}><Glyph name="pen" />السبورة</button>}
          {small && watch && <button type="button" className="q-btn q-named" onClick={() => open("tools")}><Glyph name="apps" size={18} />{isOwner ? "الأدوات" : "أدواتي"}</button>}
          <button type="button" className="q-btn q-sq q-out" onClick={() => open("exit")} aria-label="الخروج من القسم"><Glyph name="out" /></button>
        </div>
      </header>

      {away && (
        <div className="q-away" role="status">
          <Glyph name={pres === "brb" ? "clock" : "bell"} size={18} />
          <span>{isOwner ? <>يقرأ التلاميذ: {AWAY_SAYS[pres]}</> : <><strong>{ownerName}</strong>: {AWAY_SAYS[pres]}</>}</span>
          {isOwner && <button type="button" onClick={() => void setOwnerStatus(roomId, "available")}>عدتُ</button>}
        </div>
      )}

      <div className="q-body">
        {kitOpen && !panel && wide && !focus && canDraw && onBoard && !night && <KitPanel subject={subj} onInsert={insert} onEquation={() => open("equation")} onCurve={() => open("curve")} onCard={putCard} onClose={toggleKit} />}

        <section className="q-wall" data-tour="wall">
          <div className="q-frame">
            {q.state.pinned && !exam && !small && !flat && !second && (
              <aside className="q-pinned">
                <b><Glyph name="pin" size={17} />يبقى مكتوباً</b>
                <PinnedText text={q.state.pinned} />
                {isOwner && <button type="button" onClick={() => open("pin")}>تعديل</button>}
              </aside>
            )}
            <div className="q-stage">
              <RoomStage
                roomId={roomId} roomName={room.name} subject={room.subject ?? undefined} isOwner={isOwner} isPrivileged={isPrivileged}
                tool={tool} second={x.split.b} ratio={x.split.ratio} memberCount={others} ownerStatus={x.ownerStatus}
                onPickTool={isOwner ? x.pickTool : undefined} onRatio={isOwner ? x.setRatio : undefined} onSwap={isOwner ? x.swapPanes : undefined}
                onCloseSecond={isOwner ? x.closeSecond : undefined} onExpand={isOwner ? x.expandPane : undefined} examPaused={isExamPaused(exam)}
                onVideoEnded={w.next} onVideoPicking={setPicking}
                board={{ stack, pen: penning, picking, canDraw: tray, apiRef: board, kitOpen: (kitOpen && wide && !panel && !focus) || panel === "kit", quick: tray ? quick : undefined, onEditMath: tray ? editMath : undefined, onToggleKit: tray ? toggleKit : undefined, onRewind, full: { on: full, toggle: goFull } }}
                examLayer={exam ? <ExamStage roomId={roomId} roomName={room.name} session={exam} isOwner={isOwner} uid={user.uid} userName={user.displayName || "تلميذ"} present={Math.max(0, others - 1)} onLeaveRoom={() => router.push("/rooms")} /> : undefined}
              />
              {isOwner && stuck.length > 0 && !exam && (
                <button type="button" className="q-stuck" role="status" onClick={() => setCleared(Object.fromEntries(stuck.map((m) => [m.uid, m.stuck!])))} title="اضغط بعد إعادة الشرح">
                  <Glyph name="q" size={18} />
                  <span>{stuck.length === 1 ? `${stuck[0].name}: ما فهمتش هنا` : `لم يفهموا هنا: ${stuck.slice(0, 3).map((m) => shortName(m.name)).join("، ")}${stuck.length > 3 ? ` و${stuck.length - 3} غيرهم` : ""}`}</span>
                  <Glyph name="x" size={16} />
                </button>
              )}
              {askNow && !under && askCard}
              {!night && floats}
              {!isOwner && !exam && <StudentChallengeLayer roomId={roomId} uid={user.uid} name={user.displayName || "تلميذ"} subject={room.subject} roomName={room.name} />}
              {watch && <RoomActivityToasts members={x.members} hands={x.hands} mods={x.mods} activePoll={x.poll} isOwner={isOwner} isMod={x.isMod} myUid={user.uid} />}
            </div>
          </div>
        </section>

        {watch && !flat && !(small && picking) && (
          <section className="q-feed dark" aria-label="المشاهدة والدردشة">
            <NowPlaying w={w} isOwner={isOwner} ownerName={room.ownerName || "صاحب الغرفة"} queueOpen={queueOpen} onQueue={() => setQueueOpen((o) => !o)} onInvite={() => (isPrivileged ? setInvite(true) : share())} />
            {queueOpen && <WatchQueue w={w} isOwner={isOwner} uid={user.uid} name={user.displayName || "تلميذ"} />}
            <ChatPanel
              roomId={roomId} isOwner={isOwner} canModerate={isPrivileged}
              lead={<WatchCards roomId={roomId} roomName={room.name} isPrivate={room.type === "private"} isOwner={isOwner} me={{ uid: user.uid, name: user.displayName || "تلميذ" }} inside={inside} onPrivacy={() => open("privacy")} onMore={() => (isOwner ? setInvite(true) : open("class"))} />}
              start={small ? <>{micBtn}{!isOwner && <button type="button" className="q-now-b q-wh" aria-pressed={!!x.myHand} onClick={x.toggleHand} aria-label={x.myHand ? "إنزال اليد" : "ارفع يدك"}><Glyph name="hand" /></button>}</> : undefined}
            />
          </section>
        )}

        {!isOwner && wide && !docked && !exam && !watch && !focus && (
          <aside className="q-side">
            <div className="q-teacher" data-loud={ownerLoud || undefined}>
              <LiveAvatar uid={room.ownerId} name={room.ownerName || "؟"} size="lg" />
              <div><strong>{ownerName} <OwnerRoleTag role={room.ownerRole} uid={room.ownerId} /></strong><span><b className="q-pres" data-s={pres}>{presText}</b></span></div>
            </div>
            {matesRow("card")}
            <div className="q-book" data-tour="copy"><h2><Glyph name="book" />كرّاسي</h2><Notebook book={book} info={sheetInfo} onCopy={copyBoard} canCopy={onBoard} /></div>
          </aside>
        )}

        {panel && (
          <>
            {!docked && <button type="button" className="q-scrim" aria-label="إغلاق" onClick={() => open(null)} />}
            <aside className="q-panel" data-p={panel} aria-label={panelTitle[panel]}>
              {!bare && <header><h2>{panelTitle[panel]}</h2><button type="button" className="q-x" onClick={() => open(null)} aria-label="إغلاق"><Glyph name="x" /></button></header>}
              <div className="q-panel-body" key={panel}>{panelBody()}</div>
            </aside>
          </>
        )}
      </div>

      {paged && <SplitGrip />}
      {under && (
        <section className="q-under">
          {askNow && askCard}
          {pollCard}
          <div className="q-under-top">
            <LiveAvatar uid={room.ownerId} name={room.ownerName || "؟"} size="sm" />
            <div className="q-who"><strong dir="auto">{ownerName}</strong><b className="q-pres" data-s={pres}>{presText}</b></div>
            {matesRow("stack")}
            <button type="button" className="q-mini" data-tour="copy" data-icon={(canDraw && onBoard) || undefined} onClick={onBoard ? copyBoard : copySheet} disabled={!onBoard && !sheet} aria-label={(!onBoard && sheet) || "انسخ السبورة"}><Glyph name="book" size={17} /><span>{(!onBoard && sheet) || "انسخ السبورة"}</span></button>
            {canDraw && onBoard && <button type="button" className="q-mini q-mini-pen" aria-pressed={penning} onClick={() => setPen((p) => !p)}><Glyph name={penning ? "check" : "pen"} size={17} />{penning ? "انتهيت" : "اكتب"}</button>}
          </div>
          {two ? (
            <button type="button" className="q-lastmsg" onClick={() => open("chat")} aria-label={x.unread > 0 ? `افتح الدردشة، ${x.unread} رسائل جديدة` : "افتح الدردشة"}>
              <Glyph name="chat" /><span><strong>الدردشة</strong><em>{x.lastMsg ? `${x.lastMsg.name}: ${x.lastMsg.text}` : "اكتب أوّل رسالة"}</em></span>{chatBadge}<Glyph name="chevL" size={20} />
            </button>
          ) : <div className="q-under-chat"><ChatPanel roomId={roomId} isOwner={false} canModerate={isPrivileged} /></div>}
        </section>
      )}

      {!isOwner && !small && !wide && !focus && !exam && !night && !watch && matesRow()}

      {small && isOwner && !exam && !night && !watch && !focus && <Desks peers={mates} {...{ members: x.members, hands: x.hands, mics, speaking, mods: x.mods, pens: x.pens }} openTalk={x.voiceOpen} openPen={openBoard} ownerId={room.ownerId} myUid={user.uid} onGrant={x.grant} onRevoke={x.revoke} onLower={x.lower} onMod={setMod} onPen={setPenFor} onKick={kick} onAll={() => open("class")} onInvite={() => setInvite(true)} max={30} />}

      {focus && <FocusDock items={isOwner ? [
        { id: "mic", g: sc.micOn ? "mic" : "micoff", t: sc.micOn ? "مفتوح" : "مغلق", name: sc.micOn ? "إغلاق الميكروفون" : "فتح الميكروفون", on: sc.micOn, off: !sc.toggleMic || sc.micBusy, tone: "mic", run: pressMic },
        { id: "class", g: "hand", t: "الحاضرون", name: `الحاضرون (${others})`, badge: x.hands.length, on: panel === "class", run: () => open(panel === "class" ? null : "class") },
        { id: "ask", g: "check", t: q.state.round ? `${pulse.ok} نعم، ${pulse.no} لا` : "فهمتم؟", name: q.state.round ? `إنهاء السؤال: ${pulse.ok} نعم، ${pulse.no} لا` : "سؤال: فهمتم؟", on: !!q.state.round, run: () => { const on = !q.state.round; pulse.clear(); q.patch({ round: on ? Date.now() : 0 }); } },
        { id: "chat", g: "chat", t: "الدردشة", badge: x.unread, on: panel === "chat", pop: chatPeek, run: () => open(panel === "chat" ? null : "chat") },
        { id: "tools", g: "apps", t: "الأدوات", badge: unanswered, on: panel === "tools", run: () => open(panel === "tools" ? null : "tools") },
        { id: "full", g: full ? "shrink" : "full", t: full ? "تصغير" : "تكبير", name: full ? "الخروج من ملء الشاشة" : "ملء الشاشة", run: goFull },
        !full && { id: "out", g: "out", t: "خروج", name: "الخروج من القسم", tone: "out", run: () => open("exit") },
      ] : [
        { id: "hand", g: "hand", t: x.myHand ? (x.hands.length > 1 ? `دورك ${x.myHand}` : "مرفوعة") : "ارفع يدك", name: x.myHand ? "إنزال اليد" : "ارفع يدك", on: !!x.myHand, tone: "hand", run: x.toggleHand },
        { id: "stuck", g: stuckMine ? "check" : "q", t: stuckMine ? "فهمت" : "ما فهمتش", name: stuckMine ? "فهمت" : "ما فهمتش هنا", on: stuckMine, run: pressStuck },
        onBoard && { id: "back", g: "back", t: rewound ? "المباشر" : "قبل دقيقة", on: rewound, run: () => (rewound ? board.current?.live() : board.current?.rewind()) },
        { id: "mic", g: sc.micOn ? "mic" : "micoff", t: sc.micOn ? "مفتوح" : canTalk ? "تكلّم" : "بإذن", name: micText, on: sc.micOn, off: !sc.toggleMic || sc.micBusy, tone: "mic", run: pressMic },
        { id: "chat", g: "chat", t: "الدردشة", badge: x.unread, on: panel === "chat", pop: chatPeek, run: () => open(panel === "chat" ? null : "chat") },
        (!small || flat) && { id: "tools", g: "apps", t: "أدواتي", on: panel === "tools", run: () => open(panel === "tools" ? null : "tools") },
        { id: "full", g: full ? "shrink" : "full", t: full ? "تصغير" : "تكبير", name: full ? "الخروج من ملء الشاشة" : "ملء الشاشة", run: goFull },
        !full && { id: "out", g: "out", t: "خروج", name: "الخروج من القسم", tone: "out", run: () => open("exit") },
      ]} />}

      {!focus && !(watch && small && !flat) && <footer className="q-foot">
        {isOwner ? (small ? (
          <>
            <button type="button" className="q-act" data-tour="halqa" onClick={() => (halqa ? endHalqa() : open("halqa"))}><Glyph name="ring" /><span>{halqa ? "إنهاء الجلسة" : "الجلسة"}</span></button>
            <button type="button" className="q-act" data-tour="pulse" aria-pressed={!!q.state.round} onClick={() => { if (q.state.round) { q.patch({ round: 0 }); pulse.clear(); } else { pulse.clear(); q.patch({ round: Date.now() }); } }}><Glyph name="check" /><span>{q.state.round ? `${pulse.ok} نعم، ${pulse.no} لا` : "فهمتم؟"}</span></button>
            {micBtn}
            <span className="q-chatbtn q-chatbtn-up"><button type="button" className="q-act" aria-label={x.unread > 0 ? `الدردشة، ${x.unread} رسائل جديدة` : undefined} onClick={() => open("chat")}><Glyph name="chat" /><span>الدردشة</span>{chatBadge}</button>{chatPeek}</span>
            <button type="button" className="q-act" data-tour="tools" onClick={() => open("tools")}><Glyph name="apps" /><span>الأدوات</span>{unanswered > 0 && <b className="q-badge">{unanswered}</b>}</button>
          </>
        ) : (
          <>
            <div className="q-micbox">{micBtn}<div><strong>{micText}</strong><span>{sc.micOn ? "اضغط لإغلاق الميكروفون" : "اضغط لتتكلّم"}</span></div></div>
            <Desks peers={mates} {...{ members: x.members, hands: x.hands, mics, speaking, mods: x.mods, pens: x.pens }} openTalk={x.voiceOpen} openPen={openBoard} ownerId={room.ownerId} myUid={user.uid} onGrant={x.grant} onRevoke={x.revoke} onLower={x.lower} onMod={setMod} onPen={setPenFor} onKick={kick} onAll={() => open("class")} onInvite={() => setInvite(true)} max={low ? (mid ? 3 : 5) : !wide ? 4 : mid ? 6 : 11} />
            {!flat && !exam && pulseBox}
            <button type="button" className="q-btn q-toolsbtn" data-tour="tools" aria-pressed={panel === "tools"} onClick={() => open(panel === "tools" ? null : "tools")}><Glyph name="apps" />أدوات الحصّة{unanswered > 0 && <b className="q-badge">{unanswered}</b>}</button>
          </>
        )) : (
          <>
            {!exam && actions}
            <div className="q-micbox">{micBtn}{!small && <div><strong>{micText}</strong><span>{sc.micOn ? "اضغط لإغلاقه" : canTalk ? "اضغط لتتكلّم" : "ارفع يدك أوّلاً"}</span></div>}</div>
            <button type="button" className="q-act" aria-pressed={panel === "tools"} onClick={() => open(panel === "tools" ? null : "tools")}><Glyph name="apps" size={22} /><span>أدواتي</span></button>
          </>
        )}
      </footer>}

      {night && <div className="q-hq-over">{floats}</div>}
      {night && (
        <Halqa
          roomId={roomId} halqa={halqa!} members={x.members} hands={x.hands} mics={mics} speaking={speaking}
          myUid={user.uid} isHost={isOwner} ownerId={room.ownerId} onNext={next} onGive={give} onEnd={endHalqa}
        />
      )}

      {/* محرّك الصوت يعمل هنا بلا واجهة؛ رسائله تُعرض في الطبقة العليا */}
      <div className="q-voice" aria-hidden="true" inert>
        <RoomVoiceBar
          roomId={roomId} isOwner={isOwner} ready={live} canAdmin={role === "admin"} ownerId={room.ownerId}
          voiceOpen={x.voiceOpen} onToggleVoiceOpen={isOwner ? x.setVoiceOpen : undefined} embedded hideSpeaker
        />
      </div>

      <InviteSheet open={invite} onClose={() => setInvite(false)} roomId={roomId} roomName={room.name} path={room.isPaid ? sellPath("room", roomId) : undefined} />
      {pollNew && isOwner && <PollNew roomId={roomId} onClose={() => setPollNew(false)} />}
      {timer && isOwner && <ClockSetup roomId={roomId} onClose={() => setTimer(false)} />}
      <NetLine isOwner={isOwner} />
      {isOwner && (
        <>
          <CreateChallengeSheet roomId={roomId} open={chNew} onClose={() => setChNew(false)} />
          <ExamSetupSheet roomId={roomId} open={exSetup} onClose={() => setExSetup(false)} teacherUid={user.uid} />
          <ExamGradingSheet roomId={roomId} roomName={room.name} grader={{ uid: user.uid, name: user.displayName || "الأستاذ" }} open={exGrade} onClose={() => setExGrade(false)} />
        </>
      )}
      {isOwner && chPanel && (
        <div className="q-over" role="dialog" aria-label="حلول التمرين">
          <div><header><h2>حلول التمرين</h2><button type="button" className="q-x" onClick={() => setChPanel(false)} aria-label="إغلاق"><Glyph name="x" /></button></header>
            <TeacherChallengePanel roomId={roomId} memberCount={others} />
            <button type="button" className="q-btn" onClick={() => { setChPanel(false); setChNew(true); }}>تمرين جديد</button></div>
        </div>
      )}
      {!isOwner && <RateTeacherSheet teacherUid={room.ownerId} teacherName={room.ownerName || "الأستاذ"} studentUid={user.uid} studentName={user.displayName || "تلميذ"} open={rate} onClose={() => setRate(false)} />}
      {!isOwner && room.isPaid && <ContentRatingSheet itemId={roomId} itemTitle={room.name || "الغرفة"} uid={user.uid} name={user.displayName || "تلميذ"} kind="room" open={rateRoom} onClose={() => setRateRoom(false)} />}
      {q.readOnly && isOwner && <p className="q-warn" role="status">لم يُحفظ هذا التغيير. تحقّق من الاتّصال ثمّ أعد المحاولة.</p>}
      <Tips kind={kind} i={tips.i} onGo={tips.setI} onStop={tips.stop} />
      <div id="bz-room-overlay-root" className="q-overlay" />
    </main>
    </CopyPage.Provider>
    </BossWord.Provider>
  );
}

/** سطر بلا عربية وفيه رياضيات يُرسم معادلة، والباقي نصّ */
function PinnedText({ text }: { text: string }) {
  return (
    <div className="q-pin-t">
      {text.split("\n").map((l, i) => (/[=^_/√]/.test(l) && !/[\u0600-\u06FF]/.test(l)
        ? <MathView key={i} tex={plainToTex(l)} size={21} color="#F4F5FF" />
        : <p key={i} dir="auto">{mixed(l).map((r, k) => (r.math ? <MathView key={k} tex={plainToTex(r.s.trim())} size={19} color="#F4F5FF" /> : r.s))}</p>))}
    </div>
  );
}

/* ── الكرّاس ── */
/** ورقة الكرّاس تُحمَّل عند طلبها: لا تُثقل دخول الحصّة */
const SheetDialog = dynamic(() => import("@/features/rooms/qism/sheet-dialog").then((m) => m.SheetDialog), { ssr: false });

function Notebook({ book, info, onCopy, canCopy }: { book: ReturnType<typeof useNotebook>; info: SheetInfo; onCopy: () => void; canCopy: boolean }) {
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  const any = book.pages.length > 0 || !!book.text.trim();
  const [big, setBig] = useState<string | null>(null);
  const closeBig = useCallback(() => setBig(null), []);
  const page = book.pages.find((p) => p.id === big);
  return (
    <div className="q-nb">
      <textarea value={book.text} onChange={(e) => book.setText(e.target.value)} placeholder="اكتب هنا ما فهمته بكلماتك…" aria-label="ملاحظاتي" />
      {book.pages.length > 0 && (
        <div className="q-nb-pages">
          {[...book.pages].reverse().map((p) => (
            <figure key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <button type="button" onClick={() => setBig(p.id)} aria-label="فتح الصفحة: الصورة ونصّها"><img src={p.img} alt="صورة السبورة" /></button>
              <figcaption>
                <time>{new Date(p.at).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" })}</time>
                <button type="button" onClick={() => setBig(p.id)} title="نصّ السبورة لنسخه">النصّ</button>
                <button type="button" onClick={() => void savePage(p)} title="حفظ الصورة في الجهاز">حفظ</button>
                <button type="button" className="q-nb-del" onClick={() => book.delPage(p.id)}>حذف</button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <button type="button" className="q-btn q-soft" onClick={onCopy} disabled={!canCopy}><Glyph name="plus" />انسخ السبورة إلى الكرّاس</button>
      <button type="button" className="q-btn" onClick={() => setSheet(true)} disabled={!any}><Glyph name="save" />احفظ ورقة الكرّاس</button>
      {!any && <p className="q-nb-hint">ما تكتبه وما تنسخه من السبورة يصير ورقة كرّاس تحفظها PDF أو صورة، وتطبعها.</p>}
      {sheet && <SheetDialog info={info} notes={book.text} pages={book.pages} onClose={closeSheet} />}
      {book.failed && <p role="alert">تعذّر الحفظ في هذا الجهاز. انقل ملاحظاتك قبل الخروج.</p>}
      {page && <BoardPage page={page} onClose={closeBig} onChange={(p) => book.setPage(page.id, p)} onNotes={(t) => { book.setText([book.text.trimEnd(), t].filter(Boolean).join("\n")); setBig(null); toast.success("أُضيف إلى ملاحظاتك"); }} />}
    </div>
  );
}

function PinForm({ value, onSave }: { value: string; onSave: (t: string) => void }) {
  const [t, setT] = useState(value);
  return (
    <form className="q-form" onSubmit={(e) => { e.preventDefault(); onSave(t.trim()); }}>
      <label><span>ما يبقى ظاهراً بجانب السبورة طول الحصّة</span><textarea rows={6} maxLength={1200} value={t} placeholder="قانون، تعريف، أو سؤال الحصّة" onChange={(e) => setT(e.target.value)} /></label>
      <button type="submit" className="q-btn q-primary">حفظ</button>
      {value && <button type="button" className="q-btn" onClick={() => onSave("")}>إزالته من الجدار</button>}
    </form>
  );
}


function StepsForm({ steps, onClear, onStop, onSave }: { steps: { t: string; min?: number }[]; onClear?: () => void; onStop?: () => void; onSave: (s: { t: string; min?: number }[]) => void }) {
  const [s, setS] = useState(() => (steps.length ? steps : [{ t: "" }]).map((k: { t: string; min?: number }) => ({ t: k.t, min: String(k.min || "") })));
  const total = useMemo(() => s.reduce((a, k) => a + (parseInt(k.min, 10) || 0), 0), [s]);
  const named = s.filter((k) => k.t.trim());
  /** اسم مقترح: يملأ السطر الفارغ أو يضيف سطراً */
  const suggest = (t: string) => { const i = s.findIndex((k) => !k.t.trim()); if (i >= 0) set(i, { t }); else setS([...s, { t, min: "" }]); };
  const set = (i: number, p: Partial<{ t: string; min: string }>) => setS(s.map((k, j) => (j === i ? { ...k, ...p } : k)));
  return (
    <form
      className="q-form"
      onSubmit={(e) => {
        e.preventDefault();
        const out = s.filter((k) => k.t.trim()).map((k) => { const m = parseInt(k.min, 10); return { t: k.t.trim().slice(0, 40), ...(m > 0 ? { min: Math.min(240, m) } : {}) }; });
        if (out.length) onSave(out);
      }}
    >
      <p>اختياري. اكتب مراحل حصّتك، والوقت لمن أراد. ثمّ اضغط على مرحلة في أعلى القسم حين تبدأها، فيراها التلاميذ معك.</p>
      {s.length < 6 || s.some((k) => !k.t.trim()) ? <div className="q-stepnames">{STEP_NAMES.filter((t) => !s.some((k) => k.t.trim() === t)).map((t) => <button key={t} type="button" onClick={() => suggest(t)}><Glyph name="plus" size={15} />{t}</button>)}</div> : null}
      {s.map((k, i) => (
        <div key={i} className="q-steprow">
          <input value={k.t} maxLength={40} placeholder="اسم المرحلة" aria-label={`المرحلة ${i + 1}`} onChange={(e) => set(i, { t: e.target.value })} />
          <input value={k.min} inputMode="numeric" placeholder="بلا" aria-label="الوقت بالدقائق، اختياري" onChange={(e) => set(i, { min: e.target.value.replace(/\D/g, "").slice(0, 3) })} /><span>دقيقة</span>
          <button type="button" className="q-x" aria-label={`حذف ${k.t}`} disabled={s.length < 2} onClick={() => setS(s.filter((_, j) => j !== i))}><Glyph name="x" size={17} /></button>
        </div>
      ))}
      {s.length < 6 && <button type="button" className="q-btn" onClick={() => setS([...s, { t: "", min: "" }])}><Glyph name="plus" />إضافة مرحلة</button>}
      {total > 0 && <p>المجموع: {minutes(total)}</p>}
      <button type="submit" className="q-btn q-primary" disabled={!named.length}>حفظ</button>
      {onStop && <button type="button" className="q-btn" onClick={onStop}><Glyph name="clock" />إيقاف المرحلة الجارية</button>}
      {onClear && <button type="button" className="q-btn" onClick={onClear}><Glyph name="x" />إزالة المسار</button>}
    </form>
  );
}
