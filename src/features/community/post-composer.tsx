"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faGlobe, faImage, faLock, faPaperclip, faSpinner, faUserGroup, faVideo, faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { toast, errorText } from "@/components/ui/toast";
import { LiveAvatar } from "@/components/ui/live-avatar";
import { MentionInput } from "@/components/ui/mention-input";
import { authHeader } from "@/lib/firebase/auth-header";
import { prepareFile, prepareImagePair, type PreparedImage } from "@/lib/upload";
import { createPost, listenFriends, listTeachers, type Person } from "@/features/community/social";
import { GROUP_MENTIONS, audienceOf } from "@/features/community/group-mention";
import type { MentionMap } from "@/features/community/mentions";
import { isSupportedVideoUrl } from "@/features/community/post-media";

/* ════════════════════════════════════════════════════════════
   صندوق كتابة المنشور — واحد للمجتمع والرئيسية

   `compact` (الرئيسية): سطر واحد هادئ، والأدوات تظهر عند لمس الحقل.
   الحقل نفسه موجود من البداية ولا يُستبدل: في آيفون لا تُفتح لوحة
   المفاتيح إن رُكّز حقلٌ وُلد بعد اللمسة.
   ════════════════════════════════════════════════════════════ */

const MAX_IMAGES = 6;

