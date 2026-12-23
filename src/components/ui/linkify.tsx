"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { splitMentions, type MentionMap } from "@/features/community/mentions";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLink } from "@fortawesome/free-solid-svg-icons";

/* ════════════════════════════════════════════════════════════
   الروابط داخل النصوص

   <Linkify>  يحوّل أي رابط في النص إلى رابط قابل للضغط.
   <LinkPreview> يعرض بطاقة معاينة (عنوان، وصف، صورة) لأول رابط.

   المعاينة تُجلب مرّة واحدة لكل رابط في عمر الصفحة (ذاكرة محلية)،
   ومخزّنة أسبوعاً على حافة Vercel — فالرابط الشائع لا يُجلب إلا مرّة.
════════════════════════════════════════════════════════════ */

// يلتقط: روابط http(s) الكاملة، وروابط www.، والنطاقات الشائعة بلا بروتوكول
// (مثل baczonedz.com و t.me/... ) مع تجنّب التقاط عناوين البريد الإلكتروني.
const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"')\]]+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|net|org|dz|io|me|co|tv|app|dev|info|edu|gov|ly|gg|xyz|online|store|site|link)(?:\/[^\s<>"')\]]*)?)/gi;

/* نطاق مجرّد يسبقه `@` أو حرف ليس رابطاً (‎name@gmail.com‎). الفحص هنا لا في
   النمط: `(?<!…)` يُسقط الصفحة كلّها في آيفون بنظام أقدم من 16.4. */
const isUrlAt = (text: string, at: number, match: string) =>
  /^(?:https?:\/\/|www\.)/i.test(match) || at === 0 || !/[@\w]/.test(text[at - 1]);

/** يضمن أنّ الرابط يبدأ ببروتوكول (يضيف https:// للنطاقات المجرّدة) */
function normalizeHref(match: string): string {
  return /^https?:\/\//i.test(match) ? match : `https://${match}`;
}

export interface PreviewData {
  url: string;
  siteName?: string;
  title?: string;
  description?: string;
  image?: string;
}

/** ذاكرة داخل الصفحة — تمنع تكرار الطلب لنفس الرابط */
const memory = new Map<string, PreviewData | null>();
const inflight = new Map<string, Promise<PreviewData | null>>();

export function extractFirstUrl(text: string): string | null {
  for (const m of text.matchAll(URL_RE)) if (isUrlAt(text, m.index ?? 0, m[0])) return normalizeHref(m[0]);
  return null;
}

