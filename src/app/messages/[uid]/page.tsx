"use client";

import { toast, errorText } from "@/components/ui/toast";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { RichText } from "@/components/ui/linkify";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight, faPaperPlane, faImage, faPaperclip, faSpinner,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/features/auth/auth-provider";
import { useProfile } from "@/features/auth/use-profile";
import { AppShell } from "@/components/app-shell";
import { LiveAvatar } from "@/components/ui/live-avatar";
import {
  listenDM, sendDM, sendDMAttachment, getDMAttachment, getUserName,
  listenNotifications, markNotificationsRead,
  type DMMessage, type Person,
} from "@/features/community/social";
import { playMessageSound } from "@/lib/sound";
import { prepareFile } from "@/lib/upload";
import { FileViewer } from "@/features/files/file-viewer";
import { FileCard } from "@/features/files/file-card";
import { loginHrefFor } from "@/features/auth/use-require-auth";
import { CodeTicket, splitCode } from "@/features/paid/code-ticket";
import { ApproveBar } from "@/features/paid/approve-bar";
import { parseThreadUid, listenSupportMessages, sendSupportMessage } from "@/features/support/admin-chat";

/* مرفق محادثة — يُحمَّل عند العرض */
function DMAttachment({
  meUid, otherUid, msg, pay, onZoom,
}: {
  pay?: boolean;
  meUid: string; otherUid: string; msg: DMMessage; onZoom: (url: string, name: string) => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const id = msg.attachmentId;
  const isImage = msg.type === "image";

  useEffect(() => {
    let alive = true;
    // الملفّ يُجلب عند الضغط عليه (FileCard)، والصورة وحدها تُعرض مباشرة
    if (id && isImage) getDMAttachment(meUid, otherUid, id, pay).then((d) => alive && setDataUrl(d));
    return () => { alive = false; };
  }, [meUid, otherUid, id, isImage, pay]);

  if (!isImage)
    return <FileCard name={msg.fileName || "ملفّ"} load={() => (id ? getDMAttachment(meUid, otherUid, id, pay) : Promise.resolve(null))} className="min-w-[15rem] text-text-primary" />;

  if (!dataUrl) return <div className="h-44 w-56 max-w-full animate-pulse rounded-2xl bg-border" />;

  return (
    <button onClick={() => onZoom(dataUrl, msg.fileName || "image")} aria-label="تكبير الصورة" className="block overflow-hidden rounded-2xl border border-border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img decoding="async" src={dataUrl} alt={msg.fileName || ""} className="max-h-80 w-auto max-w-full object-cover sm:max-w-[18rem]" />
    </button>
  );
}

export default function DMPage() {
  const { uid: rawUid } = useParams<{ uid: string }>();
  // خيط الدفع يُخزَّن بمفتاح ينتهي بـ _pay — نفكّه لنعرف الطرف الآخر والخيط معاً
  const { uid: otherUid, kind: chatKind } = parseThreadUid(rawUid);
  const isPayThread = chatKind === "payment";
  const router = useRouter();
  const { user, loading } = useAuth();
  const profile = useProfile(user?.uid);
  const [otherName, setOtherName] = useState("تلميذ");
  const [messages, setMessages] = useState<DMMessage[]>([]);
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const initialized = useRef(false);
  const lastCount = useRef(0);

  useEffect(() => {
    if (!loading && !user) router.replace(loginHrefFor(window.location.pathname, window.location.search));
  }, [loading, user, router]);

  useEffect(() => {
    // الاسم يأتي من الرابط مباشرة (الأكثر موثوقية)، وإلا نجلبه
    const fromUrl = new URLSearchParams(window.location.search).get("name");
    if (fromUrl) setOtherName(fromUrl);
    else getUserName(otherUid).then((n) => n && setOtherName(n));
  }, [otherUid]);

  useEffect(() => {
    if (!user) return;
    if (isPayThread) {
      const unsub = listenSupportMessages(otherUid, user.uid, "payment", (msgs) =>
        setMessages(msgs.map((m) => ({ ...m }) as DMMessage))
      );
      return () => { if (typeof unsub === "function") unsub(); };
    }
    const unsub = listenDM(user.uid, otherUid, (msgs) => {
      setMessages(msgs);
      if (initialized.current && msgs.length > lastCount.current) {
        const latest = msgs[msgs.length - 1];
        if (latest && latest.senderId !== user.uid) playMessageSound();
      }
      lastCount.current = msgs.length;
      initialized.current = true;
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, otherUid]);

  /* المحادثة مفتوحة ⇒ إشعارات رسائل هذا الشخص مقروءة (ما سبق وما يصل
     الآن). الإشعار هو سجلّ القراءة الوحيد للمحادثات، ومنه يحسب التطبيق
     عدّاد «الرسائل»؛ فما يُقرأ هنا لا يبقى جديداً في الهاتف. */
  useEffect(() => {
    if (!user || isPayThread) return;
    const prefix = `/messages/${otherUid}`;
    const unsub = listenNotifications(user.uid, (list) => {
      const ids = list
        .filter((n) => !n.read && n.type === "dm" &&
          (n.link === prefix || n.link?.startsWith(`${prefix}?`)))
        .map((n) => n.id);
      if (ids.length) void markNotificationsRead(user.uid, ids).catch(() => {});
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [user, otherUid, isPayThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    if (!text.trim() || !user) return;
    const me: Person = { uid: user.uid, name: profile?.name || user.displayName || "تلميذ" };
    const other: Person = { uid: otherUid, name: otherName };
    setText("");
    if (isPayThread) {
      await sendSupportMessage(me, otherUid, otherName, "payment", text);
      return;
    }
    await sendDM(me, other, text);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    setUploading(true);
    try {
      const prepared = await prepareFile(file);
      const me: Person = { uid: user.uid, name: profile?.name || user.displayName || "تلميذ" };
      const other: Person = { uid: otherUid, name: otherName };
      if (isPayThread) {
        await sendSupportMessage(me, otherUid, otherName, "payment", "مرفق:", { kind: prepared.kind, dataUrl: prepared.dataUrl, name: prepared.name });
        return;
      }
      await sendDMAttachment(me, other, { kind: prepared.kind, dataUrl: prepared.dataUrl, name: prepared.name });
    } catch (err) {
      toast.error(errorText(err, "فشل الرفع."));
    } finally {
      setUploading(false);
    }
  }

  if (loading || !user) return <div className="p-10 text-center text-text-muted">جارٍ التحميل...</div>;

  return (
    <AppShell>
      <div className="bz-v9-social mx-auto flex h-[calc(100dvh-9rem)] max-w-2xl flex-col px-3 lg:h-[calc(100dvh-4.5rem)]">
        <div className="flex items-center gap-3 border-b border-border py-3">
          <button onClick={() => router.back()} aria-label="رجوع" className="text-text-muted hover:text-primary">
            <FontAwesomeIcon icon={faArrowRight} className="h-5 w-5" />
          </button>
          <LiveAvatar uid={otherUid} name={otherName} size="md" className="shrink-0" />
          <span className="truncate font-bold">{otherName}</span>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto py-3">
          {messages.map((m) => {
            const mine = m.senderId === user.uid;
            const isAttachment = m.type === "image" || m.type === "file";
            const { body, code } = splitCode(m.text);
            return (
              <div key={m.id} className={`flex flex-col gap-2 ${mine ? "items-end" : "items-start"}`}>
                {isAttachment ? (
                  <DMAttachment
                    meUid={user.uid}
                    otherUid={otherUid}
                    msg={m}
                    pay={isPayThread}
                    onZoom={(url, name) => setLightbox({ url, name })}
                  />
                ) : (<>
                  {(body || !code) && (
                  <div
                    className={`bz-v9-bubble ${mine ? "is-mine" : "is-theirs"} max-w-[85%] break-words rounded-lg px-3 py-2 text-sm sm:max-w-[75%] ${
                      mine ? "bg-gradient-primary text-white" : "border border-border bg-surface"
                    }`}
                  >
                    <RichText text={body} compact />
                  </div>)}
                  {code && <CodeTicket code={code} />}
                </>)}
              </div>
            );
          })}
          {messages.length === 0 && <p className="py-8 text-center text-sm text-text-muted">ابدأ المحادثة 👋</p>}
          <div ref={bottomRef} />
        </div>

        {isPayThread && profile?.role === "admin" && (
          <ApproveBar me={{ uid: user.uid, name: profile.name || "الإدارة" }} other={{ uid: otherUid, name: otherName }}
            texts={messages.filter((m) => m.senderId === otherUid).map((m) => m.text ?? "")} />
        )}

        {/* شريط الإدخال */}
        <div className="bz-v9-chatbar flex items-center gap-1.5 border-t border-border py-3 sm:gap-2">
          <input ref={imageInput} type="file" accept="image/*" hidden onChange={handleUpload} />
          <input ref={fileInput} type="file" hidden onChange={handleUpload} />
          <button
            onClick={() => imageInput.current?.click()}
            disabled={uploading}
            aria-label="إرسال صورة"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-text-muted hover:bg-primary/10 hover:text-primary disabled:opacity-50"
          >
            <FontAwesomeIcon icon={uploading ? faSpinner : faImage} className={`h-4 w-4 ${uploading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
            aria-label="إرسال ملف"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-text-muted hover:bg-primary/10 hover:text-primary disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faPaperclip} className="h-4 w-4" />
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="اكتب رسالتك..."
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
          <button onClick={send} disabled={!text.trim()} aria-label="إرسال" className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-gradient-primary text-white disabled:opacity-50">
            <FontAwesomeIcon icon={faPaperPlane} className="h-4 w-4 -scale-x-100" />
          </button>
        </div>
      </div>

      {/* عارض الصور المكبّر */}
      {lightbox && (
        <FileViewer dataUrl={lightbox.url} name={lightbox.name} onClose={() => setLightbox(null)} />
      )}
    </AppShell>
  );
}
