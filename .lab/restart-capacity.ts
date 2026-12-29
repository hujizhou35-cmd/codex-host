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

it("retains the existing bounded receipt lifetime after recovery",async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),"bounded-"));
  try{
    const a=new ExternalThreadQueue({persistence:new FileExternalThreadQueueStore(dir)});
    const first=a.add("one",text("pending"),"msg",text("shown"));
    await a.flush();
    const records=await new FileExternalThreadQueueStore(dir).loadAll();
    const b=new ExternalThreadQueue({persistence:{loadAll:async()=>records,save:()=>{},flush:async()=>{}}});
    await b.loadFromPersistence({autoResume:false});
    for(let n=0;n<255;n++)b.add("extra-"+n,text("later"),"client-"+n);
    const retry=b.add("one",text("pending"),"msg",text("shown"));
    expect(retry.id).toBe(first.id);
    expect(()=>b.add("one",text("pending"),"msg",text("other"))).toThrow("different input");
    retry.input[0].text="outside mutation";expect(b.head("one")?.input[0].text).toBe("pending");
    b.add("extra-255",text("later"),"client-255");
    expect(b.add("one",text("pending"),"msg",text("shown")).id).toBe(first.id);
    expect(()=>b.add("one",text("pending"),"msg",text("other"))).toThrow("different input");
    expect(b.snapshot("one").items).toHaveLength(1);
    expect(b.delete("one",first.id)).toBe(true);
    const reused=b.add("one",text("pending"),"msg",text("shown"));
    expect(reused.id).not.toBe(first.id);
    expect(b.snapshot("one").items).toHaveLength(1);
    console.log("BOUND expired receipt stays deduplicated while pending and can be reused after removal");
  }finally{await rm(dir,{recursive:true,force:true})}
});
it("refuses to choose between ambiguous recovered identities",async()=>{
  const a=new ExternalThreadQueue();
  const saved=a.add("one",text("pending"),"msg");
  const items=[saved,{...structuredClone(saved),id:"second-historical-entry"}];
  const b=new ExternalThreadQueue({persistence:{loadAll:async()=>[{version:1,threadId:"one",items,pausedReason:null}],save:()=>{},flush:async()=>{}}});
  await b.loadFromPersistence({autoResume:false});
  expect(()=>b.add("one",text("pending"),"msg")).toThrow("ambiguous");
  expect(()=>b.takeSteered("one","msg",text("pending"))).toThrow("changed");
  expect(b.snapshot("one").items).toEqual(items);
  for(let n=0;n<256;n++)b.add("fresh-"+n,text("later"),"other-"+n);
  expect(()=>b.add("one",text("pending"),"msg")).toThrow("ambiguous");
  expect(()=>b.takeSteered("one","msg",text("pending"))).toThrow("changed");
  expect(b.snapshot("one").items).toEqual(items);
  b.clear("one");
  expect(b.add("one",text("new"),"msg").id).toBeTruthy();
  console.log("AMBIGUOUS no guessed receipt or new entry; clear resets the identity");
});
it("keeps a recovered receipt through steering, edits and a later retry",async()=>{
  const a=new ExternalThreadQueue();
  const original=a.add("one",text("pending"),"m");
  const b=new ExternalThreadQueue({persistence:{loadAll:async()=>[{version:1,threadId:"one",items:a.snapshot("one").items,pausedReason:null}],save:()=>{},flush:async()=>{}}});
  await b.loadFromPersistence({autoResume:false});
  b.update("one",original.id,text("edited"));
  expect(()=>b.add("one",text("pending"),"m")).toThrow("different input");
  const taken=b.takeSteered("one","m",text("edited"));
  expect(taken).toBeTruthy();
  expect(b.add("one",text("edited"),"m").id).toBe(original.id);
  b.acceptSteered("one",taken!);
  expect(b.add("one",text("edited"),"m").id).toBe(original.id);
  expect(b.has("one")).toBe(false);
  console.log("RESERVE restored receipt stays stable before and after acceptance");
});
