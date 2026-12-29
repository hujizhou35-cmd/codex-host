import {fork} from "node:child_process";
import {mkdtempSync,readFileSync,readdirSync} from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {clock,dist,envInfo,round} from "./bench-support.mjs";
import {seed} from "./official-input.mjs";
import assert from "node:assert/strict";
const rounds=Number(process.argv[2]||10);
envInfo();
const all=[],locked=new Map();
function hashHistory(root){
  const dir=path.join(root,"sessions","2025","01","05");
  const h=createHash("sha256");
  for(const name of readdirSync(dir).sort())h.update(readFileSync(path.join(dir,name)));
  return h.digest("hex");
}
async function session(mode,root,group,run){
 const env={LAB_BIN:process.env.LAB_BIN,HOME:root,USERPROFILE:root,CODEX_HOME:root,CODEXHOST_DATA_DIR:path.join(root,"host-data"),APPDATA:path.join(root,"roam"),LOCALAPPDATA:path.join(root,"local"),PATH:process.env.PATH,LANG:"C.UTF-8",CI:"true",TEMP:path.join(root,"scratch"),TMP:path.join(root,"scratch"),TMPDIR:path.join(root,"scratch")};
 for(let k of ["SystemRoot","WINDIR","COMSPEC","PATHEXT"])if(process.env[k])env[k]=process.env[k];
 const t=clock();
 const child=fork(".lab/official-client.mjs",[mode,root,group],{env,windowsHide:true,stdio:["ignore","inherit","inherit","ipc"]});
 let sample;
 child.on("message",m=>{sample=m});
 const ended=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{child.kill();reject(Error("owned client timeout "+mode))},group==="resource"?150000:60000);
   child.on("error",reject);
   child.on("exit",(code,signal)=>{clearTimeout(timer);if(code!==0||!sample)return reject(Error("child exit "+code+" "+signal));resolve(clock())});
 });
 assert.equal(hashHistory(root),locked.get(root));
 const {phases:p,batches,resources,received,notices,duplicates,debug,exit,self}=sample;
 const times={node:p.node-t,modules:p.modules-p.node,preSpawn:p.spawn-p.modules,spawn:p.spawned-p.spawn,initialize:p.initialize-t,first:p.first-t,config:p.config-t,readInitial:p.first-p.initialize,officialExit:p.exited-p.close,shutdown:ended-p.close,afterExit:ended-p.exited,total:ended-t};
 for(const k in times)times[k]=round(times[k]);
 console.log("SESSION",mode,group,run,JSON.stringify({times,received,notices,duplicates,debug,exit,self}));
 if(group==="resource"){
   for(const s of resources)console.log("RESOURCE",mode,s.tag,JSON.stringify(s));
   return;
 }
 console.log("REQUESTS",mode,group,run,JSON.stringify(batches.map(({name,n,ms,lat,bytes})=>[name,n,ms,lat,bytes])));
 all.push({mode,group,run,times,batches,self});
}
let hash;
function make(){
 const root=mkdtempSync(path.join(process.env.HOME,"native-"));
 const a=seed(root);
 if(!hash)console.log("CORPUS",JSON.stringify(a));
 hash??=a.textSHA256;assert.equal(hash,a.textSHA256);
 locked.set(root,hashHistory(root));
 return root;
}
for(let i=0;i<rounds;i++){
  const order=i%2===0?["direct","host"]:["host","direct"];
  const roots={direct:make(),host:make()};
  for(const mode of order)await session(mode,roots[mode],"clean",i);
  for(const mode of [...order].reverse())await session(mode,roots[mode],"repeat",i);
}
for(const mode of ["direct","host"]){
 for(const group of ["clean","repeat"]){
   const a=all.filter(x=>x.mode===mode&&x.group===group);
   const b=a.flatMap(x=>x.batches);
   const phases=Object.fromEntries(Object.keys(a[0].times).map(k=>[k,dist(a.map(x=>x.times[k]))]));
   console.log("TIMING",mode,group,JSON.stringify(phases));
   for(const name of new Set(b.map(x=>x.name))){
     const v=b.filter(x=>x.name===name);
     const total=v.reduce((s,x)=>s+x.ms,0);
     console.log("BATCH",mode,group,name,JSON.stringify({batchMs:dist(v.map(x=>x.ms)),rpcMs:dist(v.flatMap(x=>x.lat)),rps:round(1000*v.reduce((s,x)=>s+x.n,0)/total),bytes:dist(v.map(x=>x.bytes))}));
   }
 }
}
for(const mode of ["direct","host"])await session(mode,make(),"resource",0);
console.log("NATIVE_DONE",all.length,"sessions excluding 2 resource sessions",all.reduce((a,r)=>a+r.batches.reduce((s,b)=>s+b.n,0)+3,0),"timed replies, no delivery or shutdown failures");
