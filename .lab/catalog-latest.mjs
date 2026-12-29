import {strict as a} from "node:assert";
import {setImmediate as tick} from "node:timers/promises";
import {ChHarnessCatalog} from "../src/ch-harness-catalog.ts";
import {EventHub,RpcError} from "../src/transport.ts";
import {FakeChChannel} from "../test/support/ch-channel.ts";
import {nativeCodex} from "../test/support/native-codex.ts";
const arm=process.argv[2],fixed=['fixed','restored'].includes(arm);
const fail={status:"unavailable",error:{code:"internalError",message:"OLD_ERROR",retryable:true}};
const marker=(base,id)=>({...base,catalog:{...base.catalog,models:[{ref:{id},label:id}],defaultModel:{id}}});
const modes=['ordinary','project','rejected','only','ready','blockedOther','replacementFailed','manual','cwdOnly','unrelated','epoch','directory','noNotice','pending'];
for(const mode of modes){
 let stale=0,oldFailures=0,lost=0,misrouted=0,extra=0,probes=0,readers=0,finals=0,eventsAfter=0;
 for(let i=0;i<10;i++){
  const n=3+i%3,host=nativeCodex(new FakeChChannel());
  const events=new EventHub("/unused");
  let emit=0;events.emit=()=>emit++;
  const source=host.request.bind(host);
  const id=mode==="replacementFailed"?"fake":"codex";
  const other=id==="codex"?"fake":"codex";
  const only=mode==="only";
  let target=0,alternate=0;
  const staleValue=mode==="ready"||mode==="replacementFailed"?marker(host.inspection,"OLD_MODEL"):fail;
  const nextValue=mode==="replacementFailed"?{...fail,error:{...fail.error,message:"CURRENT_ERROR"}}:marker(host.inspection,"CURRENT");
  const entered=Promise.withResolvers(),old=Promise.withResolvers(),next=Promise.withResolvers(),enteredNext=Promise.withResolvers();
  const c=new ChHarnessCatalog(host,events,async()=>[],undefined,undefined,undefined,2000);
  const notice=(who=id)=>{for(const f of host.listeners)f(mode==="epoch"?{type:"hello",version:1,reset:true,cursor:{epoch:"next-host",sequence:0}}:{type:"harness-inspection-changed",harnessId:who,directoryChanged:mode==="directory",cursor:{epoch:host.epoch,sequence:++host.sequence}})};
  host.request=async (method,params)=>{
    if(only&&method==="codexhost/harness/plugins/list")return {plugins:[]};
    if(method==="codexhost/harness/inspect"){
      if(params.harnessId===id){
        if(++target===1){
          entered.resolve();
          if(mode==="blockedOther")return staleValue;
          return old.promise;
        }
        enteredNext.resolve();
        if(mode==="pending")return next.promise;
        return nextValue;
      }
      if(params.harnessId===other){
        alternate++;
        if(mode==="blockedOther")await old.promise;
      }
    }
    return source(method,params);
  };
  const read=()=>c.models(false,undefined,undefined,mode==="project"?"codex":undefined).catch(e=>{a.equal(e.code,"host/no-harness");return {groups:[],routableProviders:[],failures:[{message:e.message}]}});
  const has=(v,name)=>v.groups.some(g=>g.id===id&&g.models.some(m=>m.id===name));
  try{
    const first=Promise.all(Array.from({length:n},read));
    await entered.promise;
    await tick();
    if(mode!=="noNotice"&&mode!=="manual")notice(mode==="unrelated"?other:id);
    let extraRead;
    if(mode==="cwdOnly")await c.inspect(id,"/other/project");
    else if(mode==="blockedOther")await c.inspect(id);
    else if(mode==="pending"){extraRead=read();await enteredNext.promise}
    else if(mode!=="noNotice"&&mode!=="unrelated"){
      const r=mode==="manual"?await c.models(true,id):await read();
      if(mode==="replacementFailed")a.equal(r.failures.find(x=>x.id===id)?.message,"CURRENT_ERROR");
      else a.ok(has(r,"CURRENT"),mode+" new reader");
    }
    const before=emit;
    if(mode==="rejected")old.reject(new RpcError("host/rejected","OLD_ERROR"));
    else old.resolve(staleValue);
    const batch=await first;
    eventsAfter+=emit-before;
    const control=["unrelated","noNotice","pending","cwdOnly"].includes(mode);
    const expectedNew=(!control&&fixed)||mode==="directory"||mode==="epoch";
    for(const item of batch){
      readers++;
      const bad=item.failures.some(f=>f.message?.includes("OLD_ERROR"))||has(item,"OLD_MODEL");
      if(!control&&bad)stale++;
      if(item.failures.some(f=>f.message?.includes("OLD_ERROR")))oldFailures++;
      if(!only&&!item.routableProviders.includes(other))lost++;
      if(!item.routableProviders.length)misrouted++;
      a.equal(bad,!expectedNew,mode+"/"+arm+JSON.stringify(item.failures));
      if(expectedNew){
        if(mode==="replacementFailed")a.equal(item.failures.find(x=>x.id===id)?.message,"CURRENT_ERROR");
        else a.ok(has(item,"CURRENT"));
      }
    }
    if(extraRead){next.resolve(nextValue);a.ok(has(await extraRead,"CURRENT"))}
    const final=await read();
    if(mode==="replacementFailed")a.equal(final.failures.find(x=>x.id===id)?.message,"CURRENT_ERROR");
    else a.ok(has(final,"CURRENT"),mode+" retained");
    finals++;
    probes+=target;
    extra+=target-(mode==="cwdOnly"?3:2);
  }finally{old.resolve(staleValue);next.resolve(nextValue);c.close();a.equal(host.listeners.size,0)}
 }
 console.log("CATALOG_FINISH",arm,mode,JSON.stringify({readers,stale,oldFailures,lost,misrouted,extra,probes,finals,eventsAfter}));
 a.equal(lost,0);a.equal(extra,0);a.equal(eventsAfter,0);
}