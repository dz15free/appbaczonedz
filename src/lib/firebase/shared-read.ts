"use client";

import { get, onValue, ref, type DataSnapshot, type Query } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { authHeader } from "@/lib/firebase/auth-header";

/* ════════════════════════════════════════════════════════════
   قراءات لا تتكرّر

   كلّ صفحة تركّب هيكلها من جديد، فكانت الإعدادات والإشعارات وملفّي
   والمنشورات تُنزَّل كاملة مع كلّ تنقّل. القاعدة لا تعيد إرسال ما له مستمع
   حيّ: فنُبقي مستمعاً صامتاً مدّة بعد مغادرة الصفحة، ويصل بعدها ما تغيّر وحده.
   ════════════════════════════════════════════════════════════ */
const warm = new Map<string, { off: () => void; timer: ReturnType<typeof setTimeout> }>();

/** يُنادى مع `onValue` للاستعلام نفسه. `key` يصف الاستعلام كاملاً. */
export function keepWarm(key: string, q: Query, minutes = 10): void {
  const drop = () => {
    const w = warm.get(key);
    if (!w) return;
    warm.delete(key);
    clearTimeout(w.timer);
    w.off();
  };
  const old = warm.get(key);
  if (old) {
    clearTimeout(old.timer);
    old.timer = setTimeout(drop, minutes * 60_000);
    return;
  }
  const entry = { off: () => {}, timer: setTimeout(drop, minutes * 60_000) };
  warm.set(key, entry);
  /* الخروج من الحساب يُلغي المستمع من القاعدة: يُنسى فيُعاد عند الدخول */
  const off = onValue(q, () => {}, () => { if (warm.get(key) === entry) { warm.delete(key); clearTimeout(entry.timer); } });
  entry.off = () => { if (typeof off === "function") off(); };
}

/** قيمة المسار الآن، بمستمع يبقى حيّاً: تُنزَّل مرّة، ثمّ يصل كلّ تغيير لحظة وقوعه */
export function getLive(path: string, minutes = 10): Promise<DataSnapshot> {
  const r = ref(rtdb, path);
  keepWarm(path, r, minutes);
  return new Promise((resolve, reject) => { onValue(r, resolve, reject, { onlyOnce: true }); });
}

const reads = new Map<string, { at: number; snap: Promise<DataSnapshot> }>();

/** `get` لمسار يقرؤه أكثر من مكوّن: قراءة واحدة لكلّ `seconds` ثانية */
export function getShared(path: string, seconds: number, fresh = false): Promise<DataSnapshot> {
  const hit = reads.get(path);
  if (hit && !fresh && Date.now() - hit.at < seconds * 1000) return hit.snap;
  const snap = get(ref(rtdb, path));
  reads.set(path, { at: Date.now(), snap });
  snap.catch(() => { if (reads.get(path)?.snap === snap) reads.delete(path); });
  return snap;
}

/** من فهرس الأشخاص في الخادم (api/people) */
export async function people<T>(what: string): Promise<T> {
  const r = await fetch(`/api/people/${what}`, { headers: await authHeader() });
  if (!r.ok) throw new Error(`people ${r.status}`);
  return (await r.json()) as T;
}
