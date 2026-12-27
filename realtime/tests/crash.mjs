/* الوسيط يموت فجأة أثناء حصّة */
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
/* الوسيط يموت فجأة، وتلميذ يغلق صفحته أثناء موته */
await admin("PUT","notifications/S/a/t",1);let dv={};onValue(ref(mk(9000,"T"),"presence/r"),s=>dv=s.val()??{});await until(()=>dv.S);
con=[];kill();const dead=await until(()=>st().then(()=>false,()=>true),8000);ok("الوسيط قُتل فعلاً",dead);await until(()=>con.includes(false),15000);D.goOffline(S);await sleep(500);ok("بعد القتل: الحضور معلّق كما يُتوقّع",!!dv.S,dv);
const t=Date.now();await start();console.log("   عاد الوسيط بعد",Date.now()-t,"ms");ok("عند عودته يمحو حضور من رحل",await until(()=>!dv.S,20000),dv);
await admin("PUT","notifications/T/a/t",7);let tv;onValue(ref(T,"notifications/T/a/t"),s=>tv=s.val());ok("ومن بقي يعود وحده",await until(()=>tv===7,30000),tv);
D.goOnline(S);ok("والعائد يظهر من جديد",await until(()=>dv.S&&pres.S,30000),[dv,pres]);
/* نشر نسخة جديدة والناس متّصلون: يخرجون ويعودون، ولا يمحو الانصرافُ حضورَ العائد */
con=[];let gaps=0;const w=onValue(ref(S,"presence/r"),s=>{if(!s.val()?.S)gaps++});await sleep(300);const dr=await st("drain");ok("التفريغ يُخرج المتّصلين",dr.drained===2,dr);
ok("ويعودون وحدهم",await until(()=>con.at(-1)===true&&con.includes(false),20000),con);await sleep(3000);
const af=await st();ok("إلى نسخة جديدة",af.clients===2&&af.connects===2,af);ok("والعائد حاضر عند الجميع",!!dv.S&&!!pres.S,[dv,pres]);
await admin("PUT","notifications/T/a/t",8);ok("وتصله التغييرات",await until(()=>tv===8),tv);
D.goOffline(S);ok("ثمّ إن رحل مُحي حضوره",await until(()=>!dv.S,8000),dv);
console.log(`${n-bad}/${n}`);process.exit(bad?1:0);
