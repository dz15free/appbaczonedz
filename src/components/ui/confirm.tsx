"use client";

/* ════════════════════════════════════════════════════════════
   نافذة التأكيد — بدل `confirm()` و`prompt()` في المتصفّح

   🐛 نوافذ المتصفّح كانت تظهر في التطبيق بعنوان إنجليزي
   «The page at https://baczone.app says» وأزرار OK/Cancel، فوق
   واجهة عربية كاملة. هذه نافذتنا: عربية، بألوان الهوية، وتظهر
   أيضاً داخل الشاشة الكاملة (تُركَّب في العنصر المعروض كاملاً).

   الاستعمال:
     if (!(await bzConfirm({ title: "حذف الملف؟", danger: true }))) return;
     const url = await bzPrompt({ title: "رابط", placeholder: "https://…" });
════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { getFullscreenHost } from "@/lib/fullscreen";

type ConfirmOptions = {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** زرّ أحمر للأفعال التي تحذف أو تُنهي */
  danger?: boolean;
};

type PromptOptions = ConfirmOptions & {
  placeholder?: string;
  defaultValue?: string;
  /** للنسخ فقط: الحقل للقراءة، والزرّ «نسخ» */
  readOnly?: boolean;
};

function mount<T>(render: (done: (v: T) => void) => React.ReactNode): Promise<T> {
  return new Promise<T>((resolve) => {
    const host = document.createElement("div");
    getFullscreenHost().appendChild(host);
    const root = createRoot(host);
    const done = (v: T) => {
      resolve(v);
      // بعد انتهاء حركة الإغلاق
      setTimeout(() => { root.unmount(); host.remove(); }, 160);
    };
    root.render(render(done));
  });
}

export function bzConfirm(opts: ConfirmOptions): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  return mount<boolean>((done) => <Dialog opts={opts} onDone={(v) => done(v !== null)} />);
}

/** يعيد النصّ، أو `null` إن أُلغي. */
export function bzPrompt(opts: PromptOptions): Promise<string | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  return mount<string | null>((done) => <Dialog opts={opts} input onDone={done} />);
}

function Dialog({
  opts,
  input = false,
  onDone,
}: {
  opts: PromptOptions;
  input?: boolean;
  onDone: (v: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(opts.defaultValue ?? "");
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const confirmBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const t = requestAnimationFrame(() => setOpen(true));
    if (input) setTimeout(() => { field.current?.focus(); if (opts.readOnly) field.current?.select(); }, 60);
    else setTimeout(() => confirmBtn.current?.focus(), 60);
    return () => cancelAnimationFrame(t);
  }, [input, opts.readOnly]);

  const close = (v: string | null) => {
    setOpen(false);
    onDone(v);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accept = async () => {
    if (input && opts.readOnly) {
      try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => close(value), 500); } catch { field.current?.select(); }
      return;
    }
    close(input ? value : "");
  };

  const confirmLabel = opts.confirmLabel ?? (input && opts.readOnly ? (copied ? "نُسخ ✓" : "نسخ") : "تأكيد");

  return (
    <div
      dir="rtl"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(null); }}
      className={`fixed inset-0 z-[2147483600] grid place-items-center bg-black/45 p-5 transition-opacity duration-150 ${open ? "opacity-100" : "opacity-0"}`}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="bz-confirm-title"
        className={`w-full max-w-[380px] rounded-3xl border border-border bg-surface p-5 text-text-primary shadow-2xl transition-transform duration-150 ${open ? "scale-100" : "scale-95"}`}
      >
        <h2 id="bz-confirm-title" className="text-[17px] font-extrabold leading-snug">{opts.title}</h2>
        {opts.body && <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-text-muted">{opts.body}</p>}
        {input && (
          <input
            ref={field}
            dir="auto"
            value={value}
            readOnly={opts.readOnly}
            placeholder={opts.placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void accept(); }}
            className="mt-4 h-12 w-full rounded-xl border border-border bg-background px-3 text-[15px] outline-none focus:border-[var(--bz-blue)]"
          />
        )}
        <div className="mt-5 flex gap-2">
          <button
            ref={confirmBtn}
            type="button"
            onClick={() => void accept()}
            disabled={input && !opts.readOnly && !value.trim()}
            className={`h-12 flex-1 rounded-xl text-[15px] font-bold text-white transition active:scale-[0.98] disabled:opacity-50 ${
              opts.danger ? "bg-[#E5484D]" : "bg-[var(--bz-blue)]"}`}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={() => close(null)}
            className="h-12 flex-1 rounded-xl border border-border bg-background text-[15px] font-bold transition active:scale-[0.98]"
          >
            {opts.cancelLabel ?? (opts.readOnly ? "إغلاق" : "إلغاء")}
          </button>
        </div>
      </div>
    </div>
  );
}
