import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { dbGet, dbGetTagged, dbKeys, dbSwap } from "@/lib/firebase/server-db";
import { isDbKey } from "@/lib/firebase/server-auth";

/* ════════════════════════════════════════════════════════════
   الصور على Cloudflare R2 بدل قاعدة البيانات

   صورة الحساب كانت نصّاً (base64) داخل سجلّ المستخدم: ثلاثة أرباع وزن
   `users`، تُنزَّل مع كلّ قراءة له من باقة Firebase (10 GB في الشهر).
   الآن في السجلّ رابط قصير، والصورة نفسها من R2 — نقلها غير محسوب.

     avatars/<uid>/<id>    يخدمها worker.mjs على ‎/media/a/<uid>/<id>
     post-media/<id>       نسخة من community/postAttachments، للموقع

   • كلّ نسخ التطبيق منذ 1.1.2 تقبل في `avatarUrl` رابط http، فلا تحديث.
   • التطبيق ما زال يكتب الصورة نصّاً: ينقلها المؤقّت كلّ 6 ساعات، وإلى
     حينها تعمل كما كانت.
   • مرفقات المنشورات تبقى في القاعدة أيضاً: التطبيق يقرؤها منها.
   ════════════════════════════════════════════════════════════ */

interface Stored { text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } }
export interface MediaBucket {
  get(key: string): Promise<Stored | null>;
  put(key: string, value: ArrayBuffer | Uint8Array | string, o?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  list(o: { prefix: string; cursor?: string; limit?: number }): Promise<{ objects: { key: string; uploaded: Date }[]; truncated: boolean; cursor?: string }>;
  delete(keys: string[]): Promise<void>;
}

/** null: خارج Cloudflare (next dev) — يبقى كلّ شيء على القاعدة */
export function mediaBucket(): MediaBucket | null {
  try { return (getCloudflareContext().env as unknown as { MEDIA_BUCKET?: MediaBucket }).MEDIA_BUCKET ?? null; } catch { return null; }
}

/* ── صور الحسابات ── */

/* عنوان ثابت لا `SITE_URL`: الرابط يُحفظ في القاعدة ويقرؤه التطبيق، فلا يتبع
   إعداد الجهاز الذي بُني عليه الموقع. */
const AVATAR_BASE = "https://baczone.app/media/a/";
const AVATAR_LINK = /^https:\/\/baczone\.app\/media\/a\/([A-Za-z0-9_-]{1,128})\/([a-z0-9]{6,12}-[0-9a-f]{32})$/;
const MAX_AVATAR = 300_000;

const SIGNATURES: Record<string, (b: Uint8Array) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  "image/webp": (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45,
};

/** صورة سليمة من نصّها، أو null: ما لا نعرفه لا يُخدَم من نطاقنا */
export function parseAvatar(v: unknown): { type: string; bytes: Uint8Array } | null {
  if (typeof v !== "string" || v.length > MAX_AVATAR * 1.4) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!m) return null;
  const bytes = new Uint8Array(Buffer.from(m[2], "base64"));
  return bytes.length >= 100 && bytes.length <= MAX_AVATAR && SIGNATURES[m[1]](bytes) ? { type: m[1], bytes } : null;
}

const avatarKey = (uid: string, id: string) => `avatars/${uid}/${id}`;

/** مفتاح الصورة في المخزن إن كان الرابط لنا */
export function avatarKeyOf(url: unknown): string | null {
  const m = typeof url === "string" ? AVATAR_LINK.exec(url) : null;
  return m ? avatarKey(m[1], m[2]) : null;
}

/** يحفظ الصورة ويُرجع رابطها. لا يلمس القاعدة. */
export async function storeAvatar(b: MediaBucket, uid: string, dataUrl: unknown): Promise<string | null> {
  const img = parseAvatar(dataUrl);
  if (!img || !isDbKey(uid)) return null;
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", img.bytes as BufferSource)).toString("hex").slice(0, 32);
  const id = `${Date.now().toString(36)}-${hash}`;
  await b.put(avatarKey(uid, id), img.bytes, { httpMetadata: { contentType: img.type } });
  return `${AVATAR_BASE}${uid}/${id}`;
}

/** الصورة نصّاً كما كانت: للتطبيق الذي يحفظها على الهاتف فتظهر بلا إنترنت */
export async function avatarAsData(b: MediaBucket, url: string): Promise<string | null> {
  const key = avatarKeyOf(url), o = key ? await b.get(key) : null;
  if (!o) return null;
  return `data:${o.httpMetadata?.contentType || "image/jpeg"};base64,${Buffer.from(await o.arrayBuffer()).toString("base64")}`;
}

