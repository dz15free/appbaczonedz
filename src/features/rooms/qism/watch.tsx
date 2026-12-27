"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { onValue, push, ref, remove, set } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { toast } from "@/components/ui/toast";
import { addNotification, listenFriends, type Person } from "@/features/community/social";
import { tryPushNotification } from "@/lib/push";
import { videoStateFor, youtubeThumb, extractYouTubeId, type VideoState } from "@/features/video/video-url";
import { shortName } from "@/features/rooms/qism/short-name";
import { Glyph } from "@/features/rooms/qism/glyph";

/* ════════════════════════════════════════════════════════════
   غرفة المشاهدة — الفيديو فوق، وكلّ ما يخصّه تحته في الشاشة نفسها

   ما يُعرض الآن، من أعجبه، ما بعده، رابط الدعوة، من يدخل، والأصدقاء
   بضغطة. والتشغيل لصاحب الغرفة وحده: القائمة اقتراحات من الجميع.
   ════════════════════════════════════════════════════════════ */

export interface QueueItem { id: string; url: string; title?: string; uid: string; name?: string; at: number }

const mediaKey = (s: VideoState | null) => (s ? s.videoId ?? s.videoUrl ?? "" : "").slice(0, 500);

export function useWatch(roomId: string, uid: string, isOwner: boolean, enabled: boolean) {
  const [now, setNow] = useState<VideoState | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [likes, setLikes] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!enabled) return;
    const offs = [
      onValue(ref(rtdb, `roomLive/${roomId}/videoState`), (s) => setNow((s.val() as VideoState | null) ?? null), () => {}),
      onValue(ref(rtdb, `roomLive/${roomId}/watch/queue`), (s) => {
        const v = (s.val() as Record<string, Omit<QueueItem, "id">>) ?? {};
        setQueue(Object.entries(v).map(([id, x]) => ({ id, ...x })).sort((a, b) => a.at - b.at));
      }, () => {}),
      onValue(ref(rtdb, `roomLive/${roomId}/watch/likes`), (s) => setLikes((s.val() as Record<string, string>) ?? {}), () => {}),
    ];
    return () => { offs.forEach((u) => { if (typeof u === "function") u(); }); };
  }, [roomId, enabled]);

  const key = mediaKey(now);
  const liked = !!key && likes[uid] === key;
  const likeCount = key ? Object.values(likes).filter((v) => v === key).length : 0;
  const like = useCallback(() => {
    const r = ref(rtdb, `roomLive/${roomId}/watch/likes/${uid}`);
    (liked ? remove(r) : set(r, key)).catch(() => toast.error("لم يُحفظ. أعد المحاولة."));
  }, [roomId, uid, liked, key]);

  const drop = useCallback((id: string) => { remove(ref(rtdb, `roomLive/${roomId}/watch/queue/${id}`)).catch(() => {}); }, [roomId]);
  const play = useCallback((it: QueueItem) => {
    if (!isOwner) return;
    const next = videoStateFor(it.url, it.title);
    drop(it.id);
    if (next) void set(ref(rtdb, `roomLive/${roomId}/videoState`), next);
  }, [isOwner, roomId, drop]);
  const next = useCallback(() => { if (queue[0]) play(queue[0]); }, [queue, play]);
  const add = useCallback(async (url: string, name: string, title?: string) => {
    const u = /^https:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim().replace(/^http:\/\//i, "")}`;
    if (!videoStateFor(u)) throw new Error("bad");
    await set(push(ref(rtdb, `roomLive/${roomId}/watch/queue`)), { url: u.slice(0, 500), uid, name: name.slice(0, 80), at: Date.now(), ...(title ? { title: title.slice(0, 160) } : {}) });
  }, [roomId, uid]);

  const thumb = now?.sourceType === "youtube" && now.videoId ? youtubeThumb(now.videoId) : null;
  return { now, title: now?.title ?? "", thumb, queue, likeCount, liked, like, drop, play, next, add };
}
export type Watch = ReturnType<typeof useWatch>;

