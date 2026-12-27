"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";

/** رسالة ليس فيها إلّا كود دخول */
export const isCodeMessage = (text: string | undefined) => /^BZ-[A-Z0-9]{1,6}-[A-Z0-9]{1,6}$/.test((text ?? "").trim());

/** رسالة تنتهي بكود: الكلام في فقاعته، والكود في بطاقته */
export function splitCode(text: string | undefined): { body: string; code: string | null } {
  const t = (text ?? "").trim(), at = t.lastIndexOf("\n"), last = t.slice(at + 1);
  return isCodeMessage(last) ? { body: at < 0 ? "" : t.slice(0, at).trim(), code: last.trim() } : { body: t, code: null };
}

/* كود الدخول في المحادثة: بطاقة تُنسخ بلمسة، لا نصّ يُحدَّد حرفاً حرفاً */
export function CodeTicket({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code.trim());
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch { toast.error("تعذّر النسخ. انقله يدوياً."); }
  }
  return (
    <div className="bz-ticket" dir="rtl">
      <span>كود الدخول</span>
      <b dir="ltr">{code.trim()}</b>
      <button type="button" onClick={copy}><Icon name={done ? "check" : "copy"} size={16} />{done ? "نُسخ" : "نسخ الكود"}</button>
    </div>
  );
}
