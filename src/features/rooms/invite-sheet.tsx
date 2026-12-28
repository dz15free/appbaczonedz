"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass, faCheck, faPaperPlane, faXmark, faCircleCheck, faCopy, faShareNodes,
} from "@fortawesome/free-solid-svg-icons";
import { toast } from "@/components/ui/toast";
import { bzPrompt } from "@/components/ui/confirm";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { listenFriends, addNotification, type Person } from "@/features/community/social";
import { tryPushNotification } from "@/lib/push";

/* ════════════════════════════════════════════════════════════
   دعوة الأصدقاء إلى الغرفة

   لم تكن هناك دعوة في المنصّة إطلاقاً: الطريقة الوحيدة لجمع تلاميذَ في
   غرفة كانت `shareRoomLink()` — نسخُ الرابط ثم إرساله بنفسك في تطبيق
   آخر. أستاذٌ عنده أربعون تلميذاً كان عليه أربعون لصقة.

   ── قرارات ثلاثة، ولكلٍّ سببه ──

   ١) **الدعوة إشعار، لا عقدة جديدة في قاعدة البيانات.**
      عقدة `roomInvites` تستلزم سطراً في قواعد RTDB، وتغيير القواعد
      ممنوع في هذه المرحلة. و`notifications/$uid` مسموح الكتابة فيه
      لأيّ مستخدم مصادَق — فالدعوة تصل بلا تغيير قاعدة واحدة. ومعها
      إشعار الهاتف، وهو ما يصل التلميذ فعلاً وتطبيقه مغلق.

   ٢) **للمالك والمشرفين وحدهم.**
      «يدعو الأستاذ تلاميذه ومالك الغرفة أصدقاءه» — ولو أتحنا الدعوة لكل
      من في الغرفة لصارت أداة إزعاج جماعيّ: أربعون مشاركاً × قائمة
      أصدقاء كلٍّ منهم.

   ٣) **إرسال متسلسل بخمسة معاً لا بدفعة واحدة.**
      «تحديد الكل» على مئة صديق يعني مئة كتابة. دفعةٌ واحدة تُحدث
      انفجار طلبات قد يخنق اتصال الهاتف على 3G ويُسقط بعضها بصمت.
      فنُرسل على أفواج ونُظهر التقدّم — والتلميذ يرى ما وصل وما بقي.

   ── التجربة ──
   القائمة تُصفَّى بالبحث، و«تحديد الكل» يعمل على **المعروض** لا على
   الكلّ: من بحث عن «رياضيات» ثمّ ضغط «تحديد الكل» يقصد نتائج بحثه.
   وهذا أكثر ما يُخطئ فيه هذا النوع من الواجهات.
   ════════════════════════════════════════════════════════════ */

/** كم دعوة تُرسل معاً */
const BATCH = 5;

