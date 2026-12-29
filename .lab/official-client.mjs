// A fresh process per activation. Reply endpoint = JSON decoded on the client.
// Startup measured from outside Node. Assertions and resource samples outside timed batches.
import {clock,delay,round,envInfo,bounded,snapshots,self} from "./bench-support.mjs";
import {ids,mark,turns} from "./official-input.mjs";
import {spawnOfficialAppServerConnection} from "../packages/host-runtime/dist/official-app-server-connection.js";
import {PassThrough} from "node:stream";
import {createInterface} from "node:readline";
import assert from "node:assert/strict";
import path from "node:path";
const [mode,root,measures]=process.argv.slice(2);
const res=measures==="resource",profile=process.env;
const e={HOME:root,USERPROFILE:root,LOCALAPPDATA:path.join(root,"local"),APPDATA:path.join(root,"roam"),LANG:"C.UTF-8",RUST_LOG:"error",CODEX_HOME:root,CODEXHOST_DATA_DIR:path.join(root,"host-data"),TMP:path.join(root,"scratch"),TEMP:path.join(root,"scratch"),TMPDIR:path.join(root,"scratch"),PATH:profile.PATH};
for (const k of ["SystemRoot","WINDIR","COMSPEC","PATHEXT"])if(profile[k])e[k]=profile[k];
const phases={node:clock()};
let con,run,clientIn,clientOut,debug=0;
const create=()=>{
  if(con)throw Error("extra official child");
  phases.spawn=clock();
  con=spawnOfficialAppServerConnection({stockCodexPath:profile.LAB_BIN,arguments:["app-server"],cwd:root,environment:e,closeTimeoutMs:3000});
  phases.spawned=clock();
  return con;
};
if(mode==="host"){
  const [{AppServerHost},{MappingStore},{FileExternalThreadQueueStore}]=await Promise.all([
    import("../packages/host-runtime/dist/app-server-host.js"),import("@codexhost/mapping-store"),import("../packages/host-runtime/dist/external-thread-queue-store.js")]);
  phases.modules=clock();
  const diag=new PassThrough();
  diag.on("data",b=>debug+=b.length);
  clientIn=new PassThrough();clientOut=new PassThrough();
  const host=new AppServerHost({stockCodexPath:profile.LAB_BIN,arguments:["app-server"],desktopInput:clientIn,desktopOutput:clientOut,diagnosticOutput:diag,
    mappingStore:new MappingStore({directory:e.CODEXHOST_DATA_DIR}),queuePersistence:new FileExternalThreadQueueStore(e.CODEXHOST_DATA_DIR),
    environment:e,externalAdapters:new Map(),createOfficialConnection:create});
  run=host.run();
}else{
  assert.equal(mode,"direct");
  phases.modules=clock();
  create();con.stderr.resume();clientIn=con.stdin;clientOut=con.stdout;
}
const out=createInterface({input:clientOut,crlfDelay:Infinity}),pending=new Map();
let seq=0,received=0,notices=0,duplicates=0;
out.on("line",line=>{
  const msg=JSON.parse(line);
  const at=clock();
  if(msg.method){notices++;return}
  const p=pending.get(msg.id);if(!p){duplicates++;return}
  pending.delete(msg.id);
  if(msg.error)return p.reject(Error(p.method+" "+msg.error.code+" "+String(msg.error.message).slice(0,110)));
  received++;
  p.resolve({data:msg.result,at,ms:round(at-p.t),bytes:Buffer.byteLength(line)});
});
const rpc=(method,params)=>{
  const id=++seq,p=Promise.withResolvers();
  pending.set(id,{...p,t:clock(),method});
  clientIn.write(JSON.stringify({id,method,params})+"\n");
  return bounded(p.promise,15000,method);
};
const read=j=>rpc("thread/read",{threadId:ids[j],includeTurns:true});
const check=(j,r)=>{
  assert.equal(r.data.thread.id,ids[j]);
  const text=JSON.stringify(r.data.thread.turns);
  for(let t=1;t<=turns[j];t++)if(!text.includes(mark(ids[j],t)))throw Error("omitted content "+j+"/"+t);
};
const batches=[],resources=[];
function sample(tag){
  if(res)resources.push({tag,end:clock(),stats:snapshots([process.pid,con.processId]),node:self()});
}
async function group(name,order){
  const t=clock();
  const results=await Promise.all(order.map(read));
  const finish=Math.max(...results.map(x=>x.at));
  const ms=round(finish-t);
  batches.push({name,n:order.length,ms,lat:results.map(x=>x.ms),bytes:results.reduce((a,x)=>a+x.bytes,0)});
  results.forEach((r,i)=>check(order[i],r));
}
try{
  phases.readyToSend=clock();
  const initialized=await rpc("initialize",{clientInfo:{name:"offline_probe",title:"Offline probe",version:"1"},capabilities:{experimentalApi:true}});
  phases.initialize=initialized.at;
  clientIn.write(JSON.stringify({method:"initialized",params:{}})+"\n");
  const first=await read(0);phases.first=first.at;check(0,first);
  const cfg=await rpc("config/read",{includeLayers:false});assert.ok(cfg.data.config);
  phases.config=cfg.at;
  sample("start");
  for(let r=0;r<(res?6:1);r++){
    for(let j of [0,4,1,3,2,4,0])await group("switch"+j,[j]);
    for(let size of [3,4,5])await group("different"+size,[4,0,2,1,3].slice(0,size));
    await group("same5",[4,4,4,4,4]);
    let cursor,previous;
    for(let p=0;p<3;p++){
      const page=await rpc("thread/turns/list",{threadId:ids[4],limit:5,...(cursor?{cursor}:{})});
      batches.push({name:"page"+p,n:1,ms:page.ms,lat:[page.ms],bytes:page.bytes});
      assert.equal(page.data.data.length,5);
      assert.ok(page.data.nextCursor);
      assert.notEqual(page.data.nextCursor,previous);
      assert.ok(JSON.stringify(page.data.data).includes("fixture-05-marker-"));
      cursor=page.data.nextCursor;previous=cursor;
    }
    if(r===1)sample("two");
  }
  sample("after");
  if(res){await delay(5000);sample("idle");}
  assert.equal(received,seq);assert.equal(pending.size,0);assert.equal(duplicates,0);
  phases.close=clock();
  clientIn.end();
  const code=run?await bounded(run,12000,"host.close"):0;
  phases.closed=clock();
  assert.equal(code,0);
  const exit=await bounded(con.closed,10000,"official.close");
  phases.exited=clock();
  if(exit.error||exit.code!==0)throw Error("official exit "+JSON.stringify(exit));
  out.close();
  process.send({phases,batches,resources,received,notices,duplicates,debug,exit,self:self()});
} catch(err){
  console.error("FAILED_PROTOCOL",mode,JSON.stringify({seq,received,duplicates,debug,phases}),err.message.slice(0,210));
  clientIn.end();await con?.stopProcess?.();throw err;
}
