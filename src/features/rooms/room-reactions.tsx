"use client";

/* ════════════════════════════════════════════════════════════
   تفاعلات سريعة — «فهمت ✓» تطفو فوق المسرح للجميع

   مأخوذة من غرف المشاهدة الجماعية: ضغطة واحدة وتصعد إيموجي فوق
   المحتوى عند الجميع. هنا بمعنى دراسي: الأستاذ يرى في لحظة من فهم
   ومن يريد إعادة، بلا مقاطعة الشرح ولا رسالة في الدردشة.

   ── أين تُكتب ──
   في حضور التلميذ نفسه: `presence/$roomId/$uid/react = {e, t}`.
   كل تلميذ يملك الكتابة في عقدته أصلاً (قواعد presence)، والجميع
   يقرأ الحضور أصلاً — فلا عقدة جديدة ولا تغيير في قواعد القاعدة.
   النبض التالي (كل 20 ثانية) يمسحها، فهي عابرة بطبيعتها.
════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from "react";
import { ref, onValue, update } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

export const REACTIONS: { e: string; label: string }[] = [
  { e: "✅", label: "فهمت" },
  { e: "🤔", label: "ما فهمتش" },
  { e: "🔁", label: "عاودها" },
  { e: "👏", label: "برافو" },
  { e: "🔥", label: "نار" },
];
const ALLOWED = new Set(REACTIONS.map((r) => r.e));

let lastSent = 0;
export function sendReaction(roomId: string, uid: string, e: string) {
  if (!ALLOWED.has(e) || Date.now() - lastSent < 700) return;
  lastSent = Date.now();
  void update(ref(rtdb, `presence/${roomId}/${uid}`), { react: { e, t: Date.now() } }).catch(() => {});
}

type Floater = { id: number; e: string; name: string; x: number };

/** الطبقة التي تطفو فيها التفاعلات — تُوضع داخل المسرح (position: relative). */
export function ReactionLayer({ roomId, myUid }: { roomId: string; myUid?: string }) {
  const [items, setItems] = useState<Floater[]>([]);
  const seen = useRef<Record<string, number>>({});
  const started = useRef(Date.now());

  useEffect(() => {
    if (!roomId) return;
    const unsub = onValue(ref(rtdb, `presence/${roomId}`), (snap) => {
      const val = (snap.val() as Record<string, { name?: string; react?: { e?: string; t?: number } }>) ?? {};
      const fresh: Floater[] = [];
      for (const [uid, v] of Object.entries(val)) {
        const r = v?.react;
        if (!r?.e || !r.t || !ALLOWED.has(r.e)) continue;
        // لا نعيد تفاعلات قديمة عند الدخول، ولا نكرّر ما عُرض
        if (r.t < started.current - 2000 || r.t <= (seen.current[uid] ?? 0)) continue;
        if (Date.now() - r.t > 8000) { seen.current[uid] = r.t; continue; }
        seen.current[uid] = r.t;
        fresh.push({
          id: r.t + Math.random(),
          e: r.e,
          name: uid === myUid ? "أنت" : (v.name ?? "").split(" ")[0],
          x: 8 + Math.random() * 22,
        });
      }
      if (fresh.length) setItems((p) => [...p.slice(-12), ...fresh]);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, myUid]);

  useEffect(() => {
    if (!items.length) return;
    const t = setTimeout(() => setItems((p) => p.slice(1)), 2600);
    return () => clearTimeout(t);
  }, [items]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[26] overflow-hidden">
      {items.map((f) => (
        <span
          key={f.id}
          className="bz-react-float absolute bottom-4 flex flex-col items-center"
          style={{ insetInlineEnd: `${f.x}%` }}
        >
          <span className="text-[30px] leading-none drop-shadow">{f.e}</span>
          {f.name && (
            <span className="mt-0.5 max-w-[80px] truncate rounded-full bg-black/45 px-1.5 text-[10px] font-bold text-white">
              {f.name}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/** زرّ التفاعل: ضغطة تفتح صفّ الإيموجي، وضغطة على إيموجي ترسله. */
export function ReactionButton({ roomId, uid }: { roomId: string; uid?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (ev: PointerEvent) => { if (!wrap.current?.contains(ev.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  if (!uid) return null;
  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="تفاعل سريع"
        aria-expanded={open}
        className={`grid h-9 w-9 place-items-center rounded-full text-[18px] transition hover:bg-primary/10 ${open ? "bg-primary/10" : ""}`}
      >
        😊
      </button>
      {open && (
        <div className="absolute bottom-11 left-1/2 z-50 flex -translate-x-1/2 gap-1 rounded-2xl border border-border bg-surface p-1.5 shadow-xl">
          {REACTIONS.map((r) => (
            <button
              key={r.e}
              type="button"
              onClick={() => { sendReaction(roomId, uid, r.e); }}
              className="flex w-12 flex-col items-center rounded-xl py-1 transition hover:bg-primary/10 active:scale-90"
            >
              <span className="text-[22px] leading-none">{r.e}</span>
              <span className="mt-1 text-[9.5px] font-bold text-text-muted">{r.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
