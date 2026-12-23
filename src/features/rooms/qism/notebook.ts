"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* ════════════════════════════════════════════════════════════
   كرّاسي — ما ينسخه التلميذ من السبورة، في جهازه وحده

   IndexedDB لا localStorage: صورة لوح واحدة نحو 80 كيلوبايت، وسعة
   localStorage تمتلئ بعد حصّتين. ولا يُرفع شيء إلى الخادم.
   ════════════════════════════════════════════════════════════ */

export interface NotebookPage {
  id: string; img: string; at: number;
  /** ورقة ليست من السبورة: «الملفّ» أو «المطويّة» */
  from?: string;
  /** ما كُتب بلوحة المفاتيح، بحروفه */
  text?: string;
  /** صورة خطّ اليد وحده، إن كان على اللوح خطّ يد لم يُقرأ بعد */
  hand?: string;
  /** في النصّ ما قُرئ آليّاً من خطّ اليد، فيُطلب مراجعته */
  auto?: boolean;
}
interface Row { id: string; name: string; text: string; pages: NotebookPage[]; at: number }

const MAX_PAGES = 40;

function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open("bz-notebook", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("books", { keyPath: "id" }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function read(id: string): Promise<Row | null> {
  const d = await db();
  return new Promise((ok, no) => {
    const q = d.transaction("books").objectStore("books").get(id);
    q.onsuccess = () => { ok((q.result as Row | undefined) ?? null); d.close(); };
    q.onerror = () => { no(q.error); d.close(); };
  });
}
async function write(row: Row): Promise<void> {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction("books", "readwrite");
    t.objectStore("books").put(row);
    t.oncomplete = () => { ok(); d.close(); };
    t.onerror = () => { no(t.error); d.close(); };
  });
}

export function useNotebook(uid: string, roomId: string, name: string) {
  const id = `${uid}:${roomId}`;
  const [text, setTextState] = useState("");
  const [pages, setPages] = useState<NotebookPage[]>([]);
  const [failed, setFailed] = useState(false);
  const cur = useRef<Row>({ id, name, text: "", pages: [], at: 0 });
  const timer = useRef<number | null>(null);

  useEffect(() => {
    let off = false;
    cur.current = { id, name, text: "", pages: [], at: 0 };
    read(id).then((r) => {
      if (off || !r) return;
      cur.current = r;
      setTextState(r.text);
      setPages(r.pages);
    }).catch(() => setFailed(true));
    return () => { off = true; };
  }, [id, name]);

  const save = useCallback(() => {
    write({ ...cur.current, name, at: Date.now() }).then(() => setFailed(false)).catch(() => setFailed(true));
  }, [name]);

  useEffect(() => () => {
    if (timer.current) { window.clearTimeout(timer.current); save(); }
  }, [save]);

  const setText = useCallback((t: string) => {
    cur.current.text = t;
    setTextState(t);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = null; save(); }, 500);
  }, [save]);

  const addPage = useCallback((p: Pick<NotebookPage, "img" | "text" | "hand" | "from">) => {
    const next = [...cur.current.pages, { ...p, id: `${Date.now().toString(36)}${cur.current.pages.length}`, at: Date.now() }].slice(-MAX_PAGES);
    cur.current.pages = next;
    setPages(next);
    save();
  }, [save]);
  const setPage = useCallback((pid: string, p: Pick<NotebookPage, "text" | "hand" | "auto">) => {
    const next = cur.current.pages.map((k) => (k.id === pid ? { ...k, ...p } : k));
    cur.current.pages = next;
    setPages(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = null; save(); }, 500);
  }, [save]);
  const delPage = useCallback((pid: string) => {
    const next = cur.current.pages.filter((p) => p.id !== pid);
    cur.current.pages = next;
    setPages(next);
    save();
  }, [save]);

  return { text, setText, pages, addPage, setPage, delPage, failed };
}
