"use client";

import { toast, errorText } from "@/components/ui/toast";
import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPaperPlane,
  faImage,
  faPaperclip,
  faDownload,
  faXmark,
  faFile,
  faSpinner,
  faTrash,
  faArrowDown,
} from "@fortawesome/free-solid-svg-icons";
import {
  listenMessages,
  sendMessage,
  sendAttachment,
  getAttachment,
  deleteRoomMessage,
  type ChatMessage,
} from "@/features/rooms/rooms";
import { useAuth } from "@/features/auth/auth-provider";
import { playMessageSound } from "@/lib/sound";
import { prepareFile } from "@/lib/upload";
import { FileViewer } from "@/features/files/file-viewer";
import { ImageZoom } from "@/components/ui/image-zoom";
import { useTypingIndicator, TypingIndicator } from "@/features/rooms/typing-indicator";
import { RichText } from "@/components/ui/linkify";

// مرفق يُحمَّل عند العرض فقط (يبقي الدردشة خفيفة)
function Attachment({
  roomId,
  msg,
  onZoom,
}: {
  roomId: string;
  msg: ChatMessage;
  onZoom: (url: string, name: string) => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [viewFile, setViewFile] = useState(false);

  useEffect(() => {
    let alive = true;
    if (msg.attachmentId) getAttachment(roomId, msg.attachmentId).then((d) => alive && setDataUrl(d));
    return () => {
      alive = false;
    };
  }, [roomId, msg.attachmentId]);

  if (!dataUrl)
    return (
      <div className="mt-1 flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm text-text-muted">
        <FontAwesomeIcon icon={faSpinner} className="h-3 w-3 animate-spin" />
        جارٍ التحميل...
      </div>
    );

  if (msg.type === "image")
    return (
      <button
        onClick={() => onZoom(dataUrl, msg.fileName || "image")}
        className="mt-1 overflow-hidden rounded-md border border-border"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading="lazy" decoding="async" src={dataUrl} alt={msg.fileName || ""} className="max-h-48 max-w-[12rem] object-cover" />
      </button>
    );

  return (
    <>
      <button
        onClick={() => setViewFile(true)}
        className="mt-1 flex max-w-[85%] items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:border-primary"
      >
        <FontAwesomeIcon icon={faFile} className="h-4 w-4 text-primary" />
        <span className="truncate">{msg.fileName || "ملف"}</span>
        <span className="text-xs text-text-muted">عرض</span>
      </button>
      {viewFile && <FileViewer dataUrl={dataUrl} name={msg.fileName || "ملف"} onClose={() => setViewFile(false)} />}
    </>
  );
}

export function ChatPanel({ roomId, isOwner = false, canModerate = false, lead, start }: {
  roomId: string;
  isOwner?: boolean;
  canModerate?: boolean;
  /** يُعرض في أعلى الرسائل ويتحرّك معها (بطاقات غرفة المشاهدة) */
  lead?: React.ReactNode;
  /** يُعرض في أوّل شريط الكتابة (زرّ الميكروفون) */
  start?: React.ReactNode;
}) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const initialized = useRef(false);
  const lastCount = useRef(0);
  const { othersTyping, notifyTyping, stopTyping } = useTypingIndicator(roomId, user?.uid, user?.displayName ?? undefined);

  useEffect(() => {
    const unsub = listenMessages(roomId, (msgs) => {
        setMessages(msgs);
        if (initialized.current && msgs.length > lastCount.current) {
          const latest = msgs[msgs.length - 1];
          if (latest && latest.userId !== user?.uid) {
            playMessageSound();
            if (!stick.current) setMissed((n) => n + msgs.length - lastCount.current);
          }
        }
        lastCount.current = msgs.length;
        initialized.current = true;
      });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [roomId, user?.uid]);

  /* آخر رسالة ظاهرة دائماً: عند الفتح، وحين يضيق المكان (لوحة المفاتيح، سؤال
     الأستاذ). ومن صعد ليقرأ القديم لا نعيده. نمرّر القائمة وحدها لا الصفحة. */
  const stick = useRef(true);
  /* رسائل وصلت وهو يقرأ القديم: زرّ ينزل إليها بدل أن تفوته */
  const [missed, setMissed] = useState(0);
  const toEnd = () => {
    const box = bottomRef.current?.parentElement;
    if (!box) return;
    stick.current = true;
    setMissed(0);
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  };
  useEffect(() => {
    const box = bottomRef.current?.parentElement;
    if (!box) return;
    const down = () => { if (stick.current) box.scrollTop = box.scrollHeight; };
    const onScroll = () => {
      stick.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      if (stick.current) setMissed(0);
    };
    const ro = new ResizeObserver(down);
    ro.observe(box);
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => { ro.disconnect(); box.removeEventListener("scroll", onScroll); };
  }, []);
  useEffect(() => {
    const box = bottomRef.current?.parentElement;
    if (messages[messages.length - 1]?.userId === user?.uid) stick.current = true;
    if (box && stick.current) box.scrollTop = box.scrollHeight;
  }, [messages, user?.uid]);

  async function handleSend() {
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setText("");
    stopTyping();
    await sendMessage(roomId, { userId: user.uid, userName: user.displayName || "تلميذ", text: trimmed });
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    setUploading(true);
    try {
      const prepared = await prepareFile(file);
      await sendAttachment(roomId, {
        userId: user.uid,
        userName: user.displayName || "تلميذ",
        kind: prepared.kind,
        dataUrl: prepared.dataUrl,
        fileName: prepared.name,
      });
    } catch (err) {
      toast.error(errorText(err, "فشل الرفع."));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bz-chat relative flex h-full flex-col">
      <div className="bz-chat-list flex-1 space-y-3 overflow-y-auto p-4">
        {lead}
        {messages.length === 0 && (
          <p className="mt-8 text-center text-sm text-text-muted">لا رسائل بعد — كن أوّل من يكتب</p>
        )}
        {messages.map((m, i) => {
          const mine = m.userId === user?.uid, cont = messages[i - 1]?.userId === m.userId;
          return (
            <div key={m.id} className="bz-chat-msg group flex flex-col items-start" data-mine={mine || undefined} data-cont={cont || undefined}>
              <div className="flex w-full items-center justify-between gap-1">
                <span className="bz-chat-name text-xs font-bold">{m.userName}</span>
                {(canModerate || isOwner || mine) && (
                  <button
                    onClick={() => deleteRoomMessage(roomId, m.id)}
                    aria-label="حذف الرسالة"
                    className="hidden h-6 w-6 place-items-center rounded text-text-muted hover:bg-danger/10 hover:text-danger group-hover:grid"
                  >
                    <FontAwesomeIcon icon={faTrash} className="h-3 w-3" />
                  </button>
                )}
              </div>
              {m.type === "text" && (
                <div
                  className={`mt-1 max-w-[85%] rounded-md px-3 py-2 text-sm ${
                    mine ? "bg-gradient-primary text-white" : "bz-chat-bubble"
                  }`}
                >
                  <RichText text={m.text ?? ""} compact />
                </div>
              )}
              {(m.type === "image" || m.type === "file") && (
                <Attachment roomId={roomId} msg={m} onZoom={(url, name) => setLightbox({ url, name })} />
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {missed > 0 && (
        <div className="relative">
          <button type="button" className="bz-chat-new" onClick={toEnd}>{missed === 1 ? "رسالة جديدة" : missed === 2 ? "رسالتان جديدتان" : missed > 10 ? `${missed} رسالة جديدة` : `${missed} رسائل جديدة`}<FontAwesomeIcon icon={faArrowDown} className="h-3 w-3" /></button>
        </div>
      )}

      <TypingIndicator typers={othersTyping} />

      <div className="bz-chat-bar flex items-center gap-2 border-t border-border p-3">
        {start}
        <input ref={imageInput} type="file" accept="image/*" hidden onChange={handleUpload} />
        <input ref={fileInput} type="file" hidden onChange={handleUpload} />
        <button
          onClick={() => imageInput.current?.click()}
          disabled={uploading}
          aria-label="إرسال صورة"
          className="grid h-10 w-10 place-items-center rounded-md text-text-muted hover:bg-primary/10 disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faImage} className="h-4 w-4" />
        </button>
        <button
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          aria-label="إرسال ملف"
          className="grid h-10 w-10 place-items-center rounded-md text-text-muted hover:bg-primary/10 disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faPaperclip} className="h-4 w-4" />
        </button>
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); notifyTyping(); }}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
          placeholder={uploading ? "جارٍ الرفع..." : "اكتب رسالتك..."}
          disabled={uploading}
          className="h-[38px] min-w-0 flex-1 rounded-lg border border-[var(--bz-line)] bg-[var(--bz-canvas)] px-3
            text-sm text-text-primary placeholder:text-text-muted outline-none
            transition focus:border-[var(--bz-blue)] focus:bg-[var(--bz-surface,#fff)]
            focus:ring-2 focus:ring-[var(--bz-blue-100)] disabled:opacity-50"
        />
        <button
          onClick={handleSend}
          aria-label="إرسال"
          disabled={uploading || !text.trim()}
          title="إرسال"
          /* كان تدرّجاً بنفسجياً من الهوية القديمة بمقاس ثابت h-10 w-10
             لا يتبع ارتفاع حقل الكتابة، فيبدو مائلاً بجانبه.
             الآن: أزرق النظام · مربّع يطابق ارتفاع الحقل بالضبط ·
             حالة تعطيل حقيقية حين لا يوجد نصّ. */
          className="grid h-[38px] w-[38px] shrink-0 place-items-center self-stretch rounded-lg
            bg-[var(--bz-blue)] text-white transition
            hover:brightness-110 active:scale-95
            disabled:cursor-not-allowed disabled:bg-[var(--bz-line-2)] disabled:active:scale-100"
        >
          <FontAwesomeIcon
            icon={uploading ? faSpinner : faPaperPlane}
            className={`h-4 w-4 ${uploading ? "animate-spin" : "-scale-x-100"}`}
          />
        </button>
      </div>

      {lightbox && (
        <ImageZoom src={lightbox.url} alt={lightbox.name} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}
