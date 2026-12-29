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
it.each(["direct","ordinary","delegate","delayed-store","client-paused"])("after a terminal: %s",async mode=>{
  const counts:number[]=[];
  for(let run=0;run<10;run++){
    const direct=mode==="direct";
    const f=direct?undefined:createFixture();
    const stdin=f?.official.stdin??new PassThrough(),stdout=f?.official.stdout??new PassThrough();
    const input=f?.desktopInput??stdin, output=f?.desktopOutput??stdout;
    const received=f?.collector??new JsonLineCollector(output);
    const upstream=new JsonLineCollector(stdin);
    const held=Promise.withResolvers<void>();
    let intercepted=0;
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
      const delegate=mode==="delegate"||mode==="delayed-store";
      if(f&&delegate){
        const store=f.mappingStore as any;
        await store.createDelegation({delegationId,parentHostThreadId:uuid(9),childHostThreadId:a,sourceHarnessId:"codex",targetHarnessId:"codex",taskDigest:"a".repeat(64),status:"running"});
        const fn=store.setDelegationStatus.bind(store);
        vi.spyOn(store,"setDelegationStatus").mockImplementation(async (id:any,status:any)=>{
          if(id===delegationId&&status==="completed"){
            intercepted++;
            if(mode==="delayed-store")await held.promise;
          }
          return fn(id,status);
        });
      }
      writeRequest(stdout,event("started"));
      await received.waitFor(m=>m.method==="turn/started");
      if(mode==="client-paused")output.pause();
      writeRequest(stdout,event("completed"));
      if(mode==="delayed-store")await vi.waitFor(()=>expect(intercepted).toBe(1),{interval:3,timeout:3000});
      await Promise.all(reqs.map(fromDesktop));
      const all=Promise.all(reqs.map(q=>response(q.id)));
      void all.catch(()=>{});
      const delivered=()=>received.messages.filter(x=>reqs.some(q=>q.id===x.id)).length;
      if(mode!=="client-paused"&&mode!=="delayed-store")await all;
      else {for(let k=0;k<5;k++)await tick()}
      counts.push(delivered());
      held.resolve();output.resume();
      const rows=await all;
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
    }finally{held.resolve();output.resume();if(f)await stopFixture(f);else{stdin.end();stdout.end()}}
  }
  console.log("POST",mode,"all five already answered at source; delivered before release",counts.join(","));
},60000);
