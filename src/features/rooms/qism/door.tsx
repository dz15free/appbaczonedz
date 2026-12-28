"use client";

import { OwnerRoleTag, useOwnerIsTeacher } from "@/features/rooms/use-room-roles";
import { useEffect, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { subjectName } from "@/lib/constants";
import { listenUpcomingSessions, type Room } from "@/features/rooms/rooms";
import { unlockAudio } from "@/features/voice/voice-manager";
import { Glyph } from "@/features/rooms/qism/glyph";
import { Recordings } from "@/features/rooms/recording/recordings";

/* ════════════════════════════════════════════════════════════
   باب القسم

   ضغطة الدخول هي التي تسمح للمتصفّح بتشغيل الصوت (iPhone خصوصاً)،
   فلا يدخل أحد إلى حصّة صامتة. ومن خرج وعاد في الساعة نفسها، أو حدّث
   الصفحة، يدخل مباشرة.
   ════════════════════════════════════════════════════════════ */

type Mic = "ok" | "denied" | "ask" | "none";

export function Door({ room, name, mine, onEnter, onBack }: { room: Room; name: string; /** صاحب الغرفة أمام بابه: كلام له لا للتلميذ */ mine?: boolean; onEnter: () => void; onBack: () => void }) {
  const [mic, setMic] = useState<Mic>("ask");
  const [online, setOnline] = useState<boolean | null>(null);
  const [slow, setSlow] = useState(false);
  const [here, setHere] = useState<boolean | null>(null);
  const [status, setStatus] = useState("available");
  const [startAt, setStartAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const stopMic = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) { setMic("none"); return; }
    navigator.permissions?.query({ name: "microphone" as PermissionName })
      .then((p) => setMic(p.state === "granted" ? "ok" : p.state === "denied" ? "denied" : "ask")).catch(() => {});
    const c = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
    if (c?.effectiveType && /2g|3g/.test(c.effectiveType)) setSlow(true);
    return () => stopMic.current?.();
  }, []);
  useEffect(() => {
    const u = onValue(ref(rtdb, ".info/connected"), (s) => setOnline(s.val() === true));
    return () => { if (typeof u === "function") u(); };
  }, []);
  /* هل الأستاذ في القسم الآن؟ يُعرف قبل الدخول */
  useEffect(() => {
    const a = onValue(ref(rtdb, `presence/${room.id}/${room.ownerId}`), (s) => setHere(s.exists()), () => {});
    const b = onValue(ref(rtdb, `roomLive/${room.id}/ownerStatus`), (s) => setStatus(String(s.val() ?? "available")), () => {});
    return () => { for (const u of [a, b]) if (typeof u === "function") u(); };
  }, [room.id, room.ownerId]);
  useEffect(() => {
    const u = listenUpcomingSessions((list) => {
      setStartAt(list.find((x) => x.roomId === room.id)?.scheduledAt ?? null);
    });
    return () => { if (typeof u === "function") u(); };
  }, [room.id]);
  useEffect(() => {
    if (!startAt) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [startAt]);

  async function testMic() {
    if (stopMic.current) { stopMic.current(); return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMic("ok");
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const cx = new AC();
      const an = cx.createAnalyser();
      an.fftSize = 512;
      cx.createMediaStreamSource(st).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const t = window.setInterval(() => {
        an.getByteTimeDomainData(buf);
        let m = 0;
        for (const v of buf) m = Math.max(m, Math.abs(v - 128));
        setLevel(Math.min(1, m / 60));
        if (m > 12) setHeard(true);
      }, 90);
      const end = window.setTimeout(() => stopMic.current?.(), 12_000);
      stopMic.current = () => {
        window.clearInterval(t); window.clearTimeout(end);
        st.getTracks().forEach((x) => x.stop());
        void cx.close().catch(() => {});
        stopMic.current = null;
        setLevel(0);
      };
    } catch (e) { setMic((e as Error)?.name === "NotFoundError" ? "none" : "denied"); }
  }

  const left = startAt ? Math.floor((startAt - now) / 1000) : 0;
  const soon = left > 0 && left < 86_400;
  const p2 = (n: number) => String(n).padStart(2, "0");
  const clock = left >= 3600 ? `${p2(Math.floor(left / 3600))}:${p2(Math.floor((left % 3600) / 60))}` : `${p2(Math.floor(left / 60))}:${p2(left % 60)}`;
  const subject = room.subject ? subjectName(room.subject) : "";
  const teacherRoom = useOwnerIsTeacher(room);

  return (
    <main className="q-room q-door">
      <button type="button" className="q-door-back" onClick={onBack}><Glyph name="out" />كلّ الغرف</button>
      <div className="q-door-board">
        {soon ? <><span className="q-ch-b">تبدأ الحصّة بعد</span><strong dir="ltr" className="q-door-clock">{clock}</strong></> : <span className="q-ch-b">{subject || (mine ? "قسمك جاهز" : "مرحباً بك")}</span>}
        <h1>{room.name}</h1>
        <span>{mine ? "جرّب صوتك، ثمّ ابدأ" : "حضّر كرّاساً وقلماً"}</span>
      </div>
      <section className="q-door-side">
        <div className="q-door-who">
          <LiveAvatar uid={room.ownerId} name={room.ownerName || "؟"} size="lg" />
          <div><strong>{room.ownerName || "صاحب القسم"} <OwnerRoleTag role={room.ownerRole} uid={room.ownerId} /></strong>{mine ? <span>هذا قسمك</span> : <span>{here === null ? subject : <b className="q-pres" data-s={!here ? "out" : status === "busy" || status === "brb" ? status : "in"}>{!here ? "خارج القسم الآن" : status === "brb" ? "عودة بعد قليل" : status === "busy" ? "انشغال قصير" : "في القسم الآن"}</b>}</span>}</div>
        </div>
        <ul>
          <li>
            <Glyph name="mic" />
            <span>
              {mic === "none" ? "لا يوجد ميكروفون في هذا الجهاز. يمكنك المتابعة والكتابة."
                : mic === "denied" ? "الميكروفون ممنوع لهذا الموقع. تسمح به من إعدادات المتصفّح، ويمكنك الدخول بدونه."
                : heard ? "الميكروفون يعمل، ويبقى مغلقاً عند الدخول." : mic === "ok" ? "الميكروفون جاهز، ويبقى مغلقاً عند الدخول." : "الميكروفون يبقى مغلقاً عند الدخول."}
            </span>
            {mic !== "none" && mic !== "denied" && (
              <button type="button" className="q-mini" onClick={testMic}>
                {stopMic.current ? <i className="q-lvl"><b style={{ transform: `scaleX(${level})` }} /></i> : "جرّبه"}
              </button>
            )}
          </li>
          <li><Glyph name="wifi" /><span>{online === null ? "نتحقّق من الاتّصال…" : online ? (slow ? "الشبكة ضعيفة: الصوت والسبورة لهما الأولوية." : "الاتّصال جيّد.") : "لا يوجد اتّصال بعد. نعيد المحاولة تلقائياً."}</span></li>
        </ul>
        <button
          type="button"
          className="q-btn q-primary q-door-go"
          onClick={() => { stopMic.current?.(); try { unlockAudio(); } catch { /* يبقى زرّ الصوت في الداخل */ } onEnter(); }}
        >
          ادخل إلى القسم
        </button>
        {!mine && <p>تدخل باسم {name}.</p>}
        {teacherRoom && <Recordings roomId={room.id} subject={room.subject} title="حصص مسجّلة" bare />}
      </section>
    </main>
  );
}

const K = (id: string) => `bz-qism-in-${id}`;
export function wasInside(roomId: string): boolean {
  try { return Date.now() - Number(sessionStorage.getItem(K(roomId)) || 0) < 3_600_000; } catch { return false; }
}
export function markInside(roomId: string) { try { sessionStorage.setItem(K(roomId), String(Date.now())); } catch { /* لا بأس */ } }
