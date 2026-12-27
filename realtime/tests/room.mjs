/* ما تعتمد عليه الحصّة: الحضور، والوميض، والتزاحم، والرفض، وتبديل الحساب */
import {D,mk,admin,rules,stats,sleep,within,val} from "./lib.mjs";
const {ref,onValue,set,update,remove,onDisconnect,runTransaction,goOffline,goOnline,get,push,increment}=D;
let bad=0,n=0;const ok=(name,c,x="")=>{n++;if(!c)bad++;console.log(c?"✔":"✘",name,c?"":JSON.stringify(x)?.slice(0,300))};
const until=async(f,ms=6000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await sleep(40)}return false};
await rules();await stats("reload");
await admin("PUT","",{users:{S:{name:"s",role:"student",points:0},T:{name:"t",role:"teacher"},B:{name:"b"},K:{name:"k",points:0}},rooms:{r:{ownerId:"T",name:"r",type:"public"},paid:{ownerId:"T",isPaid:true,price:1}},roomLive:{paid:{board:{v:1}}},userAccess:{B:{room:{paid:{at:1}}}},notifications:{S:{a:{t:1}}}});
const S=mk(8790,"S"),T=mk(8790,"T"),B=mk(8790,"B"),Dir=mk(9000,"T");
/* حضور: يراه المتّصل مباشرة (التطبيق) والمتّصل بالوسيط، ويُمحى عند الإغلاق */
let seenT={},seenD={};onValue(ref(T,"presence/r"),s=>seenT=s.val()??{});onValue(ref(Dir,"presence/r"),s=>seenD=s.val()??{});
await onDisconnect(ref(S,"presence/r/S")).remove();await set(ref(S,"presence/r/S"),{name:"s",lastActive:D.serverTimestamp()});
ok("الحضور يصل إلى الوسيط والتطبيق",await until(()=>seenT.S&&seenD.S),[seenT,seenD]);
const t0=Date.now();goOffline(S);ok("الخروج يمحوه عند الاثنين",await until(()=>!seenT.S&&!seenD.S),[seenT,seenD]);console.log("   بعد",Date.now()-t0,"ms");
goOnline(S);
/* إلغاء الحذف */
await onDisconnect(ref(S,"presence/r/S")).remove();await set(ref(S,"presence/r/S"),{name:"s"});await onDisconnect(ref(S,"presence/r/S")).cancel();goOffline(S);await sleep(500);ok("الإلغاء يُبقيه",!!seenD.S);goOnline(S);await remove(ref(S,"presence/r/S"));
/* وميض: بعد كلّ كتابة لا تعود القيمة القديمة */
{const seq=[];const p=ref(S,"notifications/S/a/t");const off=onValue(p,s=>seq.push(s.val()));await until(()=>seq.length);let back=0;const all=[];for(let i=10;i<90;i++){all.push(set(p,i));if(i%7===0)await all.at(-1);if(i%5===0)await sleep(3)}await Promise.all(all);await sleep(200);for(let i=1;i<seq.length;i++)if(seq[i]<seq[i-1])back++;ok("80 كتابة سريعة: لا قيمة قديمة تعود",back===0&&seq.at(-1)===89,seq);off()}
/* تزاحم */
{const five=Array.from({length:6},()=>mk(8790,"K"));five.push(mk(9000,"K"));await Promise.all(five.map(d=>within(Promise.all([1,2,3].map(()=>runTransaction(ref(d,"users/K"),u=>u&&({...u,points:(u.points??0)+1})))),20000)));const v=(await admin("GET","users/K/points")).v;ok("21 معاملة متزاحمة (6 صفحات + التطبيق): لا تضيع واحدة",v===21,v);five.forEach(goOffline)}
/* الرفض */
ok("كتابة ممنوعة تُرفض",await set(ref(S,"users/T/name"),"x").then(()=>false,e=>/PERMISSION/.test(e.message)));
ok("ولا يُكتب شيء",(await admin("GET","users/T/name")).v==="t");
ok("غرفة مدفوعة: مشترٍ يقرأ، وغيره لا",(await val(B,"roomLive/paid/board"))?.v===1&&(await val(S,"roomLive/paid/board"))==="ERR:denied");
ok("مسار الإعدادات والقفز مرفوضان",await (async()=>{const W=new WebSocket("ws://127.0.0.1:8790/.ws?v=5&ns=rt-test");const got={};await new Promise(r=>W.onopen=r);W.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==="d"&&"r"in m.d)got[m.d.r]=m.d.b.s};["/.settings/rules","/a/../users","/users/..","/","/reports/$x"].forEach((p,i)=>{W.send(JSON.stringify({t:"d",d:{r:i+1,a:"q",b:{p,h:""}}}));W.send(JSON.stringify({t:"d",d:{r:i+11,a:"g",b:{p,q:{}}}}));W.send(JSON.stringify({t:"d",d:{r:i+21,a:"p",b:{p,d:1}}}))});await until(()=>Object.keys(got).length===15);const all=Object.values(got);if(all.length!==15||all.some(x=>x!=="permission_denied"))console.log(got);W.close();return all.length===15&&all.every(x=>x==="permission_denied")})());
/* من عاد بعد انقطاع: جلسته القديمة لا تمحو حضوره الجديد */
{const hello=(ls)=>new Promise(r=>{const w=new WebSocket("ws://127.0.0.1:8790/.ws?v=5&ns=rt-test"+(ls?"&ls="+ls:""));let k=0;const wait={};w.req=(a,b)=>new Promise(x=>{wait[++k]=x;w.send(JSON.stringify({t:"d",d:{r:k,a,b}}))});w.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==="c"&&m.d.t==="h"){w.sid=m.d.d.s;r(w)}else if(m.t==="d"&&"r"in m.d)wait[m.d.r]?.(m.d.b)}});
 const tok=(u)=>[{alg:"none"},{sub:u,user_id:u,iat:1,exp:Date.now()/1000+3600|0,firebase:{sign_in_provider:"custom",identities:{}}},""].map((x,i)=>i<2?Buffer.from(JSON.stringify(x)).toString("base64url"):"").join(".");
 const a=await hello();await a.req("auth",{cred:tok("S")});await a.req("o",{p:"/presence/r/S",d:null});await a.req("p",{p:"/presence/r/S",d:{name:"old"}});
 const b=await hello(a.sid);await b.req("auth",{cred:tok("S")});await b.req("o",{p:"/presence/r/S",d:null});await b.req("p",{p:"/presence/r/S",d:{name:"new"}});await sleep(700);
 ok("العودة بعد انقطاع: الحضور باقٍ",(await admin("GET","presence/r/S/name")).v==="new"&&a.readyState>1,[(await admin("GET","presence/r")).v,a.readyState]);b.close();ok("ثمّ يُمحى بخروجه",await until(async()=>(await admin("GET","presence/r/S")).v===null))}
