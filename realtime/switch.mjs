/* نشر الوسيط ونقل كلّ المتّصلين إلى النسخة الجديدة:
     node realtime/switch.mjs on       الوضع العاديّ
     node realtime/switch.mjs direct   طوارئ: الكلّ إلى Firebase مباشرة، بلا نشر للموقع
   يحتاج STATS_KEY في realtime/.dev.vars (الملفّ خارج git). */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), mode = process.argv[2];
if (mode !== "on" && mode !== "direct") { console.log("on | direct"); process.exit(1); }
const key = /^STATS_KEY=(\S+)/m.exec(fs.readFileSync(path.join(here, ".dev.vars"), "utf8"))[1];
const bin = path.join(process.env.BZ_MODULES ?? path.join(here, "../node_modules"), "wrangler/bin/wrangler.js");
const r = spawnSync(process.execPath, [bin, "deploy", "-c", path.join(here, "wrangler.toml"), "--var", `MODE:${mode}`], { encoding: "utf8" });
if (r.status !== 0) { console.log(r.stdout, r.stderr); process.exit(1); }
console.log(/Version ID: \S+/.exec(r.stdout)?.[0]);
const ask = (p) => fetch(`https://rt.baczone.app/${p}`, { headers: { "x-stats-key": key } }).then((x) => x.json(), () => null);
await new Promise((x) => setTimeout(x, 5000));           // حتى تصل النسخة إلى كلّ مكان
for (let i = 0; i < 6; i++) {
  console.log("drain", JSON.stringify(await ask("drain")));
  await new Promise((x) => setTimeout(x, 3000));
  const s = await ask("stats");
  console.log("stats", JSON.stringify(s));
  if (s?.mode === mode && s.minutes === 0) process.exit(0);
}
console.log("لم تنتقل بعد: أعد الأمر"); process.exit(1);
