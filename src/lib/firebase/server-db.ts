/* ════════════════════════════════════════════════════════════
   قراءة/كتابة قاعدة البيانات من الخادم

   🐛 **سبب خطأ 500 في الدفع**: استعملت حزمة Firebase **الخاصّة
   بالمتصفّح** داخل مسار خادم. تلك الحزمة تعمل بهويّة المستخدم، وقواعدك
   تشترط `auth != null` — والخادم بلا هويّة، فتُرفض القراءة ويُرمى
   استثناء يظهر 500.

   والويب هوك أسوأ: يناديه Chargily لا المستخدم، فلا هويّة أصلاً.

   الحلّ هنا: واجهة REST الخاصّة بقاعدة البيانات مع **سرّ قاعدة
   البيانات** (Realtime Database Secret) — يتجاوز القواعد، وهو الطريق
   المعتمد للخوادم بلا تكلفة ولا حزمة إدارية ثقيلة.

   ⚠️ السرّ على الخادم فقط. لا يبدأ بـ`NEXT_PUBLIC_` أبداً.
════════════════════════════════════════════════════════════ */

const DB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
const SECRET = process.env.FIREBASE_DB_SECRET || "";

export function isServerDbReady() {
  return Boolean(DB && SECRET);
}

/* 🔒 السرّ يتجاوز القواعد كلّها، فمسار فيه `..` أو `?` أو `#` يقرأ ويكتب
   غير ما قُصد — وبعض أجزاء المسارات قيم كتبها مستخدمون. فحص هنا يغلق
   الباب عن كلّ المسارات دفعة واحدة. الجذر (كتابة متعدّدة) مسموح. */
function safePath(path: string): string {
  const clean = path.replace(/^\/+/, "");
  if (clean && clean.split("/").some((s) => !s || /[.?#$%[\]\\\s]/.test(s))) {
    throw new Error("db: invalid path");
  }
  return clean;
}

function url(path: string) {
  const clean = safePath(path);
  return `${DB}/${clean}.json?auth=${encodeURIComponent(SECRET)}`;
}

export async function dbGet<T = unknown>(path: string): Promise<T | null> {
  const res = await fetch(url(path), { cache: "no-store" });
  if (!res.ok) throw new Error(`db get ${path}: ${res.status}`);
  return (await res.json()) as T | null;
}

/** القيمة مع بصمتها، لاستبدال مشروط بـ`dbSwap` */
export async function dbGetTagged<T = unknown>(path: string): Promise<{ value: T | null; etag: string }> {
  const res = await fetch(url(path), { cache: "no-store", headers: { "X-Firebase-ETag": "true" } });
  if (!res.ok) throw new Error(`db get ${path}: ${res.status}`);
  return { value: (await res.json()) as T | null, etag: res.headers.get("etag") ?? "" };
}

/** يستبدل القيمة إن لم تتغيّر منذ قُرئت. false: تغيّرت فلم نلمسها */
export async function dbSwap(path: string, etag: string, value: unknown): Promise<boolean> {
  if (!etag) return false;
  const res = await fetch(url(path), {
    method: "PUT",
    headers: { "Content-Type": "application/json", "if-match": etag },
    body: JSON.stringify(value),
  });
  if (res.status === 412) return false;
  if (!res.ok) throw new Error(`db swap ${path}: ${res.status}`);
  return true;
}

/** يستبدل القيمة كاملة */
export async function dbSet(path: string, value: unknown): Promise<void> {
  const res = await fetch(url(path), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`db set ${path}: ${res.status}`);
}

/** يُحدّث الحقول المذكورة فقط */
export async function dbUpdate(path: string, value: Record<string, unknown>): Promise<void> {
  const res = await fetch(url(path), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`db update ${path}: ${res.status}`);
}

/** يُنشئ سجلّاً بمفتاح تلقائي ويُرجع المفتاح */
export async function dbPush(path: string, value: unknown): Promise<string> {
  const res = await fetch(url(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`db push ${path}: ${res.status}`);
  const data = (await res.json()) as { name?: string };
  return data.name ?? "";
}

/** السجلّات التي يساوي حقلُها قيمةً (يحتاج `.indexOn` على الحقل) */
export async function dbQuery<T>(path: string, child: string, value: string): Promise<Record<string, T>> {
  const clean = safePath(path);
  const q = `orderBy=${encodeURIComponent(JSON.stringify(child))}&equalTo=${encodeURIComponent(JSON.stringify(value))}`;
  const res = await fetch(`${DB}/${clean}.json?${q}&auth=${encodeURIComponent(SECRET)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`db query ${path}: ${res.status}`);
  return ((await res.json()) as Record<string, T> | null) ?? {};
}

export async function dbQueryKeys(path: string, child: string, value: string): Promise<string[]> {
  return Object.keys(await dbQuery(path, child, value));
}

/** المفاتيح وحدها، بلا تنزيل ما تحتها */
export async function dbKeys(path: string): Promise<string[]> {
  const res = await fetch(`${url(path)}&shallow=true`, { cache: "no-store" });
  if (!res.ok) throw new Error(`db keys ${path}: ${res.status}`);
  return Object.keys(((await res.json()) as Record<string, unknown> | null) ?? {});
}
