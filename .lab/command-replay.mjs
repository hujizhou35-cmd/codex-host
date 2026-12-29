// This file runs only as an isolated disposable child on a GitHub-hosted runner.
import assert from "node:assert/strict";
import { writeFileSync,readFileSync,appendFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { createInterface } from "node:readline";
import path from "node:path";
import { MappingStore } from "@codexhost/mapping-store";
import { FakeHarnessAdapter,FakeHarnessSession } from "@codexhost/harness-adapter/testing";
import { FileExternalThreadQueueStore } from "../packages/host-runtime/dist/external-thread-queue-store.js";
import { AppServerHost } from "../packages/host-runtime/dist/app-server-host.js";
const [root,phase,mode]=process.argv.slice(2);
assert(path.resolve(root).startsWith(path.resolve(process.env.HOME)+path.sep+"synthetic-interrupt-"));
const desktopInput=new PassThrough(), desktopOutput=new PassThrough(), diag=new PassThrough();
const adapter=new FakeHarnessAdapter("pi");
adapter.supportsSteer=true;
const deliveryFile=path.join(root,"synthetic-deliveries.log");
const checkpoint=path.join(root,"fixture.json");
const received=(label,command)=>{
 const text=JSON.stringify(command);
 const tag=['CONTROL_X','ONCE_X','READY_X'].find(tag=>text.includes(tag))??'OTHER';
 appendFileSync(deliveryFile,label+'-'+tag+'\n');
};
const isCommand=phase.startsWith("command");
const command={id:"fake.slash.review",invocation:"/review",label:"review",argumentMode:"text"};
const installCommands=(session,label)=>{
  session.commands={
    list:async()=>({ok:true,value:{commands:[command]}}),
    execute:async cmd=>{
      assert.equal(cmd.commandId,command.id);
      assert(JSON.stringify(cmd.arguments).includes("ONCE_X"));
      if(label==="first")called++;
      received(label,cmd);
      if(label==="first")throw Error("Simulated command listener dropped response");
      return {ok:true,value:{turnId:cmd.turnId}};
    }
  };
};
let opens=0;
if(mode==='recover'){
 adapter.readSnapshot=async()=>({ok:true,value:{turns:[]}});
 adapter.open=async(input)=>{
   opens++;
   if(input.kind!=='resume')throw Error('Unexpected simulated request '+input.kind);
   const session=new FakeHarnessSession('pi',adapter.catalog,undefined,input.nativeRef,{turns:[]},true,input.cwd);
   if(isCommand)installCommands(session,"again");
   const exec=session.execute.bind(session);
   session.execute=async(cmd)=>{
     if(cmd.type==='turn.start'){if(isCommand&&JSON.stringify(cmd).includes('ONCE_X'))throw Error('command handled as turn');received('again',cmd);}
     return exec(cmd);
   };
   adapter.sessions.push(session);
   return {ok:true,value:session};
 };
}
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
let trace='';diag.on('data',chunk=>{trace=(trace+chunk.toString()).slice(-740)});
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
let loaded=false;
const oldLoad=store.loadAll;store.loadAll=async()=>{const r=await oldLoad();loaded=true;return r;};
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

const nap=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,msg)=>{
 for(let i=0;i<400;i++){if(await fn())return;await nap(10)}
 throw Error(msg+' opens='+opens+' diag='+trace);
};
const count=tag=>readFileSync(deliveryFile,'utf8').split('\n').filter(k=>k===tag).length;
if(mode==='recover'){
 const header=JSON.parse(readFileSync(checkpoint,'utf8'));
 await until(()=>loaded,'queue did not reload');
 if(header.auto){
    await until(()=>count('again-CONTROL_X')===1,'idle control never started');
    if(header.eligible)await until(()=>count('again-ONCE_X')===1,'ready target never started');
 }
 await nap(120);
 await files.flush();
 const snapshot=await files.loadAll();
 const item=snapshot.find(x=>x.threadId===header.id);
 const observed={phase,opens,once:count('first-ONCE_X'),retry:count('again-ONCE_X'),unrelated:count('again-CONTROL_X'),other:count('again-OTHER'),remains:Boolean(item),blocked:item?.blockedItemIds?.includes(header.item)??false};
 if(observed.remains)aIdentity(item);
 function aIdentity(item){assert.equal(item.items[0].id,header.item)}
 console.log('OBSERVED',JSON.stringify(observed));process.exit(0);
}
writeFileSync(deliveryFile,'');
const done=await start("READY_X");
done.session.succeedTurn();await wait(m=>m.method==="turn/completed"&&(m.params?.turn?.id??m.params?.turnId)===done.turnId);
const fresh=async(project)=>{
 const id=(await rpc("thread/start",{model:"codexhost/pi-native",cwd:"/synthetic/"+project})).result.thread.id;
 return {id,session:adapter.sessions.at(-1)};
};
const other=await fresh('two');
await rpc('thread/queue/add',{threadId:other.id,clientUserMessageId:'other-pending',input:input('CONTROL_X')});
const busy=phase.startsWith('busy');
const target=await fresh('three');
let prior;
if(busy){
 prior=(await rpc("turn/start",{threadId:target.id,input:input("READY_X")})).result.turn.id;
 await wait(m=>m.method==="turn/started"&&(m.params?.turn?.id??m.params?.turnId)===prior);
}
const id=target.id;
if(isCommand)installCommands(target.session,"first");
const params={threadId:id,input:input(isCommand?"/review ONCE_X":"ONCE_X"),clientUserMessageId:"one-and-only"};
const before=target.session.execute.bind(target.session);
const isAuto=phase.startsWith("auto");
const isNow=phase.startsWith("now")||busy;
let called=0,ok=0;
const injection=phase.split('-')[1];
const status=phase.split('-')[2];
target.session.execute=async cmd=>{
 if(cmd.type!=='turn.start'&&cmd.type!=='turn.steer')return before(cmd);
 if(isCommand)throw Error("command routed as turn");
 called++;
 if(injection==='reject')return {ok:false,error:{code:'internalError',message:'synthetic definite refusal',retryable:false}};
 // The receiver wrote a durable marker. Its acknowledgement may be lost.
 received('first',cmd);
 if(injection==='unknown')throw Error('Synthetic transport lost the reply after receipt');
 const result=await before(cmd);if(result.ok)ok++;
 return result;
};
failFlush=injection==='io';delayDeletion=injection==='defer';
const r=await rpc('thread/queue/add',{...params,...(isAuto?{codexhostQueueStartIfEmpty:true}:{})});
const item=r.result.queuedSubmission.id;
await files.flush();
let answer;
if(!isAuto){
  if(isNow)answer=await host.handleClientRequest("codexhost/thread/queue/send-now",{threadId:id,itemId:item});
  else answer=await rpc("thread/queue/start",{threadId:id,queuedSubmissionId:item},true);
  if(!answer.error)assert.equal(ok,1);
  else if(!['unknown','reject','io'].includes(injection))throw Error(JSON.stringify(answer.error));
}else{
  await until(()=>called!==0||flushedIds.includes(id),'no automatic handoff');
}
if(ok||busy){
 target.session.succeedTurn();
 await wait(m=>m.method==="turn/completed"&&m.params?.threadId===id);
}
await nap(40);await files.flush();
const auto=status!=='manual';
const manifest=status==='plain'?null:await host.prepareForUpdateShutdown({fromVersion:'0.61.0',toVersion:'0.61.1',autoResume:auto,dataDirectory:root,cancelBudgetMs:100});
await files.flush();
const records=await files.loadAll(),record=records.find(x=>x.threadId===id);
assert(records.some(x=>x.threadId===other.id));
if(manifest&&status==='stale'){
 const {writeUpdateRecoveryManifest}=await import('../packages/host-runtime/dist/update-recovery-manifest.js');
 await writeUpdateRecoveryManifest(root,{...manifest,createdAtMs:Date.now()-20*60*1000});
}
const saved={phase,id,item,called,ok,attempted:count('first-ONCE_X'),flushed:flushedIds.includes(id),err:answer?.error?.code,auto:Boolean(manifest?.autoResume)&&status!=='stale',pending:Boolean(record),paused:record?.pausedReason,blocked:record?.blockedItemIds?.includes(item)??false,scheduled:manifest?.threads.map(x=>x.threadId).includes(id)??false};
saved.eligible=saved.pending&&!saved.blocked&&!saved.scheduled;
writeFileSync(checkpoint,JSON.stringify(saved));process.exit(77);
