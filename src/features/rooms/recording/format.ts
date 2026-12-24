/* ════════════════════════════════════════════════════════════
   مقطع من تسجيل الحصّة

   التسجيل مقاطع قصيرة، كلّ واحد مكتفٍ بنفسه: صورة الحصّة في أوّله، ثمّ ما تغيّر
   ووقته، ثمّ الصوت. فالانتقال إلى الدقيقة الأربعين يحتاج مقطعاً واحداً،
   والانقطاع لا يُضيع إلّا آخر مقطع.

     "BZR1" · u32 طول الرأس · u8 مضغوط؟ · الرأس JSON · الصوت كما سجّله المتصفّح
   ════════════════════════════════════════════════════════════ */

/** ‎t‎ بالميلي ثانية من بداية المقطع، والمسار تحت `roomLive/<الغرفة>/` */
export type RecEvent = [t: number, path: string, value: unknown];
export interface SegHead { v: 1; mime: string; ms: number; key: Record<string, unknown>; ev: RecEvent[] }

const MAGIC = [66, 90, 82, 49];

async function pipe(b: Blob, s: ReadableWritablePair<Uint8Array, BufferSource>): Promise<ArrayBuffer> {
  return new Response(b.stream().pipeThrough(s as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer();
}

export async function packSegment(h: SegHead, audio: Blob): Promise<Blob> {
  const raw = new Blob([JSON.stringify(h)]);
  const zip = typeof CompressionStream !== "undefined";
  const head = zip ? await pipe(raw, new CompressionStream("gzip")) : await raw.arrayBuffer();
  const top = new Uint8Array(9);
  top.set(MAGIC);
  new DataView(top.buffer).setUint32(4, head.byteLength);
  top[8] = zip ? 1 : 0;
  return new Blob([top, head, await audio.arrayBuffer()]);
}

export async function unpackSegment(buf: ArrayBuffer): Promise<{ head: SegHead; audio: Blob }> {
  const top = new Uint8Array(buf, 0, 9);
  if (MAGIC.some((b, i) => top[i] !== b)) throw new Error("bad segment");
  const n = new DataView(buf).getUint32(4);
  const part = new Blob([buf.slice(9, 9 + n)]);
  if (top[8] && typeof DecompressionStream === "undefined") throw new Error("old browser");
  const json = await new Response(top[8] ? await pipe(part, new DecompressionStream("gzip")) : part).text();
  const head = JSON.parse(json) as SegHead;
  return { head, audio: new Blob([buf.slice(9 + n)], { type: head.mime }) };
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), p = (n: number) => String(n).padStart(2, "0");
  return `${h ? `${h}:` : ""}${h ? p(Math.floor((s % 3600) / 60)) : Math.floor(s / 60)}:${p(s % 60)}`;
}

export function lengthText(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 1) return "أقلّ من دقيقة";
  const mm = (n: number) => (n === 1 ? "دقيقة" : n === 2 ? "دقيقتان" : n <= 10 ? `${n} دقائق` : `${n} دقيقة`);
  if (m < 60) return mm(m);
  const h = Math.floor(m / 60), hh = h === 1 ? "ساعة" : h === 2 ? "ساعتان" : `${h} ساعات`;
  return m % 60 ? `${hh} و${mm(m % 60)}` : hh;
}
