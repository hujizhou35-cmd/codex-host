import { mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect,it,vi } from "vitest";
import { ExternalThreadQueue } from "../src/external-thread-queue.js";
import { FileExternalThreadQueueStore } from "../src/external-thread-queue-store.js";
import { createFixture,closeFixture,stopFixture,startPiThread,startPiTurn } from "./lab-host-fixture.js";
import { FakeHarnessAdapter } from "@codexhost/harness-adapter/testing";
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
it("resubmitting an unacknowledged queue entry through two real Host instances",async()=>{
  const first=createFixture();
  const threadId=await startPiThread(first);
  await startPiTurn(first,threadId);
  const req={threadId,input:text("pending"),clientUserMessageId:"client-1"};
  const original:any=await first.host.handleClientRequest("thread/queue/add",req);
  const id=original.result.queuedSubmission.id;
  const duplicate:any=await first.host.handleClientRequest("thread/queue/add",req);
  expect(duplicate.result.queuedSubmission.id).toBe(id);
  await closeFixture(first);
  const adapter = new FakeHarnessAdapter(harnessIdSchema.parse("pi"));
  adapter.readSnapshot = vi.fn(async () => ({ ok:true as const, value:{turns:[]} }));
  const fixture=createFixture({
    mappingStoreDirectory:first.mappingStoreDirectory,
    externalAdapters:new Map([["pi",adapter]]),
  });
  try{
    await fixture.ready;
    const list=async()=> (await fixture.host.handleClientRequest("thread/queue/list",{threadId}) as any).result.data;
    const before=await list();
    expect(before.map((v:any)=>v.id)).toEqual([id]);
    const replay:any=await fixture.host.handleClientRequest("thread/queue/add",req);
    const after=await list();
    console.log("HOST replay before/after",before.length,after.length,"stable receipt",replay.result?.queuedSubmission?.id===id);
    expect(replay.result.queuedSubmission.id).toBe(id);
    expect(after.map((v:any)=>v.id)).toEqual([id]);
  }finally{await stopFixture(fixture)}
});
