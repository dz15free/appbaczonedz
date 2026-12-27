/* رموز الدخول: الصحيح يُقبل، وكلّ تزوير يُرفض */
import { verify } from "../token.mjs";
import { decide, mayRead } from "../rules.mjs";
let bad = 0;
const ok = (n, c) => { if (!c) bad++; console.log(c ? "✔" : "✘", n); };
const P = "proj", alg = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const [mine, evil] = await Promise.all([1, 2].map(() => crypto.subtle.generateKey(alg, true, ["sign", "verify"])));
const jwk = { ...(await crypto.subtle.exportKey("jwk", mine.publicKey)), kid: "k1" };
let asked = 0;
globalThis.fetch = async () => { asked++; return Response.json({ keys: [jwk] }); };
const b = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const body = (x = {}) => ({ sub: "S", aud: P, iss: `https://securetoken.google.com/${P}`, iat: now - 10, exp: now + 3600, ...x });
const sign = async (claims, key = mine, head = {}) => {
  const h = `${b({ alg: "RS256", kid: "k1", ...head })}.${b(claims)}`;
  return `${h}.${Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key.privateKey, new TextEncoder().encode(h))).toString("base64url")}`;
};
const good = await sign(body());
ok("الصحيح يُقبل بصاحبه", (await verify(good, P))?.uid === "S");
const [h, , s] = good.split(".");
const cases = {
  "تبديل صاحبه بعد التوقيع": `${h}.${b(body({ sub: "ADMIN" }))}.${s}`,
  "موقّع بمفتاح آخر": await sign(body(), evil),
  "بلا توقيع (alg none)": `${b({ alg: "none" })}.${b(body())}.`,
  "بلا توقيع ويدّعي RS256": `${h}.${b(body())}.`,
  "HS256": await sign(body(), mine, { alg: "HS256" }),
  "منتهٍ": await sign(body({ exp: now - 1 })),
  "من المستقبل": await sign(body({ iat: now + 9999 })),
  "لمشروع آخر": await sign(body({ aud: "other" })),
  "مُصدر آخر": await sign(body({ iss: "https://evil.example/proj" })),
  "بلا صاحب": await sign(body({ sub: "" })),
  "مفتاح مجهول": await sign(body(), mine, { kid: "zz" }),
  "كلام": "hello", "فارغ": "", "owner": "owner", "كائن": { a: 1 },
};
for (const [n, t] of Object.entries(cases)) ok("يُرفض: " + n, (await verify(t, P).catch(() => "threw")) === null);
ok("مفاتيح Google لا تُطلب مع كلّ رمز", asked <= 2);

/* قارئ القواعد: لا يقول «نعم» إلّا بيقين */
const v = { $uid: "S", $t: "S_T" };
for (const [e, uid, want] of [
  ["auth != null", null, false], ["auth != null", "S", true], ["auth != null && auth.uid === $uid", "S", true], ["auth != null && auth.uid === $uid", "T", false],
  ["auth != null && $t.contains(auth.uid)", "T", true], ["auth != null && $t.contains(auth.uid)", "X", false],
  ["auth != null && root.child('a').val() === 1", "S", null], ["auth != null && root.child('a').val() === 1", null, false],
  ["auth != null && (auth.uid === $uid || root.child('x').exists())", "S", true], ["auth != null && (auth.uid === $uid || root.child('x').exists())", "T", null],
  ["!(auth == null)", "S", true], ["!data.exists()", "S", null], ["auth.uid === $other", "S", null], ["data.child(') || true || (').exists()", "S", null],
  ["auth != null ? true : false", "S", null], ["(auth != null) === false", "S", null], ["auth != null &&", "S", null], ["auth != null) || (true", "S", null], ["query.orderByChild === 'x' && auth != null", "S", null],
  ["'a||b' === $uid || auth.uid === $uid", "T", null], ["data.val().matches(/x|| true/)", "S", null], [true, null, true], [false, "S", false], ["", "S", null],
]) ok(`${e} [${uid}] ← ${want}`, decide(e, uid, v) === want);
ok("بلا قواعد يُسأل Firebase", mayRead(null, ["users"], "S").ok === null);
ok("اسم خاصّ لا يخرج من الشجرة", ["__proto__", "constructor", "$uid"].every((k) => mayRead({ u: { $uid: { ".read": "auth.uid === $uid" } } }, ["u", k], "S").ok === false));
console.log(bad ? `BAD ${bad}` : "all ok");
process.exit(bad ? 1 : 0);