export function InviteSheet({
  open,
  onClose,
  roomId,
  roomName,
  path,
}: {
  open: boolean;
  onClose: () => void;
  roomId: string;
  roomName: string;
  /** رابط آخر غير رابط الغرفة: صفحة البيع للغرفة المدفوعة */
  path?: string;
}) {
  const { user } = useAuth();
  const profile = useProfile(user?.uid);
  const [friends, setFriends] = useState<Person[]>([]);
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(0);
  const [sentCount, setSentCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(0);
  /* من دُعي في هذه الجلسة — فلا يُدعى مرّتين بالخطأ */
  const invited = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!open || !user) return;
    const unsub = listenFriends(user.uid, setFriends);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [open, user]);

  /* إعادة التصفير عند كل فتح: درجٌ يُفتح على تحديد قديم يُرسل دعوات
     لم يقصدها المستخدم. */
  useEffect(() => {
    if (open) return;
    setTerm(""); setPicked(new Set()); setSending(false);
    setDone(0); setSentCount(null); setFailed(0);
  }, [open]);

  const shown = useMemo(() => {
    const t = term.trim().toLowerCase();
    const list = t ? friends.filter((f) => f.name.toLowerCase().includes(t)) : friends;
    return [...list].sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }, [friends, term]);

  const selectable = shown.filter((f) => !invited.current.has(f.uid));
  const allShownPicked = selectable.length > 0 && selectable.every((f) => picked.has(f.uid));

  function toggle(uid: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
  }

  /* «تحديد الكل» يعمل على المعروض بعد البحث لا على القائمة كلّها */
  function toggleAll() {
    setPicked((prev) => {
      const next = new Set(prev);
      if (allShownPicked) selectable.forEach((f) => next.delete(f.uid));
      else selectable.forEach((f) => next.add(f.uid));
      return next;
    });
  }

  /* الرابط أوّلاً: تلاميذ الأستاذ في مجموعة واتساب أو تيليغرام، لا في قائمة
     أصدقائه. كانت النافذة تقول «انسخ الرابط» ولا رابط فيها. */
  const url = typeof window === "undefined" ? "" : `${window.location.origin}${path ?? `/rooms/${roomId}`}`;
  const copy = () => {
    const ask = () => void bzPrompt({ title: "رابط القسم", defaultValue: url, readOnly: true });
    if (!navigator.clipboard) { ask(); return; }
    navigator.clipboard.writeText(url).then(() => toast.success("نُسخ الرابط")).catch(ask);
  };
  const share = () => {
    if (navigator.share) { navigator.share({ title: roomName, text: `ادخل إلى القسم: ${roomName}`, url }).catch(() => {}); return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(`ادخل إلى القسم: ${roomName}\n${url}`)}`, "_blank", "noopener");
  };
  const canShare = typeof navigator !== "undefined" && !!navigator.share;

  async function send() {
    if (!user || picked.size === 0 || sending) return;
    const me = profile?.name || user.displayName || "صديقك";
    const targets = [...picked];
    setSending(true); setDone(0); setFailed(0);

    let okCount = 0;
    let failCount = 0;
    for (let i = 0; i < targets.length; i += BATCH) {
      const chunk = targets.slice(i, i + BATCH);
      const results = await Promise.allSettled(
        chunk.map(async (uid) => {
          await addNotification(uid, {
            type: "room_invite",
            text: `${me} دعاك إلى غرفة «${roomName}»`,
            link: `/rooms/${roomId}`,
          });
          /* إشعار الهاتف لا يُنتظر: فشله لا يُلغي الدعوة الواصلة */
          tryPushNotification(uid, {
            title: "دعوة إلى غرفة دراسة 📚",
            body: `${me} دعاك إلى «${roomName}»`,
            link: `/rooms/${roomId}`,
          });
          invited.current.add(uid);
        }),
      );
      okCount += results.filter((r) => r.status === "fulfilled").length;
      failCount += results.filter((r) => r.status === "rejected").length;
      setDone(Math.min(i + chunk.length, targets.length));
    }

    setSentCount(okCount);
    setFailed(failCount);
    setPicked(new Set());
    setSending(false);
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="الدعوة إلى القسم">
      <div className="space-y-3">
        <div className="rounded-2xl bg-primary/[0.07] p-3">
          <p dir="ltr" className="select-all truncate rounded-xl bg-surface px-3 py-2.5 text-center text-[14px] font-semibold text-text">{url.replace(/^https?:\/\//, "")}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={share} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[15px] font-bold text-white transition active:scale-[0.98]">
              <FontAwesomeIcon icon={faShareNodes} className="h-4 w-4" />{canShare ? "إرسال الرابط" : "إرسال في واتساب"}
            </button>
            <button type="button" onClick={copy} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-surface px-5 text-[15px] font-bold text-primary transition active:scale-[0.98]">
              <FontAwesomeIcon icon={faCopy} className="h-4 w-4" />نسخ
            </button>
          </div>
        </div>
        {friends.length > 0 && <p className="px-1 pt-1 text-[14px] font-bold text-text">أو ادعُ أصدقاءك في المنصّة</p>}

        {/* نتيجة الإرسال — تبقى ظاهرة حتى يُغلق الدرج */}
        {sentCount !== null && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3 text-[13px] font-bold ${
              failed
                ? "border-amber-400/40 bg-amber-400/10 text-amber-700"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
            }`}
            role="status"
          >
            <FontAwesomeIcon icon={faCircleCheck} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              وصلت الدعوة إلى {sentCount} {sentCount === 1 ? "صديق" : "أصدقاء"}.
              {failed > 0 && ` وتعذّر إرسال ${failed} — أعد المحاولة.`}
            </span>
          </div>
        )}

        {friends.length === 0 ? (
          <p className="px-1 pb-1 text-[13.5px] leading-relaxed text-text-muted">
            أرسل الرابط إلى تلاميذك في واتساب أو تيليغرام. وأصدقاؤك في المنصّة تدعوهم من هنا بضغطة: <Link href="/community?tab=people" onClick={onClose} className="font-bold text-primary underline underline-offset-4">أضف أصدقاء</Link>.
          </p>
        ) : (
          <>
            {/* البحث + تحديد الكل */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="pointer-events-none absolute inset-y-0 end-3 my-auto h-3.5 w-3.5 text-text-muted"
                />
                <input
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="ابحث في أصدقائك…"
                  aria-label="ابحث في أصدقائك"
                  className="h-10 w-full rounded-lg border border-border bg-background pe-9 ps-3 text-[13px] outline-none focus:border-primary"
                />
              </div>
              <button
                onClick={toggleAll}
                disabled={selectable.length === 0 || sending}
                className="min-h-10 shrink-0 whitespace-nowrap rounded-lg border border-border px-3 text-[12.5px] font-extrabold text-text-muted transition hover:border-primary/40 hover:text-primary disabled:opacity-40"
              >
                {allShownPicked ? "إلغاء التحديد" : "تحديد الكل"}
              </button>
            </div>

            {term && (
              <p className="text-[13px] text-text-muted">
                «تحديد الكل» يشمل نتائج البحث المعروضة ({selectable.length}) فقط.
              </p>
            )}

            {/* القائمة — ارتفاع محدود فيبقى زرّ الإرسال ظاهراً على الهاتف */}
            <div className="max-h-[46vh] overflow-y-auto rounded-xl border border-border">
              {shown.length === 0 ? (
                <p className="p-4 text-center text-[13px] text-text-muted">لا نتائج لبحثك.</p>
              ) : (
                <ul>
                  {shown.map((f) => {
                    const already = invited.current.has(f.uid);
                    const on = picked.has(f.uid);
                    return (
                      <li key={f.uid} className="border-b border-border last:border-b-0">
                        <button
                          onClick={() => !already && toggle(f.uid)}
                          disabled={already || sending}
                          aria-pressed={on}
                          className={`flex w-full items-center gap-2.5 p-2.5 text-start transition ${
                            already ? "opacity-50" : "hover:bg-primary/[0.04]"
                          }`}
                        >
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                              on
                                ? "border-primary bg-primary text-white"
                                : "border-border bg-background"
                            }`}
                          >
                            {on && <FontAwesomeIcon icon={faCheck} className="h-2.5 w-2.5" />}
                          </span>
                          <LiveAvatar uid={f.uid} name={f.name} size="sm" />
                          <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-text">
                            {f.name}
                          </span>
                          {already && (
                            <span className="shrink-0 text-[13px] font-bold text-emerald-600">
                              دُعي
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* الإرسال */}
            <div className="flex items-center gap-2">
              <button
                onClick={send}
                disabled={picked.size === 0 || sending}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-primary px-4 text-[13.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-45"
              >
                <FontAwesomeIcon icon={sending ? faPaperPlane : faPaperPlane} className="h-4 w-4" />
                {sending
                  ? `يُرسل… ${done}/${picked.size || done}`
                  : picked.size === 0
                    ? "اختر من تدعوه"
                    : `أرسل الدعوة (${picked.size})`}
              </button>
              {picked.size > 0 && !sending && (
                <button
                  onClick={() => setPicked(new Set())}
                  aria-label="إلغاء التحديد"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-text-muted transition hover:border-danger/40 hover:text-danger"
                >
                  <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
