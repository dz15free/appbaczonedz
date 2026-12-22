"use client";

import { useCallback, useEffect, useState } from "react";
import type { ArchiveTable } from "@/features/annales/annales-data";

/* ════════════════════════════════════════════════════════════
   الحوليات في الموقع — نفس جدول التطبيق ونفس معرّف «أنجزته»
   (`دورة|شعبة|مادّة`)، فالعلامة لا تضيع إن أُعيد بناء الجدول.

   «أنجزته» محفوظ في هذا المتصفّح وحده (كالتطبيق: على الجهاز)، فيعمل
   بلا حساب ولا يمسّ قاعدة البيانات.
════════════════════════════════════════════════════════════ */

export interface Paper {
  id: string;
  session: string;
  stream: string;
  subject: string;
  /** الرابط الأوّل هو الأساسي؛ ما بعده نسخ بديلة لنفس الموضوع */
  links: string[];
  /** ملفّ الحلّ المستقلّ، إن وُجد */
  solution: string | null;
  /** الحلّ في آخر ملفّ الموضوع نفسه (انظر solutionInPaper) */
  solutionInPaper: boolean;
}

export interface Catalog {
  sessions: string[];
  streams: string[];
  papers: Paper[];
}

export function expandLink(link: string): string {
  if (link.startsWith("d:")) return `https://drive.google.com/file/d/${link.slice(2)}/view`;
  if (link.startsWith("e:")) return `https://eddirasa.com/uploads/${link.slice(2)}`;
  return link;
}

/** حتى 2024 الحلّ في آخر ملفّ الموضوع؛ ومن 2025 هو ملفّ مستقلّ، فغيابه
    يعني أنّ الحلّ غير متوفّر (الأمازيغية 2025) لا أنّه داخل الملفّ. */
export function solutionInPaper(session: string, sol?: string | null): boolean {
  return !sol && Number(session.slice(0, 4)) < 2025;
}

export function sessionLabel(key: string): string {
  const year = key.slice(0, 4);
  if (key.endsWith("-exp")) return `${year} · الدورة الاستثنائية`;
  if (key.endsWith("-part")) return `${year} · الدورة الجزئية`;
  return year;
}

export function buildCatalog(t: ArchiveTable): Catalog {
  const papers: Paper[] = [];
  for (const row of t.papers) {
    const [si, sti, sui, links, sol] = row;
    const session = t.sessions[si], stream = t.streams[sti], subject = t.subjects[sui];
    if (!session || !stream || !subject || !links?.length) continue;
    papers.push({
      id: `${session}|${stream}|${subject}`,
      session, stream, subject,
      links: links.map(expandLink),
      solution: sol ? expandLink(sol) : null,
      solutionInPaper: solutionInPaper(session, sol),
    });
  }
  return { sessions: t.sessions, streams: t.streams, papers };
}

let cached: Promise<Catalog> | null = null;
export function loadCatalog(): Promise<Catalog> {
  cached ??= import("@/features/annales/annales-data").then((m) => buildCatalog(m.ARCHIVE));
  return cached;
}

/* ── «أنجزته» ── */
const DONE_KEY = "bz-papers-done";
const STREAM_KEY = "bz-papers-stream";

function readDone(): Set<string> {
  try {
    const raw = localStorage.getItem(DONE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function usePapersDone() {
  const [done, setDone] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setDone(readDone());
    /* تبويب آخر علّم موضوعاً */
    const onStorage = (e: StorageEvent) => { if (e.key === DONE_KEY) setDone(readDone()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const toggle = useCallback((id: string) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      try { localStorage.setItem(DONE_KEY, JSON.stringify([...next].sort())); } catch {}
      return next;
    });
  }, []);
  return { done, toggle };
}

export function readSavedStream(): string | null {
  try { return localStorage.getItem(STREAM_KEY); } catch { return null; }
}
export function saveStream(s: string) {
  try { localStorage.setItem(STREAM_KEY, s); } catch {}
}