async function fetchPreview(url: string): Promise<PreviewData | null> {
  if (memory.has(url)) return memory.get(url) ?? null;
  const existing = inflight.get(url);
  if (existing) return existing;

  const p = fetch(`/api/link-preview?url=${encodeURIComponent(url)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d: PreviewData | null) => {
      memory.set(url, d);
      return d;
    })
    .catch(() => {
      memory.set(url, null);
      return null;
    })
    .finally(() => inflight.delete(url));

  inflight.set(url, p);
  return p;
}

/* ─────────── نص بروابط قابلة للضغط ─────────── */
/* ════════════════════════════════════════════════════════════
   الإشارات (@) داخل النصّ

   أُضيفت هنا لا في مكوّن جديد، لأنّ `Linkify` هي بوّابة كل نصّ في
   المنصّة: المنشورات، والتعليقات، والرسائل الخاصّة، ودردشة الغرفة.
   إضافتها هنا تُعطي المنشن لكل هذه الأسطح بحقل واحد، ومكوّنٌ منفصل
   كان سيعني إدراكاً ناقصاً في بعضها.

   والترتيب مقصود: الإشارات تُقطَّع **أوّلاً**، ثم يُبحث عن الروابط داخل
   المقاطع العادية وحدها. بلا هذا الترتيب قد يبتلع محدّد النطاقات جزءاً
   من اسمٍ فيه نقطة.
   ════════════════════════════════════════════════════════════ */
/* المعادلات: `$$…$$` في سطرها و`$…$` داخل السطر — كما في الخبّاشة
   وتطبيق الهاتف (splitMath في post_screen.dart). لا يُعدّ `$` معادلة إن
   لاصقه فراغ من الداخل («5$ و10$») أو امتدّ على أكثر من سطر. */
const MathInline = dynamic(() => import("./math-inline"), { ssr: false });
const MATH_RE = /\$\$([^$]{1,600}?)\$\$|\$(?![\s$])([^$\n]{0,299}[^$\s])\$/g;

export function splitMath(text: string): { text: string; math: boolean; display: boolean }[] {
  const out: { text: string; math: boolean; display: boolean }[] = [];
  let at = 0;
  for (const m of text.matchAll(MATH_RE)) {
    const start = m.index ?? 0;
    if (start > at) out.push({ text: text.slice(at, start), math: false, display: false });
    const display = m[1] !== undefined;
    out.push({ text: (m[1] ?? m[2] ?? "").trim(), math: true, display });
    at = start + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), math: false, display: false });
  return out;
}

function linkifyPlain(text: string, keyBase: string): ReactNode[] {
  const pieces = splitMath(text);
  if (pieces.some((p) => p.math)) {
    return pieces.flatMap<ReactNode>((p, k) =>
      p.math
        ? [<MathInline key={`${keyBase}x${k}`} tex={p.text} display={p.display} />]
        : linkifyLinks(p.text, `${keyBase}t${k}`),
    );
  }
  return linkifyLinks(text, keyBase);
}

function linkifyLinks(text: string, keyBase: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  let i = 0;

  text.replace(URL_RE, (match, _g, offset: number) => {
    if (!isUrlAt(text, offset, match)) return match;
    if (offset > last) parts.push(text.slice(last, offset));
    parts.push(
      <a
        key={`${keyBase}l${i++}`}
        href={normalizeHref(match)}
        target="_blank"
        rel="noopener noreferrer nofollow"
        onClick={(e) => e.stopPropagation()}
        className="break-all font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        dir="ltr"
      >
        {match.length > 60 ? `${match.slice(0, 57)}...` : match}
      </a>
    );
    last = offset + match.length;
    return match;
  });

  if (last < text.length) parts.push(text.slice(last));
  return parts.length ? parts : [text];
}

export function Linkify({ text, className, mentions }: {
  text: string;
  className?: string;
  /** خريطة الإشارات المحفوظة مع النصّ: معرّف ← اسم */
  mentions?: MentionMap | null;
}) {
  const segments = splitMentions(text, mentions);
  const out: ReactNode[] = [];

  segments.forEach((seg, si) => {
    if (seg.uid) {
      out.push(
        <Link
          key={`m${si}`}
          href={`/u/${seg.uid}`}
          /* `stopPropagation` ضروريّة: التعليق أو المنشور نفسه قابل
             للنقر في بعض المواضع، فبلاها يفتح المنشور بدل الملفّ. */
          onClick={(e) => e.stopPropagation()}
          className="rounded font-extrabold text-primary transition hover:bg-primary/10 hover:underline"
        >
          {seg.text}
        </Link>,
      );
      return;
    }
    /* `@all` تُعرض شارة «الكل» أنيقة لا نصّاً خامّاً.
       ليست إشارة إلى شخص فلا `uid` لها، ولذلك تُعالَج هنا لا في خريطة
       الإشارات. والتقسيم يحترم حدود الكلمة فلا يلتقط `@allan`. */
    const parts = seg.text.split(/(@all)(?=\s|$|[.,!؟:])/gi);
    parts.forEach((part, pi) => {
      if (/^@all$/i.test(part) && (!parts[pi - 1] || /\s$/.test(parts[pi - 1]))) {
        out.push(
          <span key={`a${si}-${pi}`} className="bz-all-chip">
            <span aria-hidden>@</span>الكل
          </span>,
        );
        return;
      }
      out.push(...linkifyPlain(part, `s${si}-${pi}`));
    });
  });

  return <span className={className}>{out.length ? out : text}</span>;
}

/* ─────────── بطاقة المعاينة ─────────── */
export function LinkPreview({ url, compact }: { url: string; compact?: boolean }) {
  const [data, setData] = useState<PreviewData | null | undefined>(
    memory.has(url) ? memory.get(url) : undefined
  );

  useEffect(() => {
    if (data !== undefined) return;
    let alive = true;
    fetchPreview(url).then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [url, data]);

  // أثناء الجلب لا نعرض هيكلاً وامضاً — الرابط نفسه ظاهر في النص أصلاً
  if (data === undefined || data === null) return null;

  const host = (() => {
    try { return new URL(data.url).hostname.replace(/^www\./, ""); }
    catch { return data.siteName ?? ""; }
  })();

  // بلا عنوان ولا صورة لا تضيف البطاقة شيئاً على الرابط نفسه
  if (!data.title && !data.image) return null;

  return (
    <a
      href={data.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      onClick={(e) => e.stopPropagation()}
      className="mt-1.5 block overflow-hidden rounded-xl border border-border bg-surface transition hover:border-primary/40"
    >
      {data.image && !compact && (
        // صورة خارجية: <img> عادية عمداً — next/image يتطلّب تسجيل كل نطاق مسبقاً
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={data.image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-32 w-full bg-border object-cover"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
        />
      )}
      <div className="p-2.5">
        <p className="flex items-center gap-1.5 text-[10px] font-bold text-text-muted">
          <FontAwesomeIcon icon={faLink} className="h-2.5 w-2.5" />
          <span dir="ltr" className="truncate">{host}</span>
        </p>
        {data.title && (
          <p className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-text-primary" dir="auto">
            {data.title}
          </p>
        )}
        {data.description && !compact && (
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-text-muted" dir="auto">
            {data.description}
          </p>
        )}
      </div>
    </a>
  );
}

/* ─────────── نص + معاينة أول رابط فيه ─────────── */
/**
 * نص بروابط قابلة للضغط + معاينة أول رابط.
 *
 * noPreview: يُمرَّر حين يحوي المنشور صوراً أو فيديو — عندها الوسائط
 * هي المحتوى، وبطاقة المعاينة تصبح تكراراً بصرياً مزعجاً (سلوك فيسبوك).
 */
export function RichText({ text, className, compact, noPreview, mentions }: {
  text: string; className?: string; compact?: boolean; noPreview?: boolean;
  mentions?: MentionMap | null;
}) {
  const url = extractFirstUrl(text);
  return (
    <>
      <Linkify text={text} className={className} mentions={mentions} />
      {url && !noPreview && <LinkPreview url={url} compact={compact} />}
    </>
  );
}
