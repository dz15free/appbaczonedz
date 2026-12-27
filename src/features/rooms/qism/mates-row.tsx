"use client";

import { useEffect, useRef, useState } from "react";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { Glyph } from "@/features/rooms/qism/glyph";
import { shortName } from "@/features/rooms/qism/short-name";
import type { PresenceMember } from "@/features/rooms/use-presence";
import { isStaffSeat, isTeacherRoom, studentsWord, type SeatRoom } from "@/features/rooms/attendance";
import type { RaisedHand } from "@/features/rooms/rooms";

/* الصفّ كما يراه التلميذ: من معه الآن، ومن رفع يده، ومن يتكلّم، ومن دخل للتوّ.
   صفّ واحد على الهاتف واللوحيّ، وبطاقة صغيرة فوق الكرّاس على الحاسوب.
   والأستاذ له الطاولات (desks) لأنّه يعطي الإذن منها. */

const FRESH = 6000;

/** من دخل بعدي: يظهر أوّلاً لثوانٍ ثمّ يأخذ مكانه */
function useFresh(uids: string[]) {
  const [fresh, setFresh] = useState<string[]>([]);
  const seen = useRef<Set<string> | null>(null);
  const born = useRef(Date.now());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const key = [...uids].sort().join("|");
  useEffect(() => {
    const now = new Set(key ? key.split("|") : []);
    const old = seen.current;
    seen.current = now;
    /* القائمة تصل دفعات عند الدخول: من كان هنا قبلي ليس جديداً */
    if (!old || Date.now() - born.current < 4000) return;
    const got = [...now].filter((u) => !old.has(u));
    if (!got.length) return;
    setFresh((f) => [...got, ...f.filter((u) => !got.includes(u))]);
    const t = setTimeout(() => { timers.current.delete(t); setFresh((f) => f.filter((u) => !got.includes(u))); }, FRESH);
    timers.current.add(t);
  }, [key]);
  useEffect(() => { const all = timers.current; return () => all.forEach(clearTimeout); }, []);
  return fresh;
}

export function MatesRow({ members, hands, mics, speaking, room, myUid, as = "row", onAll }: {
  members: PresenceMember[];
  hands: RaisedHand[];
  mics: Record<string, { on: boolean; allowed: boolean }>;
  speaking: Record<string, boolean>;
  room: SeatRoom;
  myUid: string;
  /** row: صفّ اللوحيّ بالأسماء. card: بطاقة الحاسوب، صور فقط. stack: صور متراكبة في سطر الأستاذ على الهاتف */
  as?: "row" | "card" | "stack";
  onAll: () => void;
}) {
  const mates = members.filter((m) => m.uid !== room.ownerId);
  /* قسم أستاذ: العدد للتلاميذ وحدهم، والأستاذ في بطاقته. غرفة زملاء: كلّ من فيها */
  const students = members.filter((m) => !isStaffSeat(m.uid, m, room)).length;
  const n = isTeacherRoom(room) ? students : members.length;
  const word = isTeacherRoom(room) ? studentsWord(n) : "في القسم";
  const fresh = useFresh(mates.filter((m) => m.uid !== myUid).map((m) => m.uid));
  const turn = new Map(hands.map((h, i) => [h.uid, i + 1]));
  const rank = (m: PresenceMember) =>
    fresh.includes(m.uid) ? 0 : turn.get(m.uid) ?? (mics[m.uid]?.on ? 500 : m.uid === myUid ? 2000 : 1000);
  const list = [...mates].sort((a, b) => rank(a) - rank(b) || a.joinedAt - b.joinedAt);
  const alone = !list.some((m) => m.uid !== myUid);
  /* الصفّ يُمرَّر، فلا حاجة إلى مئة صورة فيه: الباقي في القائمة الكاملة */
  const card = as !== "row", stack = as === "stack";
  const max = stack ? 3 : card ? (list.length > 6 ? 5 : 6) : 24;
  const shown = list.slice(0, max), rest = list.length - shown.length;
  const last = mates.find((m) => m.uid === fresh[0]);

  return (
    <div className="q-mates" data-v={as} data-tour="mates" role="group" aria-label={`في القسم الآن: ${n} ${word}`}>
      <button type="button" className="q-mates-n" onClick={onAll} aria-label={`كلّ الحاضرين، ${n} ${word}`}>
        <Glyph name="group" size={18} /><b>{n}</b><span>{word}</span>
      </button>
      {alone ? !stack && <p>لم يصل زملاؤك بعد. سيظهرون هنا.</p> : (
        <ul>
          {shown.map((m) => {
            const h = turn.get(m.uid), talk = !!mics[m.uid]?.on, me = m.uid === myUid;
            const say = [m.name, me && "أنت", h && `يد مرفوعة، الدور ${h}`, talk && "الميكروفون مفتوح"].filter(Boolean).join("، ");
            return (
              <li key={m.uid} data-talk={talk || undefined} data-loud={speaking[m.uid] || undefined} data-new={fresh.includes(m.uid) || undefined}>
                <button type="button" onClick={onAll} aria-label={say} title={card ? m.name : undefined}>
                  <i><LiveAvatar uid={m.uid} name={m.name} size="sm" />{h ? <b><Glyph name="hand" size={12} />{hands.length > 1 ? h : ""}</b> : null}</i>
                  <span dir="auto">{me ? "أنت" : shortName(m.name)}</span>
                </button>
              </li>
            );
          })}
          {rest > 0 && !stack && <li><button type="button" className="q-mates-more" onClick={onAll} aria-label={`${rest} غيرهم`}><bdi>+{rest}</bdi></button></li>}
        </ul>
      )}
      <span className="sr-only" aria-live="polite">{last ? `دخول جديد: ${last.name}` : ""}</span>
    </div>
  );
}
