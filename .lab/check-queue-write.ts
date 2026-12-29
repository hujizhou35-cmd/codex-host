import assert from "node:assert/strict";
import { mkdir,rename,rmdir } from "node:fs/promises";
import path from "node:path";
import { vi,it } from "vitest";
import { harnessCommandDescriptorSchema } from "@codexhost/shared-contracts";
import { ExternalThreadQueue } from "../src/external-thread-queue.js";
import { FileExternalThreadQueueStore as Files,externalThreadQueuePath } from "../src/external-thread-queue-store.js";
import { createFixture,startPiThread,stopFixture } from "./app-server-host-fixture.js";
const arm=process.env.ARM, fixed=arm==="fixed"||arm==="restored";
const review=harnessCommandDescriptorSchema.parse({id:"fake.review",invocation:"/review",label:"Review",argumentMode:"text"});
const text=(text:string)=>[{type:"text",text}];
it("controls genuine file publication failures before and after synthetic refusals",async()=>{
 for(const command of [false,true])for(const issue of ["before","once","permanent","normal","gated","lost"]){
  let wrong=0,stillBlocked=0,handoffs=0,filesRetried=0,errors=0,returnedEarly=0,visible=0,starts=0;
  for(let i=0;i<10;i++){
   const f=createFixture();
   const base=Files.prototype.flush;
   let target="",file="",obstructed=false,declined=false,store:Files|undefined,releaseCalls=0;
   const block=async()=>{
    assert(file.startsWith(path.resolve(f.mappingStoreDirectory)+path.sep));
    await rename(file,file+".prior");
    await mkdir(file);
    obstructed=true;
   };
   const unblock=async()=>{
    if(!obstructed)return;
    await rmdir(file);
    await rename(file+".prior",file);
    obstructed=false;
   };
   const entered=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
   const flush=vi.spyOn(Files.prototype,"flush").mockImplementation(async function(this:Files,id?:string){
    if(id!==target)return base.call(this,id);
    store=this;
    if(declined){
     releaseCalls++;
     entered.resolve();
     if(issue==="gated")await release.promise;
    }
    try{await base.call(this,id)}
    catch(e){
     if(issue==="once"&&declined)await unblock();
     throw e
    }
   });
   const put=Files.prototype.save;
   const save=vi.spyOn(Files.prototype,"save").mockImplementation(function(this:Files,id,record){
    if(id===target)store=this;
    return put.call(this,id,record);
   });
   try{
    target=await startPiThread(f);
    file=externalThreadQueuePath(f.mappingStoreDirectory,target);
    const session=f.adapter.sessions[0]!;
    const added=await f.host.handleClientRequest("thread/queue/add",{threadId:target,input:text(command?"/review changes":"continue"),clientUserMessageId:"one"});
    const item=(added.result as any).queuedSubmission.id;
    assert(store);
    await base.call(store,target);
    const execute=async()=>{
     handoffs++;
     const frozen=(await store!.loadAll()).find(row=>row.threadId===target);
     assert(frozen?.blockedItemIds?.includes(item));
     if(issue==="lost")throw Error("receipt lost");
     if(issue==="once"||issue==="permanent")await block();
     declined=true;
     return {ok:false as const,error:{code:"internalError" as const,message:"Synthetic refusal",retryable:false}};
    };
    if(command)session.commands={list:async()=>({ok:true,value:{commands:[review]}}),execute};
    else vi.spyOn(session,"execute").mockImplementationOnce(execute);
    if(issue==="before")await block();
    const response=f.host.handleClientRequest("thread/queue/start",{threadId:target,queuedSubmissionId:item});
    if(issue==="gated"){
      const order=await Promise.race([response.then(()=>"reply"),entered.promise.then(()=>"flush")]);
      if(order==="reply")returnedEarly++;
      release.resolve();
    }
    const result=await response;
    assert(result.error);
    const err=result.error as {code:number;message:string};
    if(err.code===-32072)errors++;
    if(issue==="before"){
      const right=err.code===-32072&&err.message==="Cannot save queued input before starting";
      if(!right)wrong++;
      assert.equal(right,!command||fixed);
    }
    if(issue==="permanent")assert.equal(err.code===-32072,fixed);
    if(["normal","gated","once"].includes(issue))assert.equal(err.message,"Synthetic refusal");
    if(releaseCalls>1)filesRetried++;
    await base.call(store,target).catch(()=>{assert(obstructed)});
    await unblock();
    if((await f.host.clientSnapshot(target)).queue?.items[0]?.id===item)visible++;
    const files=new Files(f.mappingStoreDirectory);
    const queue=new ExternalThreadQueue({persistence:files});
    const state=await queue.loadFromPersistence({autoResume:true});
    assert.equal(queue.head(target)?.id,item);
    const blocked=!queue.canStartAutomatically(target);
    if(blocked)stillBlocked++;
    if(state.autoStartThreadIds.includes(target))starts++;
    assert.equal(blocked,issue==="lost"||issue==="permanent"||(!fixed&&issue==="once"));
    await files.flush();
   }finally{
    release.resolve();await unblock();flush.mockRestore();save.mockRestore();await stopFixture(f);
   }
  }
  console.log("REFUSAL",arm,command?"command":"turn",issue,JSON.stringify({wrong,stillBlocked,handoffs,filesRetried,errors,returnedEarly,visible,starts}));
  assert.equal(handoffs,issue==="before"?0:10);
  if(issue==="gated")assert.equal(returnedEarly,fixed?0:10);
  assert.equal(visible,10);
 }
},150000);
