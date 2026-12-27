/* كلّ اختبارات الوسيط، واحداً بعد آخر (لا معاً: قاعدة المحاكي واحدة).
     npm run test:realtime                    كلّها
     npm run test:realtime -- room load       بعضها
   المحاكي يشغّله أمر npm، والوسيط يُشغَّل هنا ويُغلق عند الانتهاء. */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { open, sleep, startGate, stats } from "./lib.mjs";

const ALL = ["token", "redirect", "room", "permissions", "diff", "site", "load", "outage", "crash"];
const want = process.argv.slice(2).filter((x) => ALL.includes(x));
const gate = startGate(8790);
process.on("exit", () => gate.kill("SIGKILL"));
for (let i = 0; ; i++) {
  if (await stats().then(() => true, () => false)) break;
  if (i > 60) { console.error("الوسيط لم يبدأ"); process.exit(1); }
  await sleep(700);
}
const run = (name, ...args) => new Promise((done) => {
  const p = spawn(process.execPath, [...process.execArgv, fileURLToPath(new URL(`${name}.mjs`, import.meta.url)), ...args], { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { out += d; });
  const t = setTimeout(() => p.kill("SIGKILL"), 120_000);
  p.on("close", (code) => { clearTimeout(t); done({ code, out: out.split("\n").filter((l) => l.trim() && !/FIREBASE WARN|^\[20|Assertion failed/.test(l)) }); });
});
let bad = 0;
for (const name of want.length ? want : ALL) {
  if (name === "diff") await open();
  const res = name === "diff" ? await Promise.all([1, 2, 3].map((s) => run(name, String(s * 10 + 1)))) : [await run(name)];
  for (const { code, out } of res) {
    if (code) bad++;
    console.log(`${code ? "✘" : "✔"} ${name}: ${out.at(-1)?.slice(0, 200) ?? ""}`);
    if (code) console.log(out.slice(0, -1).filter((l) => !l.startsWith("✔")).join("\n").slice(0, 3000));
  }
}
process.exit(bad ? 1 : 0);
