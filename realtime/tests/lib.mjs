/* أدوات الاختبارات: المحاكي على 9000، والوسيط على 8790 (تشغيلهما في run.mjs) */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { initializeApp } from "firebase/app";
import * as D from "firebase/database";
export { D, initializeApp };
const root=fileURLToPath(new URL("../../",import.meta.url));
export const tmp=path.join(os.tmpdir(),"bz-realtime");fs.mkdirSync(tmp,{recursive:true});
/** وسيط محليّ على منفذ، يقرأ من محاكٍ على منفذ آخر */
export function startGate(port,db=9000){
 const conf=path.join(tmp,`gate-${port}.toml`),state=path.join(tmp,`state-${port}`);
 fs.writeFileSync(conf,`name = "rt-local"
main = ${JSON.stringify(path.join(root,"realtime/worker.mjs").replace(/\\/g,"/"))}
compatibility_date = "2026-11-01"
[[durable_objects.bindings]]
name = "GATEWAY"
class_name = "Gateway"
[[migrations]]
tag = "v1"
new_sqlite_classes = ["Gateway"]
[vars]
DATABASE_URL = "http://127.0.0.1:${db}"
DATABASE_NS = "rt-test"
DATABASE_SECRET = "owner"
PROJECT_ID = "rt-test"
ORIGINS = "*"
STATS_KEY = "local"
MODE = "on"
`);
 const bin=path.join(process.env.BZ_MODULES??path.join(root,"node_modules"),"wrangler/bin/wrangler.js"),log=fs.openSync(path.join(tmp,`gate-${port}.log`),"a");
 return spawn(process.execPath,[bin,"dev","-c",conf,"--port",String(port),"--ip","127.0.0.1","--local","--persist-to",state,"--show-interactive-dev-session=false","--inspector-port",String(port+500)],{stdio:["ignore",log,log]});
}
export const E="http://127.0.0.1:9000", H={Authorization:"Bearer owner"};
export const admin=(m,p,v,q="")=>fetch(`${E}/${p}.json?ns=rt-test${q}`,{method:m,headers:H,body:v===undefined?undefined:JSON.stringify(v)}).then(async r=>({s:r.status,etag:r.headers.get("etag"),v:await r.json().catch(()=>null)}));
export const rules=(t=fs.readFileSync(path.join(root,"firebase-rtdb-rules.json"),"utf8"))=>fetch(`${E}/.settings/rules.json?ns=rt-test`,{method:"PUT",headers:H,body:t}).then(r=>r.status);
let k=0;
export const mk=(port,uid,extra={})=>{const app=initializeApp({projectId:"rt-test",databaseURL:"https://rt-test.firebaseio.com",apiKey:"x"},"a"+process.pid+"_"+k++);const db=D.getDatabase(app);D.connectDatabaseEmulator(db,"127.0.0.1",port,uid?{mockUserToken:{sub:uid,email:uid+"@x",...extra}}:undefined);return db};
export const stats=(p="stats")=>fetch("http://127.0.0.1:8790/"+p,{headers:{"x-stats-key":"local"}}).then(r=>r.json());
export const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
export const within=(p,ms=8000,n="timeout")=>Promise.race([p,sleep(ms).then(()=>{throw new Error(n)})]);
export const val=(db,p)=>within(D.get(D.ref(db,p))).then(s=>s.val(),e=>"ERR:"+(/permission/i.test(e.message)?"denied":e.message.slice(0,60)));
export const open=async()=>{await rules('{"rules":{".read":true,".write":true,"$d":{"i":{".indexOn":["n","s","k/z"]},"l":{".indexOn":".value"}}}}');await stats("reload")};
