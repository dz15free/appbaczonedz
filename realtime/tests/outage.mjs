/* انقطاع Firebase عن الوسيط: لحظة، ثمّ طويلاً */
import {startGate,D,mk,admin,rules,stats,sleep,val} from "./lib.mjs";import {spawn} from "node:child_process";import {fileURLToPath} from "node:url";
const {ref,onValue,set,onDisconnect,update}=D;const ctl=(p)=>fetch("http://127.0.0.1:9002"+p).then(r=>r.text());
let bad=0,n=0;const ok=(name,c,x="")=>{n++;if(!c)bad++;console.log(c?"✔":"✘",name,c?"":JSON.stringify(x)?.slice(0,300))};
const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t+1;await sleep(50)}return 0};
const px=spawn(process.execPath,[fileURLToPath(new URL("proxy.mjs",import.meta.url))],{stdio:"ignore"});let gw;
const start=()=>{gw=startGate(8793,9001);return until(()=>st().then(()=>true,()=>false),40000)};
const st=(p="stats")=>fetch("http://127.0.0.1:8793/"+p,{headers:{"x-stats-key":"local"}}).then(r=>r.json());
const kill=()=>{gw.kill("SIGKILL")};
process.on("exit",()=>{kill();px.kill()});
await rules();await admin("PUT","",{users:{S:{name:"s"},T:{name:"t",role:"teacher"}},rooms:{r:{ownerId:"T",name:"r",type:"public"}},notifications:{S:{a:{t:1}},T:{a:{t:1}}}});
ok("الوسيط يبدأ",await start());
const S=mk(8793,"S"),T=mk(8793,"T");let v,con=[],pres={};onValue(ref(S,"notifications/S/a/t"),s=>v=s.val(),e=>v="ERR "+e.message);onValue(ref(S,".info/connected"),s=>con.push(s.val()));onValue(ref(T,"presence/r"),s=>pres=s.val()??{},e=>pres="ERR");
onValue(ref(S,".info/connected"),s=>{if(s.val())onDisconnect(ref(S,"presence/r/S")).remove().then(()=>set(ref(S,"presence/r/S"),{name:"s"}))});
ok("بداية سليمة",await until(()=>v===1&&pres.S),[v,pres]);
/* انقطاع قصير بين الوسيط وFirebase */
con=[];await ctl("/drop");await admin("PUT","notifications/S/a/t",2);const a=await until(()=>v===2);ok("انقطاع Firebase لحظة: ما تغيّر أثناءه يصل",a,v);ok("ولم ينقطع المتصفّح",!con.includes(false),con);console.log("   بعد",a,"ms");
/* انقطاع طويل */
await ctl("/block");await admin("PUT","notifications/S/a/t",3);let wrote=null;const w=set(ref(S,"notifications/S/a/r"),true).then(()=>wrote=true,e=>wrote="ERR "+e.message);
const down=await until(()=>con.includes(false),35000);ok("انقطاع طويل: المتصفّح يعلم أنّه مقطوع ولا يُخدع",down,con);console.log("   بعد",down,"ms");
await ctl("/open");ok("ثمّ يعود وحده بالجديد",await until(()=>v===3,40000),v);ok("والكتابة المعلّقة لم تضع",await until(()=>wrote===true,20000),wrote);ok("والحضور عاد",await until(()=>pres.S,10000),pres);
console.log(`${n-bad}/${n}`);
process.exit(bad?1:0);