export function PostComposer({ me, isAdmin, myRole, compact = false }: {
  me: Person; isAdmin: boolean; myRole?: string; compact?: boolean;
}) {
  const [open, setOpen] = useState(!compact);
  const [friends, setFriends] = useState<Person[]>([]);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const publishingRef = useRef(false);
  const [postSubject, setPostSubject] = useState("");
  /* الإدارة تشير إلى أيّ أستاذ ولو لم يكن صديقاً: تُنسّق معهم في المنشورات */
  const [teachers, setTeachers] = useState<Person[]>([]);
  useEffect(() => {
    if (!isAdmin || !open) return;
    let alive = true;
    void listTeachers().then((l) => { if (alive) setTeachers(l); }).catch(() => {});
    return () => { alive = false; };
  }, [isAdmin, open]);
  const mentionable = useMemo(() => {
    const seen = new Set([me.uid]);
    return [...friends, ...teachers].filter((p) => !seen.has(p.uid) && !!seen.add(p.uid));
  }, [friends, teachers, me.uid]);
  /* الأصدقاء للإشارة (@) — لا تُقرأ قائمتهم قبل أن يلمس الحقل */
  useEffect(() => {
    if (!open) return;
    const unsub = listenFriends(me.uid, setFriends);
    return () => { if (typeof unsub === "function") unsub(); };
  }, [me.uid, open]);
  const [pending, setPending] = useState<{ kind: "image" | "file"; dataUrl: string; name: string } | null>(null);
  const [pendingImages, setPendingImages] = useState<PreparedImage[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [showVideoField, setShowVideoField] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [visibility, setVisibility] = useState<"public" | "friends" | "private">("public");
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [mentions, setMentions] = useState<MentionMap>({});

  /* `?compose=1` يفتح المحرّر مباشرة — يأتي من زرّ «أضف منشوراً» في
     أدوات التدريس. بلا هذا يهبط الأستاذ على القائمة ويبحث عن الحقل. */
  useEffect(() => {
    if (compact || typeof window === "undefined") return;
    if (!new URLSearchParams(window.location.search).get("compose")) return;
    const t = window.setTimeout(() => {
      composerRef.current?.focus();
      composerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 250);
    return () => window.clearTimeout(t);
  }, [compact]);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setPreparing(true);
    try {
      const images = files.filter((f) => f.type.startsWith("image/"));
      const others = files.filter((f) => !f.type.startsWith("image/"));

      if (images.length) {
        const room = MAX_IMAGES - pendingImages.length;
        if (room <= 0) { toast.error(`الحد الأقصى ${MAX_IMAGES} صور في المنشور.`); return; }
        const prepared = await Promise.all(images.slice(0, room).map((f) => prepareImagePair(f)));
        setPendingImages((prev) => [...prev, ...prepared]);
      }
      // الملفات غير الصور تبقى على النظام القديم: مرفق واحد
      if (others.length) {
        const p = await prepareFile(others[0]);
        setPending({ kind: p.kind, dataUrl: p.dataUrl, name: p.name });
      }
    } catch (err) {
      toast.error(errorText(err, "فشل تجهيز الملف."));
    } finally {
      setPreparing(false);
    }
  }

  async function publish() {
    const vid = videoUrl.trim();
    if (vid && !isSupportedVideoUrl(vid)) {
      toast.error("رابط الفيديو غير مدعوم. استعمل يوتيوب أو Vimeo أو رابط ملف mp4.");
      return;
    }
    if (!text.trim() && !pending && !pendingImages.length && !vid) return;
    /* نقرتان سريعتان كانتا تنشران المنشور مرّتين: الحالة لا تتحدّث قبل النقرة الثانية */
    if (publishingRef.current) return;
    publishingRef.current = true;
    setPosting(true);
    const media = [
      ...(vid ? [{ kind: "video" as const, url: vid }] : []),
      ...pendingImages.map((i) => ({ kind: "image" as const, thumb: i.thumb, full: i.full, name: i.name, w: i.w, h: i.h })),
    ];
    try {
      const newPostId = await createPost(me.uid, me.name, text, pending ?? undefined, visibility, postSubject || undefined, myRole, media, mentions);

      /* إشارة جماعية (@الأساتذة، @التلاميذ، @الجميع): للإدارة، والخادم
         يتحقّق من الدور ومن النصّ. المنشور نُشر فعلاً، ففشل الإشعار
         يُقال ولا يُلغيه. */
      const group = isAdmin && visibility === "public" ? audienceOf(text) : null;
      if (group && newPostId) {
        void (async () => {
          const res = await fetch("/api/community/group-mention", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(await authHeader()) },
            body: JSON.stringify({ postId: newPostId }),
            keepalive: true,
          }).then((r) => (r.ok ? (r.json() as Promise<{ count?: number }>) : null)).catch(() => null);
          if (res?.count) toast.success(`وصل الإشعار إلى ${res.count} حساباً`);
          else toast.error("نُشر المنشور، لكن تعذّر إرسال الإشعار الجماعي.");
        })();
      }
      setText("");
      setMentions({});
      setPending(null);
      setPendingImages([]);
      setVideoUrl("");
      setVisibility("public");
      setPostSubject("");
      toast.success("نُشر منشورك ✓");
    } catch (err) {
      // بلا هذا كان الزرّ يبقى «جارٍ النشر» إلى الأبد عند أي فشل
      console.error("[BacZone] فشل النشر:", err);
      toast.error(errorText(err, "تعذّر نشر المنشور. تحقّق من اتصالك وحاول مجدداً."));
    } finally {
      publishingRef.current = false;
      setPosting(false);
    }
  }

  return (
      <div className="bz-v9-composer rounded-2xl border border-border bg-surface p-3 sm:p-4" onFocus={open ? undefined : () => setOpen(true)}>
        <div className="flex gap-3">
          <LiveAvatar uid={me.uid} name={me.name || "ط"} size="md" className="shrink-0" />
          {/* حقل يدعم الإشارة (@) — والمرشَّحون أصدقاؤك */}
          <div className="min-w-0 flex-1">
            <MentionInput
              textareaRef={composerRef}
              value={text}
              onChange={setText}
              onMentionsChange={setMentions}
              candidates={mentionable}
              groups={isAdmin ? GROUP_MENTIONS : undefined}
              rows={open ? 2 : 1}
              ariaLabel="اكتب منشوراً"
              placeholder={open ? "شارك سؤالاً أو فكرة أو ملخّصاً… واستعمل @ للإشارة" : "اكتب سؤالك أو شارك فكرة…"}
              className="block min-h-[44px] w-full resize-none bg-transparent pt-2 text-base outline-none placeholder:text-sm placeholder:text-text-muted sm:text-sm"
            />
          </div>
        </div>

        {/* إشارة جماعية — للإدارة، وفي المنشور العامّ وحده */}
        {open && isAdmin && visibility === "public" && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-bold text-text-muted">أشعِر:</span>
            {GROUP_MENTIONS.map((g) => {
              const on = text.includes(`@${g.name}`);
              return (
                <button key={g.audience} type="button" title={g.hint} aria-pressed={on}
                  onClick={() => setText((t) => on
                    ? t.replace(`@${g.name}`, "").replace(/ {2,}/g, " ").trimStart()
                    : `@${g.name} ${t}`)}
                  className={`min-h-9 rounded-full border px-3 text-[12px] font-bold transition ${
                    on ? "border-primary bg-primary text-white" : "border-border text-text-muted hover:border-primary hover:text-primary"
                  }`}>
                  @{g.name}
                </button>
              );
            })}
          </div>
        )}

        {/* معاينة المرفق */}
        {(pending || preparing) && (
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-background p-2 text-sm">
            {preparing ? (
              <span className="flex items-center gap-2 text-text-muted">
                <FontAwesomeIcon icon={faSpinner} className="h-3 w-3 animate-spin" /> جارٍ التجهيز...
              </span>
            ) : pending?.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pending.dataUrl} alt="" className="h-12 w-12 rounded object-cover" />
            ) : (
              <FontAwesomeIcon icon={faPaperclip} className="h-4 w-4 text-primary" />
            )}
            {pending && <span className="flex-1 truncate">{pending.name}</span>}
            {pending && (
              <button onClick={() => setPending(null)} aria-label="إزالة" className="text-danger">
                <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* معاينة الصور المختارة */}
        {pendingImages.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {pendingImages.map((img, i) => (
              <div key={i} className="relative h-20 w-20 overflow-hidden rounded-lg border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.thumb} alt="" className="h-full w-full object-cover" />
                <button
                  onClick={() => setPendingImages((p) => p.filter((_, j) => j !== i))}
                  aria-label="إزالة الصورة"
                  className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white"
                >
                  <FontAwesomeIcon icon={faXmark} className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
            <span className="self-end text-[11px] text-text-muted">{pendingImages.length}/{MAX_IMAGES}</span>
          </div>
        )}

        {/* رابط فيديو */}
        {showVideoField && (
          <div className="mt-2">
            <input
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="رابط يوتيوب أو Vimeo أو ملف mp4"
              dir="ltr"
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
            />
            <p className="mt-1 text-[10px] text-text-muted">
              الفيديو يُشارَك برابط ولا يُرفع — هذا يحافظ على سرعة المنصّة ويُبقيها مجانية.
            </p>
          </div>
        )}

        {/* صف الأدوات */}
        {open && <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-border pt-3">
          <input ref={imageInput} type="file" accept="image/*" multiple hidden onChange={pick} />
          <input ref={fileInput} type="file" hidden onChange={pick} />
          <button onClick={() => imageInput.current?.click()} aria-label="صور" title="إرفاق صور (حتى 6)"
            className="grid h-9 w-9 place-items-center rounded-lg text-text-muted transition hover:bg-primary/10 hover:text-primary">
            <FontAwesomeIcon icon={faImage} className="h-4 w-4" />
          </button>
          <button onClick={() => setShowVideoField((v) => !v)} aria-label="فيديو" title="إضافة فيديو برابط"
            className={`grid h-9 w-9 place-items-center rounded-lg transition hover:bg-primary/10 hover:text-primary ${
              showVideoField || videoUrl ? "bg-primary/10 text-primary" : "text-text-muted"
            }`}>
            <FontAwesomeIcon icon={faVideo} className="h-4 w-4" />
          </button>
          <button onClick={() => fileInput.current?.click()} aria-label="ملف" title="إرفاق ملف"
            className="grid h-9 w-9 place-items-center rounded-lg text-text-muted transition hover:bg-primary/10 hover:text-primary">
            <FontAwesomeIcon icon={faPaperclip} className="h-4 w-4" />
          </button>
          <div className="h-5 w-px bg-border" />
          {([
            { id: "public",  icon: faGlobe,     label: "عام" },
            { id: "friends", icon: faUserGroup, label: "أصدقاء" },
            { id: "private", icon: faLock,       label: "خاص" },
          ] as const).map((v) => (
            <button key={v.id} onClick={() => setVisibility(v.id)} aria-label={v.label} title={v.label}
              className={`grid h-9 w-9 place-items-center rounded-lg transition ${visibility === v.id ? "bg-gradient-primary text-white" : "text-text-muted hover:bg-primary/10 hover:text-primary"}`}>
              <FontAwesomeIcon icon={v.icon} className="h-3.5 w-3.5" />
            </button>
          ))}

          <select value={postSubject} onChange={(e) => setPostSubject(e.target.value)}
            className="ms-1 h-9 min-w-0 shrink grow basis-32 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
            title="فئة المنشور">
            <option value="">بدون فئة</option>
            {["اللغة العربية","العلوم الإسلامية","الرياضيات","علوم الطبيعة والحياة","العلوم الفيزيائية","الفلسفة","التاريخ والجغرافيا","اللغة الفرنسية","اللغة الإنجليزية","اللغة الأمازيغية","القانون","التسيير المحاسبي والمالي","الاقتصاد والمناجمنت","اللغة الإسبانية","اللغة الألمانية","اللغة الإيطالية","الهندسة الكهربائية","الهندسة الميكانيكية","هندسة الطرائق","الهندسة المدنية"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button onClick={publish} disabled={posting || (!text.trim() && !pending && !pendingImages.length && !videoUrl.trim())}
            aria-busy={posting}
            className="ms-1 h-9 shrink-0 rounded-lg bg-gradient-primary px-6 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-50">
            {posting ? <span className="inline-flex items-center gap-1.5"><span className="bz-spin" aria-hidden="true" />جارٍ النشر</span> : "نشر"}
          </button>
        </div>}
      </div>
  );
}