async function keysUnder(b: MediaBucket, prefix: string) {
  const all: { key: string; uploaded: Date }[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 200; i++) {
    const r = await b.list({ prefix, cursor, limit: 1000 });
    all.push(...r.objects);
    if (!r.truncated || !r.cursor) return all;
    cursor = r.cursor;
  }
  return all;
}

type Users = Record<string, { avatarUrl?: unknown } | null>;
const HOUR = 3600_000;
/** هاتف حفظ الرابط القديم يعرضه حتى 5 أيّام: لا تُحذف صورة تبدّلت قبل عشرة */
const OLD_AVATAR = 240 * HOUR;

/**
 * كلّ 6 ساعات: ينقل الصور المكتوبة نصّاً، ويحذف ما لم يعد لأحد.
 * الاستبدال مشروط بأنّ القيمة لم تتغيّر منذ قرأناها: من بدّل صورته في
 * اللحظة نفسها لا تعود إليه القديمة.
 */
export async function moveAvatars(b: MediaBucket, limit = 200) {
  const users = (await dbGet<Users>("users")) ?? {};
  const todo = Object.keys(users).filter((uid) => isDbKey(uid) && String(users[uid]?.avatarUrl ?? "").startsWith("data:")).slice(0, limit);
  let moved = 0, skipped = 0, failed = 0;
  const one = async (uid: string) => {
    try {
      const path = `users/${uid}/avatarUrl`, now = await dbGetTagged<string>(path);
      const url = await storeAvatar(b, uid, now.value);
      if (url && (await dbSwap(path, now.etag, url))) { moved++; users[uid]!.avatarUrl = url; } else skipped++;
    } catch { failed++; }
  };
  for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(one));

  /* لا نحذف شيئاً إن لم تصل قائمة الحسابات */
  let removed = 0;
  if (Object.keys(users).length) {
    const live = new Set(Object.values(users).map((u) => avatarKeyOf(u?.avatarUrl)).filter(Boolean));
    const gone = (await keysUnder(b, "avatars/")).filter((o) => {
      if (live.has(o.key)) return false;
      const age = Date.now() - o.uploaded.getTime();
      return age > (users[o.key.split("/")[1]] ? OLD_AVATAR : HOUR);
    }).slice(0, 500).map((o) => o.key);
    if (gone.length) { await b.delete(gone); removed = gone.length; }
  }
  return { waiting: todo.length, moved, skipped, failed, removed };
}

export async function dropAvatars(b: MediaBucket, uid: string) {
  if (!isDbKey(uid)) return;
  const keys = (await keysUnder(b, `avatars/${uid}/`)).map((o) => o.key);
  if (keys.length) await b.delete(keys);
}

/* ── صور المنشورات وملفّاتها ── */

const POST_MEDIA = "post-media/";

/** مرفق منشور: من R2، وأوّل مرّة من القاعدة ثمّ يُحفظ. لا يتغيّر بعد كتابته. */
export async function postAttachment(id: string): Promise<string | null> {
  if (!isDbKey(id)) return null;
  const b = mediaBucket();
  /* تعثّر المخزن لا يُخفي الصورة: القاعدة تبقى الأصل */
  const hit = await b?.get(POST_MEDIA + id).catch(() => null);
  if (hit) return hit.text();
  const v = await dbGet<string>(`community/postAttachments/${id}`);
  if (typeof v !== "string") return null;
  await b?.put(POST_MEDIA + id, v, { httpMetadata: { contentType: "text/plain" } }).catch(() => {});
  return v;
}

/** بعد الحذف من القاعدة: المسارات التي مُحيت */
export async function dropPostMedia(paths: string[]) {
  const pre = "community/postAttachments/";
  const keys = paths.filter((p) => p.startsWith(pre)).map((p) => POST_MEDIA + p.slice(pre.length));
  if (keys.length) await mediaBucket()?.delete(keys).catch((e) => console.error("[media] drop", e));
}

/** مرّة في اليوم: نسخة محفوظة لمرفق مُحي من القاعدة */
export async function sweepPostMedia(b: MediaBucket) {
  const live = new Set(await dbKeys("community/postAttachments"));
  if (!live.size) return { removed: 0 };
  const gone = (await keysUnder(b, POST_MEDIA)).filter((o) => !live.has(o.key.slice(POST_MEDIA.length))).slice(0, 500).map((o) => o.key);
  if (gone.length) await b.delete(gone);
  return { removed: gone.length };
}
