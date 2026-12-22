"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faCopy, faEye, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { listenTeacherContact, type ContactAudience, type TeacherContact } from "@/features/paid/teacher-sales";
import { contactHref, contactText, type ContactKey } from "@/features/paid/contact-links";

/* وسائل تواصل الأستاذ في ملفّه.

   من يراها — قرار الأستاذ، ويُطبَّق هنا وحده:
   • الإدارة تراها دائماً، وصاحبها كذلك (وإلّا ظنّ أنّها لم تُحفظ).
   • «التلاميذ» → حسابات التلاميذ. «الجميع» → كلّ مسجَّل.

   الشعار يُقرأ قبل النصّ، والرقم مكتوب: التلميذ قد يحفظه أو ينسخه
   بدل الاتصال فوراً. */

export const CONTACT_META: Record<ContactKey, {
  label: string;
  color: string;
  placeholder: string;
  /** مسار الشعار داخل 24×24 */
  path: string;
  /** الشعارات مملوءة لا محدّدة — هكذا تُعرف */
  filled?: boolean;
}> = {
  phone: {
    label: "الهاتف", color: "#3044E0", placeholder: "0X XX XX XX XX", filled: true,
    path: "M6.6 2.9c.5-.4 1.2-.3 1.6.2l1.9 2.6c.3.5.3 1.1-.1 1.5L8.7 8.5c-.3.3-.4.7-.2 1a10 10 0 0 0 6 6c.4.2.8 0 1-.2l1.3-1.3c.4-.4 1-.4 1.5-.1l2.6 1.9c.5.4.6 1.1.2 1.6l-1.2 1.4c-.6.7-1.6 1-2.5.7A18 18 0 0 1 4.5 6.6c-.3-.9 0-1.9.7-2.5z",
  },
  facebook: {
    label: "فيسبوك", color: "#1877F2", placeholder: "facebook.com/…", filled: true,
    path: "M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 22 12z",
  },
  instagram: {
    label: "إنستغرام", color: "#E1306C", placeholder: "instagram.com/…",
    path: "M7.8 3h8.4A4.8 4.8 0 0 1 21 7.8v8.4a4.8 4.8 0 0 1-4.8 4.8H7.8A4.8 4.8 0 0 1 3 16.2V7.8A4.8 4.8 0 0 1 7.8 3z M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z M17.3 6.9v.01",
  },
  telegram: {
    label: "تيليغرام", color: "#2AABEE", placeholder: "t.me/…", filled: true,
    path: "M21.6 4.3 18.4 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.4-4.8 8.8-8c.4-.3-.1-.5-.6-.2L6.6 12.8 2 11.4c-1-.3-1-1 .2-1.5l18-6.9c.8-.3 1.6.2 1.4 1.3z",
  },
  whatsapp: {
    label: "واتساب", color: "#25D366", placeholder: "0X XX XX XX XX", filled: true,
    path: "M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2zm5.3 14c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.6-.1a12 12 0 0 1-5.9-5.2c-.4-.7-.7-1.5-.7-2.2 0-.8.4-1.5.8-1.8.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2 0 .4-.1.5l-.4.5c-.1.2-.3.3-.1.6a8 8 0 0 0 3.6 3.1c.3.1.5.1.7-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.4.4z",
  },
  youtube: {
    label: "يوتيوب", color: "#FF0000", placeholder: "youtube.com/@…", filled: true,
    path: "M22.5 7.2a2.7 2.7 0 0 0-1.9-1.9C18.9 4.8 12 4.8 12 4.8s-6.9 0-8.6.5A2.7 2.7 0 0 0 1.5 7.2 28 28 0 0 0 1 12a28 28 0 0 0 .5 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 8.6.5 8.6.5s6.9 0 8.6-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 23 12a28 28 0 0 0-.5-4.8zM9.8 15.3V8.7l5.7 3.3z",
  },
  website: {
    label: "موقع", color: "#5A6274", placeholder: "example.com",
    path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c2.5 2.5 3.8 5.6 3.8 9S14.5 18.5 12 21 M12 3C9.5 5.5 8.2 8.6 8.2 12S9.5 18.5 12 21",
  },
};

export const CONTACT_ORDER: ContactKey[] = [
  "phone", "facebook", "instagram", "telegram", "whatsapp", "youtube", "website",
];

