// This file runs only as an isolated disposable child on a GitHub-hosted runner.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { createInterface } from "node:readline";
import path from "node:path";
import { MappingStore } from "@codexhost/mapping-store";
import { FakeHarnessAdapter } from "@codexhost/harness-adapter/testing";
import { FileExternalThreadQueueStore } from "../packages/host-runtime/dist/external-thread-queue-store.js";
import { AppServerHost } from "../packages/host-runtime/dist/app-server-host.js";
const [root,phase]=process.argv.slice(2);
assert(path.resolve(root).startsWith(path.resolve(process.env.HOME)+path.sep+"synthetic-interrupt-"));
const desktopInput=new PassThrough(), desktopOutput=new PassThrough(), diag=new PassThrough();
const adapter=new FakeHarnessAdapter("pi");
adapter.supportsSteer=true;
const mappingStore=new MappingStore({directory:root});
const files=new FileExternalThreadQueueStore(root);
let failFlush=false, flushedIds=[], delayDeletion=false, deferred=0, receiver=0, acknowledged=0;
const store={
  loadAll:()=>files.loadAll(),flush:async(id)=>{
    if(id)flushedIds.push(id);
    if(failFlush&&id)throw Error("synthetic storage outage during reservation");
    return files.flush(id);
  },
  save(id,record) {
    if (record===null && delayDeletion) {deferred++;return;}
    files.save(id,record);
  }
};
const reader=createInterface({input:desktopOutput});
const events=[];
reader.on("line",line=>events.push(JSON.parse(line)));
diag.resume();
const wait=async(fn)=>{
  for (let i=0;i<800;i++) {
    const found=events.find(fn);
    if(found)return found;
    await new Promise(r=>setTimeout(r,5));
  }
  throw Error("timeout, events "+events.map(m=>m.method??m.id).slice(-18).join(" "));
};
let index=0;
const rpc=async(method,params,allowError=false)=>{
  const id=++index;
  desktopInput.write(JSON.stringify({id,method,params})+"\n");
  const reply=await wait(m=>m.id===id);
  if(!allowError)assert.equal(reply.error,undefined,JSON.stringify(reply.error));
  return reply;
};
const spawned=Promise.withResolvers();
const host=new AppServerHost({
  stockCodexPath:"/synthetic/codex",arguments:["app-server"],desktopInput, desktopOutput,
  diagnosticOutput:diag,mappingStore,queuePersistence:store,
  environment:{HOME:root,CODEX_HOME:path.join(root,".codex"),CODEXHOST_DATA_DIR:root},
  externalAdapters:new Map([["pi",adapter]]),
  spawnOfficial:()=>{
    spawned.resolve();
    return Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),kill(){return true;}});
  },
  officialCloseTimeoutMs:50
});
host.run().then(()=>{throw Error("early exit")});
await spawned.promise;
const input=text=>[{type:"text",text}];
const start=async(name)=>{
  const threadId=(await rpc("thread/start",{model:"codexhost/pi-native",cwd:"/synthetic"})).result.thread.id;
  const turnId=(await rpc("turn/start",{threadId,input:input(name)})).result.turn.id;
  await wait(m=>m.method==="turn/started"&&(m.params?.turn?.id??m.params?.turnId)===turnId);
  return {threadId,turnId,session:adapter.sessions.at(-1)};
};
const done=await start("one");
done.session.succeedTurn();
await wait(m=>m.method==="turn/completed"&&(m.params?.turn?.id??m.params?.turnId)===done.turnId);
const waiting=await start("three");
const pending=(await rpc("thread/queue/add",{threadId:waiting.threadId,clientUserMessageId:"queued",input:input("later")})).result.queuedSubmission;
const task=await start("two");
const params={threadId:task.threadId,clientUserMessageId:"unique",input:input("once")};
const receipt=(await rpc("thread/queue/add",params)).result.queuedSubmission;
await files.flush();
const check=await files.loadAll();
assert.equal(check.length,2);
assert(check.some(t=>t.items[0].id===receipt.id));
assert(check.some(t=>t.items[0].id===pending.id));
const interrupt=async()=>{
  await files.flush();
  writeFileSync(path.join(root,"checkpoint.json"),JSON.stringify({
    phase,receiver,acknowledged,deferred,flushed:flushedIds.includes(task.threadId),receipt:receipt.id,pending:pending.id,params,
    done:done.threadId,waiting:waiting.threadId
  }));
  // Exit only this fixture. No Host.close, no graceful restart path.
  process.exit(77);
};
if(phase==="persisted")await interrupt();
delayDeletion=phase==="accepted-cleanup-pending";
failFlush=phase==="save-failed";
const execute=task.session.execute.bind(task.session);
task.session.execute=async(command,...rest)=>{
  receiver++;
  if(phase==="in-flight")await interrupt();
  if(phase==="unknown")throw Error("Native input outcome is unknown");
  const answer=await execute(command,...rest);
  return answer;
};
const steer=await rpc("turn/steer",{...params,expectedTurnId:task.turnId,codexhostSteerDelivery:"activeTurn"},true);
if(failFlush&&steer.error){
  assert.equal(receiver,0);assert.equal(steer.error.code,-32074);
  assert.equal(steer.error.message,"Cannot persist queued input before steering");
  await interrupt();
}
if(phase==="unknown"){
  assert.equal(steer.error?.code,-32074);
}else{
  assert.equal(steer.error,undefined,JSON.stringify(steer));
  acknowledged=1;
}
assert.equal(receiver,1);
await interrupt();
