import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";

const start = performance.now();
const { MappingStore } = await import("@codexhost/mapping-store");
const loadMs = performance.now() - start;
const root = process.env.HOME;
const directory = path.join(root, "store");
const sha = obj => createHash("sha256").update(JSON.stringify(obj)).digest("hex");
const { seed, count, turns } = JSON.parse(readFileSync(new URL("./request.json",import.meta.url)));
const fixture = Array.from({length:count}, (_,i) => {
  const id = "t-" + seed + "-" + i;
  const nativeSessionId = "session-" + id;
  const ref = { harnessId:"pi", nativeSessionId, formatVersion:1 };
  const turnMappings = Array.from({length:turns}, (_,j)=>({
    hostTurnId:"turn-" + i + "-" + j,
    nativeTurnRef:{ ...ref, nativeTurnKey:"key-" + j },
    nativeCheckpointRef:{ ...ref, checkpointId:"cp-" + j }
  }));
  return { hostThreadId:id, nativeSessionRef:{ ...ref, locator:{sessionFile:"/synthetic/"+id+".jsonl"} }, turnMappings };
});
const points=[];
const evt=monitorEventLoopDelay({resolution:10});
evt.enable();
function point(phase) {
  const {rss,heapUsed,external}=process.memoryUsage();
  const {user,system}=process.cpuUsage();
  const {fsRead,fsWrite,maxRSS}=process.resourceUsage();
  points.push({phase,t:performance.now()-start,rss,heapUsed,external,user,system,fsRead,fsWrite,maxRSS,resources:process.getActiveResourcesInfo().length});
}
await wait(20);
point("loaded");
const store = new MappingStore({directory});
await store.initialize();
point("initialized");
await Promise.all(fixture.map(async item=>{
  await store.createProvisional({hostThreadId:item.hostThreadId,createRequestId:"create-"+item.hostThreadId,
    harnessId:"pi",cwd:"/synthetic/"+item.hostThreadId,transportModelId:"codexhost/pi-native",
    ephemeral:false,historyMode:"legacy"});
  await store.commitReady(item);
}));
point("created");
await store.close();
point("closed");
const recovered = new MappingStore({directory});
await recovered.initialize();
point("reopened");
const ids = (await recovered.listThreadSummaries()).map(x=>x.hostThreadId).sort();
assert.deepEqual(ids,fixture.map(x=>x.hostThreadId).sort());
let done=0;
for (let pass=0;pass<2;pass++){
  await Promise.all(fixture.map(async x=>{
    const y=await recovered.getThread(x.hostThreadId);
    assert.equal(y.hostThreadId,x.hostThreadId);
    assert.deepEqual(y.nativeSessionRef,x.nativeSessionRef);
    assert.deepEqual(y.turnMappings,x.turnMappings);
    done+=y.turnMappings.length;
  }));
  point("read"+pass);
}
await recovered.close();
await wait(30);
point("released");
evt.disable();
assert.equal(done,2*count*turns);
const tree = dir => readdirSync(dir,{withFileTypes:true}).reduce((sum,file)=>{
  const f=path.join(dir,file.name);
  return sum+(file.isDirectory()?tree(f):file.isFile()?statSync(f).size:0);
},0);
const result={ok:true,fixture:sha(fixture),done,loadMs,points,delayMaxMs:evt.max/1e6,bytes:tree(directory),count,turns};
writeFileSync(path.join(root,"result.json"),JSON.stringify(result));