export function ContactIcon({ k, size = 18 }: { k: ContactKey; size?: number }) {
  const m = CONTACT_META[k];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false"
      fill={m.filled ? "currentColor" : "none"}
      stroke={m.filled ? "none" : "currentColor"}
      strokeWidth={m.filled ? 0 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={m.path} />
    </svg>
  );
}

const AUDIENCE_LABEL: Record<ContactAudience, string> = {
  admin: "تراها الإدارة وحدها",
  students: "يراها التلاميذ",
  all: "يراها الجميع",
};

export function useTeacherContact(uid: string) {
  const [state, setState] = useState<{ ready: boolean; contact: TeacherContact | null }>({ ready: false, contact: null });
  useEffect(() => listenTeacherContact(uid, (contact) => setState({ ready: true, contact })), [uid]);
  return state;
}

export function TeacherContactCard({
  uid, isOwner = false, viewerIsAdmin = false, viewerRole,
}: {
  uid: string;
  isOwner?: boolean;
  viewerIsAdmin?: boolean;
  viewerRole?: string;
}) {
  const { ready, contact } = useTeacherContact(uid);
  const [copied, setCopied] = useState(false);
  if (!ready) return null;

  const privileged = isOwner || viewerIsAdmin;
  const audience = contact?.audience ?? "admin";
  if (!privileged && audience !== "all" && !(audience === "students" && viewerRole && viewerRole !== "teacher")) return null;

  const saved = new Map((contact?.links ?? []).map((l) => [l.label, l.url]));
  if (contact?.phone) saved.set("phone", contact.phone);
  const items = CONTACT_ORDER.filter((k) => saved.get(k)).map((k) => ({ k, value: saved.get(k)! }));

  if (items.length === 0) {
    if (!privileged) return null;
    return (
      <section className="mt-3 rounded-2xl border border-border bg-surface px-5 py-4 text-sm">
        <h2 className="font-display font-extrabold text-text-primary">التواصل</h2>
        <p className="mt-1 leading-relaxed text-text-muted">
          {isOwner ? "لم تضع رقماً ولا حساباً بعد. " : "لم يضع الأستاذ رقماً ولا حساباً بعد."}
          {isOwner && <Link href="/profile" className="font-bold text-primary hover:underline">أضف وسائل التواصل</Link>}
        </p>
      </section>
    );
  }

  async function copyPhone(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* المتصفّح منع النسخ: الرقم ظاهر على كلّ حال */ }
  }

  return (
    <section className="mt-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="font-display text-base font-extrabold text-text-primary">تواصل مع الأستاذ</h2>
        {privileged && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-muted">
            <FontAwesomeIcon icon={audience === "admin" ? faShieldHalved : faEye} className="h-3 w-3" />
            {AUDIENCE_LABEL[audience]}
            {isOwner && <Link href="/profile" className="text-primary hover:underline">تعديل</Link>}
          </span>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map(({ k, value }) => {
          const m = CONTACT_META[k];
          const text = contactText(k, value);
          return (
            <li key={k} className={`relative min-w-0 ${k === "phone" ? "col-span-2 sm:col-span-1" : ""}`}>
              <a
                href={contactHref(k, value)}
                target={k === "phone" ? undefined : "_blank"}
                rel="noopener noreferrer nofollow"
                className={`flex min-h-[60px] items-center gap-2 rounded-2xl bg-background p-2 min-[360px]:gap-2.5 min-[360px]:p-2.5 transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${k === "phone" ? "pe-12" : ""}`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-white min-[360px]:h-10 min-[360px]:w-10" style={{ background: m.color }}>
                  <ContactIcon k={k} size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-extrabold text-text-primary">{m.label}</span>
                  {text && <span dir="ltr" className="block truncate text-right text-[11px] tabular-nums text-text-muted min-[360px]:text-xs">{text}</span>}
                </span>
              </a>
              {k === "phone" && (
                <button
                  type="button"
                  onClick={() => copyPhone(text)}
                  aria-label={copied ? "نُسخ الرقم" : "نسخ الرقم"}
                  className="absolute inset-y-0 end-1 my-auto grid h-10 w-10 place-items-center rounded-full text-text-muted transition hover:text-primary"
                >
                  <FontAwesomeIcon icon={copied ? faCheck : faCopy} className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
