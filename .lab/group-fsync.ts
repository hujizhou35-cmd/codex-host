import {open,readdir,readFile} from "node:fs/promises";
import path from "node:path";
import {groupRoomSchema} from "@codexhost/shared-contracts";
import {PassThrough} from "node:stream";
import {setImmediate as tick} from "node:timers/promises";
import {it,expect,vi} from "vitest";
import {JsonLineCollector,createFixture,stopFixture,writeRequest} from "./app-server-host-fixture.js";

const uuid=(n:number)=>"00123456-1000-4000-8000-"+String(n).padStart(12,"0");
const [a,b,c,d,e]=[1,2,3,4,5].map(uuid);
const delegationId=uuid(10);
const reqs=[
  {method:"thread/read",id:21,params:{threadId:b,includeTurns:true}},
  {method:"config/read",id:22,params:{includeLayers:false}},
  {method:"thread/turns/list",id:23,params:{threadId:c,limit:2}},
  {method:"thread/items/list",id:24,params:{threadId:d,limit:2}},
  {method:"thread/read",id:25,params:{threadId:e}},
];
const event=(state:string)=>({method:"turn/"+state,params:{threadId:a,turn:{id:"completed-a",status:state==="started"?"inProgress":"completed",items:[]}}});
const body=(req:any)=>req.method==="thread/read"?{thread:{id:req.params.threadId,status:{type:"idle"},turns:[]}}:
  req.method==="config/read"?{config:{},origins:{}}:{data:[{id:req.params.threadId}],nextCursor:null};
it.each(["direct","ordinary","group-only","delegate","group-and-delegate","failed-group-and-delegate"])("after a terminal: %s",async mode=>{
  const counts:number[]=[];
  const group=mode.includes("group");
  const fail=mode.startsWith("failed");
  const delegate=mode.endsWith("delegate");
  for(let run=0;run<10;run++){
    const direct=mode==="direct";
    const f=direct?undefined:createFixture();
    const stdin=f?.official.stdin??new PassThrough(),stdout=f?.official.stdout??new PassThrough();
    const input=f?.desktopInput??stdin, output=f?.desktopOutput??stdout;
    const received=f?.collector??new JsonLineCollector(output);
    const upstream=new JsonLineCollector(stdin);
    const held=Promise.withResolvers<void>();
    let intercepted=0,stored=false,paused=false,settled=false;
    let writing:Promise<any>|undefined,spy:any;
    const roomId=uuid(50);
    const memory="synthetic-"+run;
    const fromDesktop=async (request:any)=>{
      writeRequest(input,request);
      const msg:any=await upstream.waitFor(m=>m.method===request.method&&((m.params as any)?.threadId??"")===(request.params.threadId??""));
      const result=request.id===1?{userAgent:"fixture"}:body(msg);
      writeRequest(stdout,{id:msg.id,result:{...result,marker:request.id}});
    };
    const response=(id:number)=>received.waitFor(m=>m.id===id,8000);
    try{
      if(f)await f.ready;
      await fromDesktop({method:"initialize",id:1,params:{clientInfo:{name:"probe",version:"1"}}});
      await response(1);

      if(f&&delegate){
        const store=f.mappingStore as any;
        await store.createDelegation({delegationId,parentHostThreadId:uuid(9),childHostThreadId:a,sourceHarnessId:"codex",targetHarnessId:"codex",taskDigest:"a".repeat(64),status:"running"});
        const fn=store.setDelegationStatus.bind(store);
        vi.spyOn(store,"setDelegationStatus").mockImplementation(async (id:any,status:any)=>{
          if(id===delegationId&&status==="completed"){
            intercepted++;

          }
          const result=await fn(id,status); stored=true;return result;
        });
      }
      writeRequest(stdout,event("started"));
      await received.waitFor(m=>m.method==="turn/started");
      if(f&&group){
        const store=f.mappingStore as any;
        const time="2026-01-01T00:00:00.000Z";
        await store.saveGroupRoom(groupRoomSchema.parse({roomId,title:"Synthetic",defaultCwd:"/synthetic",lastSeq:0,rosterVersion:0,humanEpoch:0,relayPaused:false,pinned:false,members:[],createdAt:time,updatedAt:time}));
        const sample=await open(path.join(f.mappingStoreDirectory,"sync-probe"),"w");
        const proto=Object.getPrototypeOf(sample);
        await sample.close();
        const realSync=proto.sync;
        const dir=path.join(f.mappingStoreDirectory,"groups");
        spy=vi.spyOn(proto,"sync").mockImplementationOnce(async function(this:any){
          const file=(await readdir(dir)).find(n=>n.startsWith(roomId+".memory.md.tmp-"));
          if(!file||await readFile(path.join(dir,file),"utf8")!==memory)throw Error("wrong file for gate");
          paused=true;
          await held.promise;
          if(fail)throw Error("synthetic group sync failure");
          return realSync.call(this);
        });
        writing=store.writeGroupMemory(roomId,memory).then((value:string)=>{settled=true;return value},(error:Error)=>{settled=true;return error.message});
        await vi.waitFor(()=>expect(paused).toBe(true),{interval:4,timeout:3000});
        expect(settled).toBe(false);
      }
      writeRequest(stdout,event("completed"));
      if(delegate)await vi.waitFor(()=>expect(intercepted).toBe(1),{interval:3,timeout:3000});
      await Promise.all(reqs.map(fromDesktop));
      const all=Promise.all(reqs.map(q=>response(q.id)));
      void all.catch(()=>{});
      const delivered=()=>received.messages.filter(x=>reqs.some(q=>q.id===x.id)).length;
      if(group&&delegate){
        let timer:any;
        await Promise.race([all,new Promise<void>(resolve=>timer=setTimeout(resolve,1200))]);
        clearTimeout(timer);
        if(delivered()>0)expect(stored).toBe(true);
      }else await all;
      if(group)expect(settled).toBe(false);
      counts.push(delivered());
      held.resolve();output.resume();
      const rows=await all;
      if(f&&group){
        expect(await writing).toBe(fail?"synthetic group sync failure":memory);
        expect(await (f.mappingStore as any).readGroupMemory(roomId)).toBe(fail?"":memory);
      }
      for(let j=0;j<reqs.length;j++){
        const q=reqs[j];
        expect((rows[j].result as any).marker).toBe(q.id);
        expect(received.messages.filter(x=>x.id===q.id)).toHaveLength(1);
      }
      await received.waitFor(m=>m.method==="turn/completed");
      if(f&&delegate){
        const stored=await (f.mappingStore as any).getDelegation(delegationId);
        expect(stored.status).toBe("completed");
        expect(intercepted).toBe(1);
      }
      expect(delivered()).toBe(5);
    }finally{held.resolve();output.resume();await writing;spy?.mockRestore();if(f)await stopFixture(f);else{stdin.end();stdout.end()}}
  }
  console.log("POST",mode,"all five already answered at source; delivered before release",counts.join(","));
  expect(counts).toEqual(Array(10).fill(5));
},60000);
