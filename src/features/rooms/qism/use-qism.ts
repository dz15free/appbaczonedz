"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onDisconnect, onValue, push, ref, remove, set, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

/* ════════════════════════════════════════════════════════════
   حالة «القسم» المشتركة

     qism    يكتبها صاحب الغرفة: مسار الحصّة، المثبّت، الجلسة
     pulse   فهمت / ما فهمتش: بمفتاح عشوائيّ، بلا أيّ معرّف للتلميذ
     advice  نصائح الجلسة

   كلّ كتابة هنا مساعدة لا شرط: إن رفضتها القاعدة تبقى الحصّة شغّالة
   (السبورة والصوت والدردشة لا تمرّ من هنا).
   ════════════════════════════════════════════════════════════ */

export interface QismStep { t: string; min?: number }
export type HalqaWay = "turn" | "free" | "advice";

export interface QismState {
  on?: boolean;
  /** غرفة زملاء: الكلّ يكتب ويتكلّم */
  peers?: boolean;
  topic?: string;
  steps?: QismStep[];
  step?: number;
  stepAt?: number;
  pinned?: string;
  halqa?: { q?: string; way: HalqaWay; turn?: string; turnAt?: number; sec?: number } | null;
  /** جولة «سؤال فهم سريع»: رقمها وقت بدايتها */
  round?: number;
}

export const DEFAULT_STEPS: QismStep[] = [
  { t: "تذكير", min: 10 }, { t: "شرح", min: 30 }, { t: "تمرين", min: 25 }, { t: "الجلسة", min: 15 },
];

export function useQism(roomId: string, isOwner: boolean, enabled: boolean) {
  const [state, setState] = useState<QismState>({});
  const [ready, setReady] = useState(false);
  const [readOnly, setReadOnly] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const unsub = onValue(ref(rtdb, `roomLive/${roomId}/qism`), (snap) => {
      setState((snap.val() as QismState | null) ?? {});
      setReady(true);
    }, () => setReady(true));
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, enabled]);

  const patch = useCallback((p: Partial<QismState>) => {
    if (!isOwner) return;
    setState((s) => ({ ...s, ...p }));
    update(ref(rtdb, `roomLive/${roomId}/qism`), p as Record<string, unknown>).catch(() => setReadOnly(true));
  }, [roomId, isOwner]);

  return { state, ready, readOnly, patch };
}

/* ── النبض ── */

export type PulseValue = "ok" | "no" | "stuck";
interface PulseRow { v: PulseValue; at: number; r?: number }

/** «ما فهمتش هنا» تُعرض دقيقتين ثمّ تخفت: توقّفٌ قديم لا يعني الآن */
const STUCK_MS = 120_000;

function deviceKey(roomId: string): string {
  const k = `bz-pulse-${roomId}`;
  const make = () => {
    const a = new Uint8Array(20);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => (b % 36).toString(36)).join("");
  };
  try {
    const old = sessionStorage.getItem(k);
    if (old) return old;
    const id = make();
    sessionStorage.setItem(k, id);
    return id;
  } catch { return make(); }
}

export interface Pulse { ok: number; no: number; stuck: number; mine: PulseValue | null; stuckMine: boolean; send: (v: PulseValue | null) => void; clear: () => void; clearStuck: () => void }

export function usePulse(roomId: string, round: number, enabled: boolean): Pulse {
  const [rows, setRows] = useState<Record<string, PulseRow>>({});
  const [now, setNow] = useState(() => Date.now());
  const key = useRef("");
  const armed = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    key.current = deviceKey(roomId);
    const unsub = onValue(ref(rtdb, `roomLive/${roomId}/pulse`), (s) => {
      setRows((s.val() as Record<string, PulseRow>) ?? {});
      setNow(Date.now());
    }, () => {});
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => { window.clearInterval(t); if (typeof unsub === "function") unsub(); };
  }, [roomId, enabled]);

  const send = useCallback((v: PulseValue | null) => {
    if (!key.current) return;
    /* الجواب و«ما فهمتش هنا» في مفتاحين: كان الثاني يمحو الأوّل فينقص عدد
       «لا» عند الأستاذ وتعود بطاقة السؤال إلى من أجاب. */
    const answer = `roomLive/${roomId}/pulse/${key.current}`;
    const stuck = `${answer}s`;
    if (!armed.current) {
      armed.current = true;
      void onDisconnect(ref(rtdb, answer)).remove().catch(() => {});
      void onDisconnect(ref(rtdb, stuck)).remove().catch(() => {});
    }
    if (!v) { void remove(ref(rtdb, stuck)).catch(() => {}); return; }
    void set(ref(rtdb, v === "stuck" ? stuck : answer), { v, at: Date.now(), r: round }).catch(() => {});
  }, [roomId, round]);

  const clear = useCallback(() => { void remove(ref(rtdb, `roomLive/${roomId}/pulse`)).catch(() => {}); }, [roomId]);
  /** بعد إعادة الشرح: تُمحى إشارات التوقّف وحدها وتبقى الأجوبة */
  const clearStuck = useCallback(() => {
    const gone = Object.fromEntries(Object.entries(rows).filter(([, x]) => x.v === "stuck").map(([k]) => [k, null]));
    if (Object.keys(gone).length) void update(ref(rtdb, `roomLive/${roomId}/pulse`), gone).catch(() => {});
  }, [roomId, rows]);

  return useMemo(() => {
    const c = { ok: 0, no: 0, stuck: 0 };
    let mine: PulseValue | null = null;
    let stuckMine = false;
    for (const [k, x] of Object.entries(rows)) {
      const live = x.v === "stuck" ? now - x.at < STUCK_MS : round > 0 && x.r === round;
      if (!live) continue;
      c[x.v] += 1;
      if (k === key.current) mine = x.v;
      if (k === `${key.current}s`) stuckMine = true;
    }
    return { ...c, mine, stuckMine, send, clear, clearStuck };
  }, [rows, now, round, send, clear, clearStuck]);
}

/* ── نصائح الجلسة ── */

export interface Advice { id: string; t: string; uid: string; at: number }

export function useAdvice(roomId: string, uid: string | undefined, enabled: boolean) {
  const [list, setList] = useState<Advice[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const unsub = onValue(ref(rtdb, `roomLive/${roomId}/advice`), (s) => {
      const v = (s.val() as Record<string, Omit<Advice, "id">>) ?? {};
      setList(Object.entries(v).map(([id, a]) => ({ id, ...a })).sort((a, b) => a.at - b.at));
    }, () => {});
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, enabled]);
  const add = useCallback(async (t: string) => {
    if (!uid || !t.trim()) return;
    await set(push(ref(rtdb, `roomLive/${roomId}/advice`)), { t: t.trim().slice(0, 140), uid, at: Date.now() });
  }, [roomId, uid]);
  const del = useCallback((id: string) => { void remove(ref(rtdb, `roomLive/${roomId}/advice/${id}`)).catch(() => {}); }, [roomId]);
  return { list, add, del };
}

/* ── أيّ ميكروفون مفتوح؟ ── */
export function useMics(roomId: string, enabled: boolean): Record<string, { on: boolean; allowed: boolean }> {
  const [mics, setMics] = useState<Record<string, { on: boolean; allowed: boolean }>>({});
  useEffect(() => {
    if (!enabled) return;
    const unsub = onValue(ref(rtdb, `roomLive/${roomId}/voice`), (s) => {
      const v = (s.val() as Record<string, { micOn?: boolean; allowed?: boolean }>) ?? {};
      setMics(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { on: !!x?.micOn, allowed: !!x?.allowed }])));
    }, () => {});
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, enabled]);
  return mics;
}