/* تغيير الحساب: لا يبقى لمن خرج ما كان يقرؤه */
{let got=null,err=null;const w=new WebSocket("ws://127.0.0.1:8790/.ws?v=5&ns=rt-test");const msgs=[];await new Promise(r=>w.onopen=r);w.onmessage=e=>msgs.push(JSON.parse(e.data));const tok=(u)=>[{alg:"none"},{sub:u,exp:Date.now()/1000+3600|0}].map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")+".";const s=(r,a,b)=>w.send(JSON.stringify({t:"d",d:{r,a,b}}));s(1,"auth",{cred:tok("S")});s(2,"q",{p:"/notifications/S",h:""});await until(()=>msgs.some(m=>m.d.r===2));s(3,"auth",{cred:tok("T")});await until(()=>msgs.some(m=>m.d.a==="c"));const cut=msgs.length;await admin("PUT","notifications/S/secret",{t:9});await sleep(400);ok("بعد تبديل الحساب لا يصل شيء من الأوّل",msgs.some(m=>m.d.a==="c"&&m.d.b.p==="notifications/S")&&!JSON.stringify(msgs.slice(cut)).includes("secret"),msgs.slice(-3));w.close()}
/* رمز انتهى ولم يُجدَّد: يُقال للمكتبة فتجدّده وتعود، ولا يبقى صاحبه يقرأ */
{const w=new WebSocket("ws://127.0.0.1:8790/.ws?v=5&ns=rt-test");let ac=false,shut=false;await new Promise(r=>w.onopen=r);w.onmessage=e=>{if(JSON.parse(e.data).d.a==="ac")ac=true};w.onclose=()=>shut=true;const old=[{alg:"none"},{sub:"S",iat:1,exp:Math.floor(Date.now()/1000)-60}].map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")+".";w.send(JSON.stringify({t:"d",d:{r:1,a:"auth",b:{cred:old}}}));ok("رمز منتهٍ: يُطلب تجديده ويُغلق",await until(()=>ac&&shut,20000),[ac,shut])}
console.log(`${n-bad}/${n}`,JSON.stringify(await stats()));process.exit(bad?1:0);
