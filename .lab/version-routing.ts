import { PassThrough } from "node:stream";
import { setImmediate as tick } from "node:timers/promises";
import { it, expect, vi } from "vitest";
import { createFixture, JsonLineCollector, stopFixture, writeRequest } from "./app-server-host-fixture.js";
import { SharedThreadBridge } from "../src/shared-thread-bridge.js";

const threads = Array.from({length: 5}, (_, n) => "00000000-0000-4000-8000-00000000000"+(n+1));
const [a,b,c,d,e] = threads;
const call = (id:number, method:string, threadId?:string, page=0) =>
  ({ id, method, params: !threadId ? {includeLayers:false} :
    {threadId, ...(method==="thread/read" ? {includeTurns: true} :
    {limit:5, cursor:String(page), ...(method==="thread/items/list"?{turnId:"sample"}:{})})} });
const cohort = [call(11,"thread/read",a),call(12,"thread/read",b),
  call(13,"config/read"),call(14,"thread/turns/list",c),call(15,"thread/items/list",d),
  call(16,"thread/read",e)];
const timer = () => Math.round(performance.now()*100)/100;

async function run(mode:string, n:number) {
  const direct = mode.startsWith("direct");
  const ownership = mode==="ownership";
  const gate = Promise.withResolvers<void>();
  const reached = Promise.withResolvers<void>();
  let held: any[] = [], opened = false;
  const lookup:string[] = [];
  const bridge = new SharedThreadBridge({connect:async()=>null, diagnose:()=>{},delegateCreates:false});
  bridge.setDirectOwnershipLookup(async (ids) => {
    lookup.push(...ids);
    if (ownership && !opened && ids.includes(a)) {reached.resolve();await gate.promise;}
    return new Map();
  });
  const f=direct ? undefined : createFixture((ownership||mode==="shared") ? {sharedThreads:bridge}:{});
  const stdin = f?.official.stdin ?? new PassThrough(), stdout = f?.official.stdout ?? new PassThrough();
  const input = f?.desktopInput ?? stdin;
  const out = f?.collector ?? new JsonLineCollector(stdout);
  const trace:any[]=[];
  let pendingError=mode==="error";
  let packet="";
  const deliver=(req:any)=>{
    const p=req.params??{}, marker=(p.threadId??"config")+":"+(p.cursor??"top");
    trace.push(["reply",marker,timer()]);
    const result = req.method==="initialize"?{userAgent:"synthetic"}:
      req.method==="config/read"?{config:{},origins:{},marker}:
      req.method==="thread/read"?{thread:{id:p.threadId,status:{type:"idle"},turns:[],preview:marker},marker}:
      {data:[{id:marker+"-first"},{id:marker+"-last"}],nextCursor:null,marker};
    if(pendingError && p.threadId===a){
      pendingError=false;
      writeRequest(stdout,{id:req.id,error:{code:-32000,message:"synthetic read error"}});
    }else writeRequest(stdout,{id:req.id,result});
  };
  stdin.on("data",chunk=>{
    packet+=chunk.toString();
    let end=packet.indexOf("\n");
    while(end>=0){
      const line=packet.slice(0,end);packet=packet.slice(end+1);end=packet.indexOf("\n");
      if(!line.trim())continue;
      const msg=JSON.parse(line);
      if(msg.id===undefined)continue;
      trace.push(["arrive",msg.method,msg.params?.threadId,timer()]);
      if(msg.method!=="initialize"&&!opened&&(mode==="all-slow"||
          (msg.params?.threadId===a&&["direct-held","held","shared","same"].includes(mode)))) {
        held.push(msg);reached.resolve();
      } else deliver(msg);
    }
  });
  const release = ()=>{opened=true;gate.resolve();held.splice(0).forEach(deliver);};
  const read=async(req:any)=>{
    trace.push(["send",req.id,timer()]);
    writeRequest(input,req);
    const reply:any=await out.waitFor(msg=>msg.id===req.id,3500);
    trace.push(["received",req.id,timer()]);
    if(req.id===1){expect(reply.result.userAgent).toBe("synthetic");return;}
    if(mode==="error" && req.id===11){expect(reply.error?.code).toBe(-32000);return;}
    const p=req.params;
    expect(reply.result?.marker,JSON.stringify(reply)).toBe((p.threadId??"config")+":"+(p.cursor??"top"));
    if(p.cursor!==undefined) expect(reply.result.data.map((x:any)=>x.id)).toEqual([reply.result.marker+"-first",reply.result.marker+"-last"]);
  };
  try{
    if(f)await f.ready;
    await read({id:1,method:"initialize",params:{clientInfo:{name:"synthetic",version:"1"}}});
    await tick();
    const requests = mode==="reverse" ? [...cohort].reverse() : [...cohort];
    if(mode==="same") requests.push(call(17,"thread/read",a));
    const first=read(requests[0]);
    const waitForA= ["direct-held","held","shared","ownership","same","all-slow"].includes(mode);
    if(waitForA)await reached.promise;
    const rest=requests.slice(1).map(req=>read(req));
    if(mode==="all-slow"){
      await vi.waitFor(()=>expect(held.length).toBe(6),{interval:5,timeout:1500});
      expect(out.messages.filter(x=>Number(x.id)>=11)).toHaveLength(0);
    }else if(waitForA){
      await Promise.all(rest.slice(0,5));
      expect(out.messages.some(x=>x.id===11)).toBe(false);
      if(ownership)expect(lookup).toEqual(expect.arrayContaining([a,b]));
    }
    release();await Promise.all([first,...rest]);await tick();
    for(const req of requests)expect(out.messages.filter(x=>x.id===req.id)).toHaveLength(1);
    if(mode==="error")await read(call(18,"thread/read",a));
    if(mode==="held"&&n===0)console.log("four points",JSON.stringify(trace));
  }finally{release();if(f)await stopFixture(f);else{stdin.end();stdout.end();}}
}
it.each(["direct","direct-held","normal","reverse","held","shared","ownership","all-slow","same","error"])("routing %s",async mode=>{
  for(let n=0;n<10;n++)await run(mode,n);
},45_000);