/* ── «يُعرض الآن» ── */
export function NowPlaying({ w, isOwner, ownerName, onQueue, onInvite, queueOpen }: {
  w: Watch; isOwner: boolean; ownerName: string; onQueue: () => void; onInvite: () => void; queueOpen: boolean;
}) {
  return (
    <div className="q-now">
      <div className="q-now-t">
        <strong>{w.now ? w.title || "فيديو الحصّة" : isOwner ? "اختر فيديو لنشاهده معاً" : "ننتظر اختيار الفيديو"}</strong>
        <span>{w.now ? (w.now.isPlaying ? "يُعرض الآن للجميع" : "متوقّف مؤقّتاً") : isOwner ? "ابحث في يوتيوب أو ألصق رابطاً" : `سيختاره ${ownerName}`}</span>
      </div>
      {w.now && (
        <button type="button" className="q-now-b" aria-pressed={w.liked} onClick={w.like} aria-label={`أعجبني${w.likeCount ? `، ${w.likeCount}` : ""}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill={w.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 11.500 19 15 12 20z" /></svg>
          {w.likeCount > 0 && <b>{w.likeCount}</b>}
        </button>
      )}
      {isOwner && w.queue.length > 0 && (
        <button type="button" className="q-now-b" onClick={w.next} aria-label={`الفيديو التالي: ${w.queue[0].title ?? "من القائمة"}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M15 12 5 5v14zM19 5v14" /></svg>
        </button>
      )}
      <button type="button" className="q-now-b" aria-expanded={queueOpen} onClick={onQueue} aria-label={`قائمة المشاهدة${w.queue.length ? `، ${w.queue.length}` : ""}`}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h10M18 14v8M14 18h8" transform="translate(0 -1)" /></svg>
        {w.queue.length > 0 && <b>{w.queue.length}</b>}
      </button>
      <button type="button" className="q-now-b" onClick={onInvite} aria-label="دعوة الأصدقاء"><Glyph name="group" /></button>
    </div>
  );
}

/* ── ما بعده ── */
export function WatchQueue({ w, isOwner, uid, name }: { w: Watch; isOwner: boolean; uid: string; name: string }) {
  const [link, setLink] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="q-queue">
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!link.trim()) return;
        w.add(link, name).then(() => { setLink(""); setErr(""); })
          .catch((x: Error) => setErr(x.message === "bad" ? "هذا الرابط غير صالح. انسخ رابط الفيديو كاملاً." : "لم يُضف الفيديو. أعد المحاولة."));
      }}>
        <input value={link} dir="ltr" inputMode="url" placeholder="رابط يوتيوب" aria-label="رابط الفيديو المقترح" onChange={(e) => setLink(e.target.value)} />
        <button type="submit" disabled={!link.trim()}>{isOwner ? "أضفه" : "اقترحه"}</button>
      </form>
      {err && <p role="alert">{err}</p>}
      {w.queue.length === 0 && <p>لا شيء بعد هذا الفيديو. ألصق رابطاً ليُعرض بعده.</p>}
      <ol>
        {w.queue.map((x) => {
          const id = extractYouTubeId(x.url);
          return (
            <li key={x.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {id ? <img src={youtubeThumb(id)} alt="" loading="lazy" /> : <i><Glyph name="play" /></i>}
              <div><strong>{x.title ?? "فيديو مقترح"}</strong><span>{x.uid === uid ? "من اقتراحك" : `من اقتراح ${x.name ?? "أحد الحاضرين"}`}</span></div>
              {isOwner && <button type="button" onClick={() => w.play(x)}>تشغيل</button>}
              {(isOwner || x.uid === uid) && <button type="button" className="q-now-b" onClick={() => w.drop(x.id)} aria-label="إزالة من القائمة"><Glyph name="x" size={17} /></button>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ── بطاقات الدعوة: تسبق الدردشة وتتحرّك معها ── */
export function WatchCards({ roomId, roomName, isPrivate, isOwner, me, inside, onPrivacy, onMore }: {
  roomId: string; roomName: string; isPrivate: boolean; isOwner: boolean; me: { uid: string; name: string }; inside: Set<string>; onPrivacy: () => void; onMore: () => void;
}) {
  const [friends, setFriends] = useState<Person[]>([]);
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => {
    const u = listenFriends(me.uid, setFriends);
    return () => { if (typeof u === "function") u(); };
  }, [me.uid]);
  const list = useMemo(() => friends.filter((f) => !inside.has(f.uid)).slice(0, 12), [friends, inside]);
  const url = typeof window === "undefined" ? "" : `${window.location.host}/rooms/${roomId}`;

  const share = async () => {
    const full = `${window.location.origin}/rooms/${roomId}`;
    if (navigator.share) { try { await navigator.share({ title: roomName, url: full }); } catch { /* أغلق نافذة المشاركة */ } return; }
    navigator.clipboard?.writeText(full).then(() => toast.success("نُسخ رابط الغرفة")).catch(() => toast.error("لم يُنسخ الرابط"));
  };
  const invite = async (f: Person) => {
    try {
      await addNotification(f.uid, { type: "room_invite", text: `${me.name} دعاك إلى غرفة «${roomName}»`, link: `/rooms/${roomId}` });
      tryPushNotification(f.uid, { title: "دعوة إلى المشاهدة", body: `${me.name} ينتظرك في «${roomName}»`, link: `/rooms/${roomId}` });
      setSent((s) => new Set(s).add(f.uid));
    } catch { toast.error("لم تصل الدعوة. أعد المحاولة."); }
  };

  return (
    <div className="q-wcards">
      <button type="button" className="q-wrow" onClick={share}>
        <Glyph name="link" size={22} /><span><strong>رابط الدعوة</strong><em dir="ltr">{url}</em></span><b>مشاركة</b>
      </button>
      {isOwner ? (
        <button type="button" className="q-wrow" onClick={onPrivacy}>
          <Glyph name={isPrivate ? "lock" : "door"} size={22} /><span><strong>{isPrivate ? "غرفة خاصّة" : "غرفة عامّة"}</strong><em>{isPrivate ? "يدخلها من ترسل له الرابط" : "تظهر في قائمة الغرف"}</em></span><b>تغيير</b>
        </button>
      ) : null}
      <div className="q-wfr">
        <strong>شاهدوا معاً</strong>
        <div>
          <button type="button" onClick={onMore}><i><Glyph name={isOwner ? "plus" : "group"} /></i><span>{isOwner ? "دعوة" : "الحاضرون"}</span></button>
          {list.map((f) => (
            <button key={f.uid} type="button" disabled={sent.has(f.uid)} onClick={() => void invite(f)} aria-label={sent.has(f.uid) ? `وصلت الدعوة إلى ${f.name}` : `دعوة ${f.name}`}>
              <LiveAvatar uid={f.uid} name={f.name} size="lg" />
              <span>{sent.has(f.uid) ? "وصلته" : shortName(f.name)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
