/* ما يفعله خادم Firebase الحقيقيّ ولا يفعله المحاكي: يحيل إلى خادم آخر قبل التحيّة */
import { Upstream } from "../upstream.mjs";
let bad = 0;
const ok = (n, c, x = "") => { if (!c) bad++; console.log(c ? "✔" : "✘", n, c ? "" : JSON.stringify(x)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const world = (behave) => {
  const seen = [], secrets = [];
  const connect = async (url) => {
    const u = new URL(url), on = {};
    seen.push(u.host + u.search);
    const say = (m) => setTimeout(() => on.message?.({ data: JSON.stringify(m) }), 5);
    const ws = { addEventListener: (k, f) => { on[k] = f; }, close: () => {}, drop: () => on.close?.(), send: (t) => {
      if (t === "0") return;
      const { r, a, b } = JSON.parse(t).d;
      if (a === "auth") secrets.push(u.host);
      if (a === "q") say({ t: "d", d: { a: "d", b: { p: b.p, d: u.host } } });
      say({ t: "d", d: { r, b: { s: "ok", d: {} } } });
    } };
    world.last = ws;
    behave(u.host, seen.length, say);
    return ws;
  };
  return { seen, secrets, up: new Upstream({ url: "https://x-db.firebaseio.com/.ws?v=5&ns=x-db", secret: "k", connect }).start() };
};
const hello = { t: "c", d: { t: "h", d: {} } }, to = (h) => ({ t: "c", d: { t: "r", d: h } });

let w = world((h, n, say) => say(h === "s-usc1c-nss-1.firebaseio.com" ? hello : to("s-usc1c-nss-1.firebaseio.com")));
let got = null;
w.up.join({ id: "", path: ["a"], live: false, start() { got = this.at.data; }, push() {}, raw() {} });
await sleep(80);
ok("يتبع الإحالة ويصله ما طلب", w.up.up && got === "s-usc1c-nss-1.firebaseio.com", w.seen);
ok("ويحمل اسم القاعدة معه", w.seen[1] === "s-usc1c-nss-1.firebaseio.com?v=5&ns=x-db", w.seen);
ok("والمفتاح لم يُرسل قبل التحيّة", w.secrets.length === 1, w.secrets);
world.last.drop(); await sleep(1300);
ok("وبعد انقطاع يعود إليه مباشرة", w.up.up && w.seen.length === 3 && w.seen[2].startsWith("s-usc1c"), w.seen);
w.up.close();

w = world((h, n, say) => say(to("evil.example")));
await sleep(80);
ok("لا يتبع إحالة خارج Firebase", w.seen.every((h) => h.startsWith("x-db.firebaseio.com")) && !w.secrets.length, w.seen);
w.up.close();
w = world((h, n, say) => say(to("firebaseio.com.evil.example")));
await sleep(80);
ok("ولا ما يتشبّه به", !w.seen.some((h) => h.includes("evil")), w.seen);
w.up.close();
w = world((h, n, say) => say(to(n % 2 ? "a.firebaseio.com" : "b.firebaseio.com")));
await sleep(300);
ok("إحالات لا تنتهي: يتمهّل بدل الدوران", w.seen.length <= 8, w.seen.length);
w.up.close();
w = world((h, n, say) => say(n === 1 ? to("old.firebaseio.com") : h.startsWith("old") ? to("nowhere") : hello));
await sleep(1500);
ok("خادم أُحيل إليه ثمّ رفض: يعود إلى العنوان العامّ", w.up.up && w.seen.at(-1).startsWith("x-db"), w.seen);
w.up.close();
console.log(bad ? `BAD ${bad}` : "all ok");
process.exit(bad ? 1 : 0);
