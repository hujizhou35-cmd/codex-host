import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { FileExternalThreadQueueStore } from "../packages/host-runtime/dist/external-thread-queue-store.js";
import { ExternalThreadQueue } from "../packages/host-runtime/dist/external-thread-queue.js";
const [version,count]=process.argv.slice(2);
assert(["before","after"].includes(version));
const expected=1;
for(const phase of ["persisted","unknown","in-flight","accepted-cleanup-pending","accepted","save-failed"]){
  let flushed=0,doubleAuto=0, manualGuard=0, found=0, sent=0, confirmed=0, delayed=0, autoStarts=0, retried=0, copies=0, blocked=0;
  for(let n=0;n<Number(count);n++){
    const dir=await mkdtemp(process.env.HOME+"/synthetic-interrupt-");
    try{
      const producer=spawnSync(process.execPath,[".lab/interrupt.mjs",dir,phase],{encoding:"utf8",timeout:16000});
      if(producer.status!==77)throw Error(JSON.stringify({status:producer.status,err:producer.stderr?.slice(-1000),signal:producer.signal,cause:producer.error?.message}));
      const header=JSON.parse(await readFile(dir+"/checkpoint.json","utf8"));
      assert.equal(header.phase,phase);
      if(phase!=="persisted"&&version==="after")assert(header.flushed);
      const {threadId,input,clientUserMessageId}=header.params;
      flushed+=Number(header.flushed);sent+=header.receiver;confirmed+=header.acknowledged;delayed+=header.deferred;
      const restore=async()=>{
        const b=new ExternalThreadQueue({persistence:new FileExternalThreadQueueStore(dir)});
        const state=await b.loadFromPersistence({autoResume:false});
        autoStarts+=state.autoStartThreadIds.length;
        assert.deepEqual(state.autoStartThreadIds,[]);
        assert.equal(b.has(header.done),false);
        assert.equal(b.head(header.waiting)?.id,header.pending);
        assert.equal(b.isPaused(header.waiting),true);
        await b.flush();
        return b;
      };
      const upgraded=new ExternalThreadQueue({persistence:new FileExternalThreadQueueStore(dir)});
      const saved=await upgraded.loadFromPersistence({autoResume:true});
      assert(saved.autoStartThreadIds.includes(header.waiting));
      if(saved.autoStartThreadIds.includes(threadId))doubleAuto++;
      if(upgraded.has(threadId)&&!upgraded.canStartAutomatically(threadId))manualGuard++;
      await upgraded.flush();
      const q=await restore();
      if(q.has(threadId)){
        found++;
        assert.equal(q.head(threadId)?.id,header.receipt);
        assert(q.isPaused(threadId));
        if(phase==="unknown"){assert(!q.canStartAutomatically(threadId));blocked++;}
        if(phase!=="accepted"){
          const again=q.add(threadId,input,clientUserMessageId);
          if(again.id===header.receipt)retried++;
          copies+=q.snapshot(threadId).items.length;
          assert.equal(q.snapshot(threadId).items.length,expected);
        }
        await q.flush();
      }
      const second=await restore();
      assert.deepEqual(second.snapshot(threadId),q.snapshot(threadId));
    }finally{
      await rm(dir,{recursive:true,force:true});
    }
  }
  console.log("INTERRUPTION",version,phase,JSON.stringify({runs:Number(count),found,sent,confirmed,delayed,autoStarts,retried,copies,blocked,doubleAuto,manualGuard,flushed}));
  if(phase==="persisted"||phase==="unknown")assert.equal(found,Number(count));
  if(phase==="accepted")assert.equal(found,0);
  if(phase==="save-failed"){
    assert.equal(found,version==="after"?Number(count):0);
    assert.equal(sent,version==="after"?0:Number(count));
    assert.equal(confirmed,version==="after"?0:Number(count));
  }
  if(phase==="in-flight")assert.equal(found,version==="after"?Number(count):0);
  if(phase==="accepted-cleanup-pending")assert.equal(doubleAuto,version==="after"?0:Number(count));
  if(["in-flight","unknown","accepted-cleanup-pending"].includes(phase)&&version==="after"){
    assert.equal(manualGuard,Number(count));assert.equal(doubleAuto,0);assert.equal(retried,Number(count));}
  if(phase==="persisted")assert.equal(doubleAuto,Number(count));
}
