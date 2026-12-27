/* طريق بين الوسيط والمحاكي يُقطع عند الطلب */
import net from "node:net";import http from "node:http";let block=false;const all=new Set();
net.createServer(c=>{if(block)return c.destroy();const u=net.connect(9000,"127.0.0.1");all.add(c);const end=()=>{all.delete(c);c.destroy();u.destroy()};c.pipe(u).pipe(c);for(const s of [c,u]){s.on("error",end);s.on("close",end)}}).listen(9001,"127.0.0.1");
http.createServer((q,r)=>{if(q.url==="/drop"||q.url==="/block"){block=q.url==="/block";for(const c of all)c.destroy()}if(q.url==="/open")block=false;r.end(String(all.size))}).listen(9002,"127.0.0.1");
