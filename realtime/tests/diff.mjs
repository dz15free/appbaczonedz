/* مقارنة عشوائية: الاستعلامات نفسها مباشرة وعبر الوسيط، بعد كلّ دفعة كتابات.

   لكلّ مستمع صفحته: مكتبة Firebase نفسها تخطئ أحياناً حين تجمع الصفحة الواحدة
   مستمعاً كاملاً واستعلاماً محدوداً على مسار واحد — ومباشرة بلا وسيط أيضاً. */
import {D,mk,admin,rules,sleep,within} from "./lib.mjs";
const {ref,query,orderByChild,orderByKey,orderByValue,limitToLast,limitToFirst,equalTo,startAt,endAt,onValue,set,update,remove,push,runTransaction,increment,serverTimestamp,get}=D;
const seed=+process.argv[2]||1,rounds=+process.argv[3]||40;let x=seed*7919+13;const rnd=(n)=>{x=(x*1103515245+12345)&0x7fffffff;return Math.floor(x/65536)%n};
const R0="d"+seed;await admin("PUT",R0,{});
const Q=[r=>r("d"),r=>r("d/i"),r=>r("d/i/a1"),r=>query(r("d/i"),limitToLast(3)),r=>query(r("d/i"),orderByChild("n"),limitToLast(4)),r=>query(r("d/i"),orderByChild("n"),limitToFirst(2)),r=>query(r("d/i"),orderByChild("s"),equalTo("x")),r=>query(r("d/i"),orderByChild("n"),startAt(3),endAt(7)),r=>query(r("d/i"),orderByChild("n")),r=>query(r("d/l"),orderByValue(),limitToLast(3)),r=>query(r("d/i"),orderByKey(),startAt("a3"),limitToFirst(3)),r=>query(r("d/i"),orderByChild("k/z"),limitToLast(2)),r=>r("d/i/a2/k"),r=>query(r("d/i"),orderByChild("s"),startAt("w"),endAt("w\uf8ff"),limitToLast(2)),r=>r("d/none")];
const A=mk(9000,"S"),P=8790,G=[mk(P,"S"),mk(P,"T"),mk(P,"U")];
const S=[];const open=(i,g)=>{const X=mk(9000,"S"),Y=mk(P,"T");const s={X,Y,i,g,a:undefined,b:undefined,off:[]};s.off.push(onValue(Q[i](p=>ref(X,R0+p.slice(1))),v=>{s.a=JSON.stringify([v.val(),keys(v)])}),onValue(Q[i](p=>ref(Y,R0+p.slice(1))),v=>{s.b=JSON.stringify([v.val(),keys(v)])}));S.push(s)};
const keys=(v)=>{const k=[];v.forEach(c=>{k.push(c.key)});return k};
Q.forEach((_,i)=>open(i,i%2));
const id=()=>"a"+(rnd(9)+1),item=()=>({n:rnd(10),s:"wxyz"[rnd(4)],...(rnd(2)?{k:{z:rnd(9),y:"é/ü".replace("/","")}}:{})});
let bad=0,sdk=0;const settle=async(tag)=>{for(let t=0;t<60;t++){if(S.every(s=>s.a!==undefined&&s.a===s.b))return;await sleep(50)}const T=(await admin("GET",R0)).v;const {window_,clean}=await import("../tree.mjs");for(const s of S)if(s.a!==s.b){const r=Q[s.i](p=>ref(A,R0+p.slice(1))),pt=r.ref.toString().split("/").slice(4).map(decodeURIComponent);let v=clean(T);for(const k of pt)v=v?.[k]??null;const truth=window_(v,r._queryObject);const eq=(a)=>JSON.stringify(Object.keys(JSON.parse(a??"[null]")[0]??{}).sort())===JSON.stringify(Object.keys(truth??{}).sort());console.log("   truth says: direct",eq(s.a),"gate",eq(s.b));if(eq(s.b)&&!eq(s.a)){sdk++;s.off.forEach(f=>f());S.splice(S.indexOf(s),1);continue}bad++;console.log("✘",tag,"q"+s.i,"\n direct",s.a?.slice(0,300),"\n gate  ",s.b?.slice(0,300))}};
await settle("start");
const ops=[db=>set(ref(db,R0+"/i/"+id()),item()),db=>update(ref(db,R0+"/i/"+id()),{n:rnd(10)}),db=>remove(ref(db,R0+"/i/"+id())),db=>update(ref(db,R0),{["i/b"+rnd(3)+"/n"]:rnd(10),["i/"+id()]:item(),["l/"+id()]:rnd(20)}),db=>set(ref(db,R0+"/l/"+id()),rnd(20)),db=>runTransaction(ref(db,R0+"/i/"+id()+"/n"),n=>(n??0)+1),db=>update(ref(db,R0+"/i/"+id()),{n:increment(1)}),db=>set(ref(db,R0+"/arr"),[1,2,{a:3}]),db=>push(ref(db,R0+"/i"),item()),db=>set(ref(db,R0+"/i"),{a1:item(),a2:item(),5:item(),10:item()}),db=>set(ref(db,R0+"/i/"+id()+"/k"),"leaf"),db=>remove(ref(db,R0+"/i"))];
const W=[4,4,3,3,2,3,2,1,2,.3,1,.2];const pick=()=>{let t=rnd(1000)/1000*W.reduce((a,b)=>a+b);for(let i=0;i<W.length;i++)if((t-=W[i])<0)return ops[i];return ops[0]};
for(let r=0;r<rounds&&!bad;r++){
 const dbs=[A,...G];const n=1+rnd(6);const ps=[];for(let j=0;j<n;j++){const w=rnd(4);ps.push(within(pick()(dbs[w]),8000,"op timeout").catch(e=>{if(e.message==="set")return;bad++;console.log("✘ op",w?"gate":"direct",e.message)}))}await Promise.all(ps);
 if(rnd(4)===0&&S.length>6){const [s]=S.splice(rnd(S.length),1);s.off.forEach(f=>f());D.goOffline(s.X);D.goOffline(s.Y)}
 if(rnd(3)===0)open(rnd(Q.length),rnd(3));
 await settle("round "+r);
 const i=rnd(Q.length),g=rnd(3),[p,q]=await Promise.all([get(Q[i](p=>ref(A,R0+p.slice(1)))),get(Q[i](p=>ref(G[g],R0+p.slice(1))))]);if(JSON.stringify([p.val(),keys(p)])!==JSON.stringify([q.val(),keys(q)])){bad++;console.log("✘ get q"+i,"\n",JSON.stringify(p.val())?.slice(0,300),"\n",JSON.stringify(q.val())?.slice(0,300))}
}
console.log(`seed ${seed}: ${bad?"BAD "+bad:"ok"} rounds ${rounds}, direct-was-wrong ${sdk}, listeners ${S.length}`);process.exit(bad?1:0);
