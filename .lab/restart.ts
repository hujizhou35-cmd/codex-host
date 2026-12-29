import { mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect,it,vi } from "vitest";
import { ExternalThreadQueue } from "../src/external-thread-queue.js";
import { FileExternalThreadQueueStore } from "../src/external-thread-queue-store.js";
import { createFixture,closeFixture,stopFixture,startPiThread,startPiTurn,writeRequest } from "./lab-host-fixture.js";
import { FakeHarnessAdapter, FakeHarnessSession } from "@codexhost/harness-adapter/testing";
import { harnessIdSchema } from "@codexhost/shared-contracts";

const text=(text:string)=>[{type:"text",text}];
it.each(["steady","restart","interrupted delivery"] as const)("persistent %s",async mode=>{
  let duplicate=0, acceptedConflict=0;
  for (let n=0;n<10;n++){
    const dir=await mkdtemp(path.join(tmpdir(),"queue-lab-"));
    const queue=()=>new ExternalThreadQueue({persistence:new FileExternalThreadQueueStore(dir)});
    try{
      const first=queue(), one=first.add("one",text("pending"),"msg"), two=first.add("two",text("second"),"msg");
      if(mode==="interrupted delivery"){
        first.preventAutomaticStart("one",one.id);
        first.pause("one","outcome-unknown");
      }
      await first.flush();
      const next=mode==="steady"?first:queue();
      if(mode!=="steady"){
        const loaded=await next.loadFromPersistence({autoResume:false});
        expect(loaded.autoStartThreadIds).toEqual([]);
        expect(next.isPaused("one")).toBe(true);
        if(mode==="interrupted delivery")expect(next.canStartAutomatically("one")).toBe(false);
      }
      expect(next.head("two")?.id).toBe(two.id);
      const replay=next.add("one",text("pending"),"msg");
      if(replay.id!==one.id || next.snapshot("one").items.length!==1)duplicate++;
      try{next.add("two",text("conflict"),"msg");acceptedConflict++}catch(e){expect(String(e)).toContain("different input")}
      await next.flush();
      const last=queue();expect((await last.loadFromPersistence({autoResume:false})).autoStartThreadIds).toEqual([]);
      expect(last.snapshot("one").items.length).toBe(next.snapshot("one").items.length);
      await last.flush();
    }finally{await rm(dir,{recursive:true,force:true});}
  }
  console.log("QUEUE",mode,{duplicate,acceptedConflict});
  expect([duplicate,acceptedConflict]).toEqual([0,0]);
},45000);
it.each(Array.from({length:10},(_,i)=>i))("resubmitting an unacknowledged queue entry through two real Host instances #%i",async()=>{
  const first=createFixture();
  const threadId=await startPiThread(first);
  await startPiTurn(first,threadId);
  const req={threadId,input:text("pending"),clientUserMessageId:"client-1"};
  const original:any=await first.host.handleClientRequest("thread/queue/add",req);
  const id=original.result.queuedSubmission.id;
  const duplicate:any=await first.host.handleClientRequest("thread/queue/add",req);
  expect(duplicate.result.queuedSubmission.id).toBe(id);
  expect((await first.host.handleClientRequest("thread/queue/list",{threadId}) as any).result.data.map((v:any)=>v.id)).toEqual([id]);
  await closeFixture(first);
  const saved=await new FileExternalThreadQueueStore(first.mappingStoreDirectory).loadAll();
  expect(saved.some(r=>r.threadId===threadId && r.items.length===1 && r.items[0].id===id)).toBe(true);
  const adapter = new FakeHarnessAdapter(harnessIdSchema.parse("pi"));
  adapter.readSnapshot = vi.fn(async () => ({ ok:true as const, value:{turns:[]} }));
  const calls:any[]=[];
  vi.spyOn(adapter,"open").mockImplementation(async input=>{
    if(input.kind!=="resume")throw Error("expected session resume");
    const restored=new FakeHarnessSession(adapter.harnessId,adapter.catalog,undefined,input.nativeRef);
    calls.push(vi.spyOn(restored,"execute"));
    adapter.sessions.push(restored);
    return {ok:true,value:restored};
  });
  const fixture=createFixture({
    mappingStoreDirectory:first.mappingStoreDirectory,
    externalAdapters:new Map([["pi",adapter]]),
  });
  try{
    await fixture.ready;
    const list=async()=> (await fixture.host.handleClientRequest("thread/queue/list",{threadId}) as any).result.data;
    // The fixture's ready signal means the app server has spawned. Startup recovery
    // runs later. Exercise the real desktop path which only starts after it finishes.
    writeRequest(fixture.desktopInput,{id:103,method:"thread/queue/list",params:{threadId}});
    const loaded=await fixture.collector.waitFor(m=>m.id===103,5000);
    if(loaded.error) console.log("PROBE load error",loaded.error);
    expect(loaded).not.toHaveProperty("error");
    const before=(loaded.result as any).data;
    expect(before.map((v:any)=>v.id)).toEqual([id]);
    writeRequest(fixture.desktopInput,{id:104,method:"thread/queue/add",params:req});
    const replay:any=await fixture.collector.waitFor(m=>m.id===104,5000);
    if(replay.error) console.log("PROBE replay error",replay.error);
    expect(replay).not.toHaveProperty("error");
    const after=await list();
    console.log("HOST replay before/after",before.length,after.length,"stable receipt",replay.result?.queuedSubmission?.id===id);
    expect(calls).toHaveLength(1);
    expect(calls.flatMap(m=>m.mock.calls).filter(([c])=>c.type==="turn.start")).toHaveLength(0);
    expect(fixture.collector.messages.filter(m=>m.method==="turn/started")).toEqual([]);
    expect(replay.result.queuedSubmission.id).toBe(id);
    expect(after.map((v:any)=>v.id)).toEqual([id]);
  }finally{await stopFixture(fixture)}
});

it("pending even after eviction; presentation conflicts still fail and IDs are thread-local",()=>{
  const queue=new ExternalThreadQueue();
  const first=queue.add("one",text("pending"),"msg",text("original"));
  for(let i=0;i<256;i++)queue.add("noise-"+i,text("irrelevant"),"id-"+i);
  const independent=queue.add("two",text("different"),"msg");
  expect(independent.id).not.toBe(first.id);
  const retry=queue.add("one",text("pending"),"msg",text("original"));
  console.log("EVICT",queue.snapshot("one").items.length,"items, original ID",retry.id===first.id);
  expect(retry.id).toBe(first.id);
  expect(()=>queue.add("one",text("pending"),"msg",text("wrong"))).toThrow("different input");
  retry.input[0].text="outside mutation";
  expect(queue.head("one")?.input[0].text).toBe("pending");
});
