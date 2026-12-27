/* شجرة بيانات بصيغة Firebase: مسارات، وتطبيق التغييرات، وترتيب الاستعلامات.
   كلّ ما هنا حساب صرف: لا شبكة ولا حالة. */

export const cut = (p) => String(p ?? "").split("/").filter(Boolean);
const isObj = (v) => typeof v === "object" && v !== null;
export const isPrefix = (a, b) => a.length <= b.length && a.every((k, i) => k === b[i]);

/** القاعدة لا تحفظ الفارغ، وترسل المفاتيح العددية المتتالية مصفوفة */
export function clean(v) {
  if (v === undefined || v === null) return null;
  if (!isObj(v)) return v;
  const o = Object.create(null);
  let any = false;
  for (const k of Object.keys(v)) {
    const c = clean(v[k]);
    if (c !== null) { o[k] = c; any = true; }
  }
  return any ? o : null;
}

export function at(tree, path) {
  let n = tree;
  for (const k of path) {
    if (!isObj(n) || !Object.hasOwn(n, k)) return null;
    n = n[k];
  }
  return n ?? null;
}

/** يعيد الشجرة بعد وضع القيمة؛ الفرع الذي يفرغ يُحذف */
export function put(tree, path, value) {
  if (!path.length) return clean(value);
  const [k, ...rest] = path;
  const node = isObj(tree) ? tree : Object.create(null);
  const next = put(Object.hasOwn(node, k) ? node[k] : null, rest, value);
  if (next === null) delete node[k]; else node[k] = next;
  for (const _ in node) return node;
  return null;
}

export function merge(tree, path, changes) {
  let t = tree;
  for (const [k, v] of Object.entries(changes ?? {})) t = put(t, [...path, ...cut(k)], v);
  return t;
}

/* ── الاستعلامات: i الفهرس، sp/ep البداية والنهاية، l العدد، vf الجهة ── */
export const isPlain = (q) => !q || !("sp" in q || "ep" in q || "l" in q);
export const queryId = (q) => (isPlain(q) ? "" : JSON.stringify(Object.keys(q).sort().map((k) => [k, q[k]])));

const asInt = (s) => (/^-?(0*)\d{1,10}$/.test(s) && +s >= -2147483648 && +s <= 2147483647 ? +s : null);
export function compareKeys(a, b) {
  if (a === b) return 0;
  const x = asInt(a), y = asInt(b);
  if (x !== null) return y === null ? -1 : x - y || a.length - b.length;
  if (y !== null) return 1;
  return a < b ? -1 : 1;
}
const rank = (v) => (v === null ? 0 : v === false ? 1 : v === true ? 2 : typeof v === "number" ? 3 : typeof v === "string" ? 4 : 5);
function compareValues(a, b) {
  const r = rank(a) - rank(b);
  if (r) return r;
  return typeof a === "number" || typeof a === "string" ? (a < b ? -1 : a > b ? 1 : 0) : 0;
}
const bare = (v) => (isObj(v) && Object.hasOwn(v, ".value") ? v[".value"] : v);
function indexOf(q, key, child) {
  if (q.i === ".key") return key;
  if (q.i === ".value") return bare(child);
  if (!q.i || q.i === ".priority") return isObj(child) && Object.hasOwn(child, ".priority") ? child[".priority"] : null;
  return bare(at(child, cut(q.i)));
}

/** ما يراه من يستمع الآن إلى هذا الاستعلام، من بيانات قد تزيد عليه */
export function window_(data, q) {
  if (isPlain(q) || !isObj(data)) return data;
  const byKey = q.i === ".key";
  const cmp = (a, b) => (byKey ? compareKeys(a.v, b.v) : compareValues(a.v, b.v) || compareKeys(a.k, b.k));
  const edge = (v, name, inclusive, low) => {
    const bound = { v, k: name };
    return (e) => {
      let c = byKey ? compareKeys(e.v, String(v)) : compareValues(e.v, v);
      if (!c && !byKey && name !== undefined && name !== "[MIN_NAME]" && name !== "[MAX_NAME]") c = compareKeys(e.k, bound.k);
      if (!c) return inclusive !== false;
      return low ? c > 0 : c < 0;
    };
  };
  let list = Object.keys(data).filter((k) => k !== ".priority").map((k) => ({ k, v: indexOf(q, k, data[k]) }));
  if ("sp" in q) list = list.filter(edge(q.sp, q.sn, q.sin, true));
  if ("ep" in q) list = list.filter(edge(q.ep, q.en, q.ein, false));
  if ("l" in q && list.length > q.l) {
    list.sort(cmp);
    list = q.vf === "r" ? list.slice(-q.l) : list.slice(0, q.l);
  }
  if (!list.length) return null;
  const o = Object.create(null);
  for (const { k } of list) o[k] = data[k];
  return o;
}
