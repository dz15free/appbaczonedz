"use client";

import { onValue, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";

/* ════════════════════════════════════════════════════════════
   قراءة حالة الحصّة: مباشرة، أو من شريط تسجيل

   السبورة وعارض الملفّات يقرآن من `roomLive/<الغرفة>/…`. وعند مشاهدة تسجيل
   يُعطيان معرّفاً يبدأ بـ`rec~`، فتأتيهما القيم نفسها من الشريط لا من القاعدة:
   العرض واحد في الحصّة وفي إعادتها، ولا تصل إلى القاعدة قراءة ولا كتابة.
   ════════════════════════════════════════════════════════════ */

export interface LiveSnap { val(): unknown }
type Tree = Record<string, unknown>;
interface Sub { path: string[]; cb: (s: LiveSnap) => void; off: boolean }

const cut = (p: string) => p.split("/").filter(Boolean);
const isTree = (v: unknown): v is Tree => typeof v === "object" && v !== null;

export class Tape {
  private tree: Tree = {};
  private subs = new Set<Sub>();

  private at(path: string[]): unknown {
    let n: unknown = this.tree;
    for (const k of path) { if (!isTree(n) || !Object.hasOwn(n, k)) return null; n = n[k]; }
    if (!isTree(n) || Array.isArray(n)) return n ?? null;
    /* القاعدة تعيد المفاتيح مرتّبة وتُسقط الفارغ: مثلها هنا */
    const keys = Object.keys(n).sort();
    if (!keys.length) return null;
    const o: Tree = {};
    for (const k of keys) o[k] = n[k];
    return o;
  }

  private write(path: string, v: unknown) {
    const p = cut(path), last = p.pop();
    if (!last) return;
    let n = this.tree;
    for (const k of p) { if (!isTree(n[k])) n[k] = {}; n = n[k] as Tree; }
    if (v === null || v === undefined) delete n[last]; else n[last] = v;
  }

  /** يطبّق تغييرات دفعة واحدة، ثمّ يُخبر كلّ مستمع مرّة واحدة */
  apply(changes: [path: string, value: unknown][]) {
    if (!changes.length) return;
    const paths = changes.map(([p, v]) => { this.write(p, v); return cut(p); });
    for (const s of [...this.subs]) {
      if (paths.some((p) => { const n = Math.min(p.length, s.path.length); for (let i = 0; i < n; i++) if (p[i] !== s.path[i]) return false; return true; })) this.tell(s);
    }
  }
  reset(tree: Tree) { this.tree = tree; for (const s of [...this.subs]) this.tell(s); }
  get(path: string) { return this.at(cut(path)); }

  private tell(s: Sub) { if (s.off) return; const v = this.at(s.path); s.cb({ val: () => v }); }
  listen(path: string, cb: (s: LiveSnap) => void) {
    const s: Sub = { path: cut(path), cb, off: false };
    this.subs.add(s);
    queueMicrotask(() => this.tell(s));
    return () => { s.off = true; this.subs.delete(s); };
  }
}

const tapes = new Map<string, Tape>();
export const isTapeId = (roomId: string) => roomId.startsWith("rec~");
export function putTape(id: string, t: Tape) { tapes.set(id, t); return () => { if (tapes.get(id) === t) tapes.delete(id); }; }

/** `onValue` لمسار تحت `roomLive/`، من القاعدة أو من الشريط */
export function onLive(path: string, cb: (s: LiveSnap) => void): () => void {
  const m = /^roomLive\/(rec~[^/]+)\/(.+)$/.exec(path);
  if (m) return tapes.get(m[1])?.listen(m[2], cb) ?? (() => {});
  const off = onValue(ref(rtdb, path), cb);
  return () => { if (typeof off === "function") off(); };
}
