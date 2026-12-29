import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {performance,monitorEventLoopDelay,PerformanceObserver} from "node:perf_hooks";
import {setTimeout as delay} from "node:timers/promises";
import {pathToFileURL} from "node:url";
const { MappingStore }=await import(pathToFileURL(path.resolve("packages/mapping-store/dist/index.js")).href);
const root=process.env.HOME, directory=path.join(root,"data");
const state=path.join(root,"beats.ndjson");
const ident={pid:process.pid,run:randomUUID(),bootEstimate:Date.now()-os.uptime()*1000};
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const n=5,initial=Number(process.argv[2]),period=10000,seed=Number(process.argv[3]);
const rep=Number(process.argv[4]);assert.ok([200,440,680,1500].includes(initial)&&Number.isSafeInteger(seed)&&Number.isInteger(rep)&&rep>=-1&&rep<12);
const items=Array.from({length:n},(_,i)=>{
  const hostThreadId="s-"+seed+"-"+i, nativeSessionId="session-"+hostThreadId;
  const common={harnessId:"pi",nativeSessionId,formatVersion:1};
  const make=j=>({hostTurnId:"turn-"+i+"-"+j,
    nativeTurnRef:{...common,nativeTurnKey:"native-"+j},
    nativeCheckpointRef:{...common,checkpointId:"checkpoint-"+j}});
  return {hostThreadId,nativeSessionRef:{...common,locator:{sessionFile:"/synthetic/"+i+".jsonl"}},
    turnMappings:Array.from({length:initial},(_,j)=>make(j)),make};
});
const input=digest(items);
const store=new MappingStore({directory});
await store.initialize();
await Promise.all(items.map(async({hostThreadId,nativeSessionRef,turnMappings})=>{
  await store.createProvisional({hostThreadId,createRequestId:"new-"+hostThreadId,harnessId:"pi",cwd:"/synthetic/"+hostThreadId,
    transportModelId:"codexhost/pi-native",ephemeral:false,historyMode:"legacy"});
  await store.commitReady({hostThreadId,nativeSessionRef,turnMappings});
}));
const verify=async(target,chosen=items)=>{
  const rows=await Promise.all(chosen.map(x=>target.getThread(x.hostThreadId)));
  for(const [i,row] of rows.entries()){
    const x=chosen[i];
    assert.equal(row.hostThreadId,x.hostThreadId);
    assert.deepEqual(row.nativeSessionRef,x.nativeSessionRef);
    assert.deepEqual(row.turnMappings,x.turnMappings);
  }
  assert.equal((await target.listThreadSummaries()).length,n);
};
await verify(store);const startRows=await Promise.all(items.map(x=>store.getThread(x.hostThreadId)));
const tree=p=>fs.readdirSync(p,{withFileTypes:true}).reduce((s,f)=>{
  const q=path.join(p,f.name);
  return s+(f.isDirectory()?tree(q):f.isFile()?fs.statSync(q).size:0);
},0);
const startSize=tree(directory),clock=()=>performance.now(),startCPU=process.cpuUsage(),start=clock(),trace=[];
for(const wave of [0,1,2]){
 const changes=items.map(x=>x.make(x.turnMappings.length));
 for(const [i,x] of items.entries())x.turnMappings.push(changes[i]);
 const t0=clock();
 const results=await Promise.all(items.map((x,i)=>store.upsertTurnMappings(x.hostThreadId,[changes[i]])));
 const t1=clock();
 const reads=await Promise.all(items.map(x=>store.getThread(x.hostThreadId)));
 const t2=clock();
 const brief=await store.listThreadSummaries();
 const t3=clock();
 assert.equal(brief.length,5);
 for(const [i,row] of reads.entries()){
  const x=items[i];
  assert.equal(row.revision,startRows[i].revision+wave+1);
  assert.equal(row.hostThreadId,x.hostThreadId);
  assert.deepEqual(row.turnMappings,x.turnMappings);
  assert.deepEqual(row.nativeSessionRef,x.nativeSessionRef);
  assert.deepEqual(results[i].turnMappings,x.turnMappings);
 }
 const t4=clock();trace.push({wave,upsert:t1-t0,read:t2-t1,summary:t3-t2,verify:t4-t3});
}
const done=clock(),cpu=process.cpuUsage(startCPU),endSize=tree(directory);
const tOpen=clock();await store.close();
const next=new MappingStore({directory});await next.initialize();
const openMs=clock()-tOpen;await verify(next);
for(const [i,x] of items.entries()){
 const row=await next.getThread(x.hostThreadId);
 assert.equal(row.revision,startRows[i].revision+3);
 assert.equal(row.turnMappings.length,initial+3)
}
await next.close();
console.log('HISTORY_ROW '+JSON.stringify({rep,seed,initial,systems:n,changes:15,verified:15,trace,startSize,endSize,input,output:digest(items),openMs,elapsed:done-start,cpuMs:(cpu.user+cpu.system)/1000,ok:true}));
