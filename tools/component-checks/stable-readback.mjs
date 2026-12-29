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
const n=5,initial=440,period=10000,seed=270402;
const maxTick=1440;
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
await verify(store);
const revisions=new Map(),current=new Map();
for(const x of items){
 const v=await store.getThread(x.hostThreadId);
 const item=v.turnMappings.at(-1);
 assert.deepEqual(item,x.turnMappings.at(-1));
 const write=await store.upsertTurnMappings(x.hostThreadId,[item]);
 assert.equal(write.revision,v.revision+1);
 const after=await store.getThread(x.hostThreadId);
 assert.equal(after.revision,write.revision);
 assert.deepEqual(after.turnMappings,x.turnMappings);
 current.set(x.hostThreadId,after.turnMappings.at(-1));
 revisions.set(x.hostThreadId,after.revision);
}
await verify(store);
console.log("READBACK_CHECK",JSON.stringify({threads:n,count:n*initial,revisions:[...revisions.values()]}));
const tree=p=>fs.readdirSync(p,{withFileTypes:true}).reduce((s,f)=>{
  const q=path.join(p,f.name);
  return s+(f.isDirectory()?tree(q):f.isFile()?fs.statSync(q).size:0);
},0);
let collections=0, gcMs=0;
const gc=new PerformanceObserver(list=>{for(const x of list.getEntries()){collections++;gcMs+=x.duration;}});
gc.observe({entryTypes:["gc"]});
const histogram=monitorEventLoopDelay({resolution:40});
histogram.enable();
const t0=performance.now(),wall=Date.now();
let prev=t0,writes=0,reads=0,peakGap=0,peakOperation=0;
const output=record=>{
  const line=JSON.stringify(record);
  fs.appendFileSync(state,line+"\n");
  console.log("BEAT "+line);
};
output({...ident,wall,seed,input,initial,n,period,maxTick,tick:0});
for(let tick=1;tick<=maxTick;tick++){
  const targetTime=t0+tick*period;
  while(targetTime>performance.now())await delay(Math.max(1,targetTime-performance.now()));
  const start=performance.now(),gap=start-prev;
  prev=start;
  peakGap=Math.max(peakGap,gap);
  const chosen=tick%6===0?items:[items[(tick+seed)%n]];
  const changed=await Promise.all(chosen.map(x=>store.upsertTurnMappings(x.hostThreadId,[current.get(x.hostThreadId)])));
  for(const [i,row] of changed.entries()){
    const key=chosen[i].hostThreadId;
    assert.equal(row.revision,revisions.get(key)+1);
    revisions.set(key,row.revision);
  }
  const writeMs=performance.now()-start;
  writes+=chosen.length;
  await verify(store,chosen);
  reads+=chosen.length;
  const op=performance.now()-start;
  peakOperation=Math.max(peakOperation,op);
  if(tick%6===0||gap>20000){
    const {rss,heapUsed,heapTotal,external}=process.memoryUsage();
    const {user,system}=process.cpuUsage();
    const {fsRead,fsWrite,maxRSS}=process.resourceUsage();
    const ms=performance.now()-t0;
    const checkpoint=[180,720,1440].includes(tick);
    output({tick,ms,wall:Date.now(),pid:process.pid,uptime:os.uptime(),writes,reads,peakGap,peakOperation,op,writeMs,
      rss,heapUsed,heapTotal,external,fsRead,fsWrite,maxRSS,user,system,collections,gcMs,
      active:process.getActiveResourcesInfo().length,cache:store.turnMappingsCacheStats,delayMax:histogram.max/1e6,
      disk:tree(directory),...(checkpoint?{checkpoint:digest(items)}:{})});
    histogram.reset();
    assert.ok(rss<1500*1024*1024 && peakGap<45000 && peakOperation<30000);
    assert.equal(writes,tick+Math.floor(tick/6)*(n-1));
    if(checkpoint) {
      await verify(store);
      assert.ok(ms>=tick*period && Math.abs(Date.now()-wall-ms)<15000);
      assert.equal(writes,reads);
      assert.equal(items.reduce((s,x)=>s+x.turnMappings.length,0),initial*n);
    }
  }
}
histogram.disable();
gc.disconnect();
const duration=performance.now()-t0;
await store.close();
const next=new MappingStore({directory});
await next.initialize();
await verify(next);
for(const x of items)assert.equal((await next.getThread(x.hostThreadId)).revision,revisions.get(x.hostThreadId));
assert.equal(digest(items),input);
await next.close();
output({final:true,duration,reads,writes,output:digest(items),input,...ident,peakGap,peakOperation,ok:true});
