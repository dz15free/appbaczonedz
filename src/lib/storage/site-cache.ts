/* ════════════════════════════════════════════════════════════
   نسخ الموقع القديمة في R2

   كلّ نشر يكتب صفحاته الجاهزة تحت `incremental-cache/<رقم البناء>/`
   ولا يمحو ما قبله أحد: 7.7 GB في سبعة أسابيع، من أصل 10 مجّانية.

   لا يُحذف شيء إلّا بثلاثة شروط معاً: ليست النسخة الحيّة، ولا إحدى
   أحدث نسختين غيرها (للرجوع إليهما)، ولا كُتبت في الساعات الثلاث
   الأخيرة (نشر جارٍ يكتب صفحاته قبل أن يصير حيّاً). وإن لم نجد النسخة
   الحيّة في المخزن لا نحذف شيئاً.
   ════════════════════════════════════════════════════════════ */

interface Obj { key: string; size: number; uploaded: Date }
export interface CacheBucket {
  list(o: { prefix: string; cursor?: string; limit?: number }): Promise<{ objects: Obj[]; truncated: boolean; cursor?: string }>;
  delete(keys: string[]): Promise<void>;
}

const PREFIX = "incremental-cache/";
const KEEP_OTHERS = 2;
const FRESH = 3 * 3600 * 1000;

interface Build { id: string; keys: string[]; bytes: number; newest: number }

async function builds(bucket: CacheBucket): Promise<Build[]> {
  const all = new Map<string, Build>();
  let cursor: string | undefined;
  for (let i = 0; i < 400; i++) {
    const r = await bucket.list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const o of r.objects) {
      const id = o.key.slice(PREFIX.length).split("/")[0];
      if (!id || o.key.length <= PREFIX.length + id.length) continue;
      const b = all.get(id) ?? { id, keys: [], bytes: 0, newest: 0 };
      b.keys.push(o.key); b.bytes += o.size; b.newest = Math.max(b.newest, o.uploaded.getTime());
      all.set(id, b);
    }
    if (!r.truncated || !r.cursor) return [...all.values()];
    cursor = r.cursor;
  }
  return [...all.values()];
}

/** ما يجوز حذفه — منفصلة عن الحذف ليُختبر القرار وحده */
export function stale(list: Pick<Build, "id" | "newest">[], live: string | undefined, now: number): string[] {
  if (!live || !list.some((b) => b.id === live)) return [];
  return list.filter((b) => b.id !== live).sort((a, b) => b.newest - a.newest).slice(KEEP_OTHERS)
    .filter((b) => now - b.newest > FRESH).map((b) => b.id);
}

export async function cleanSiteCache(bucket: CacheBucket, live: string | undefined, dry = false) {
  const list = await builds(bucket), gone = new Set(stale(list, live, Date.now()));
  let freed = 0;
  for (const b of list) {
    if (!gone.has(b.id)) continue;
    if (!dry) for (let i = 0; i < b.keys.length; i += 1000) await bucket.delete(b.keys.slice(i, i + 1000));
    freed += b.bytes;
  }
  const bytes = list.reduce((n, b) => n + b.bytes, 0);
  return { builds: list.length, bytes, removed: gone.size, freedBytes: freed, liveFound: list.some((b) => b.id === live) };
}
