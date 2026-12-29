import {strict as a} from "node:assert";
import {setImmediate as tick} from "node:timers/promises";
import {ChHarnessCatalog} from "../src/ch-harness-catalog.ts";
import {EventHub,RpcError} from "../src/transport.ts";
import {FakeChChannel} from "../test/support/ch-channel.ts";
import {nativeCodex} from "../test/support/native-codex.ts";
const arm=process.argv[2],fixed=['fixed','restored'].includes(arm);
const failed={status:"unavailable",error:{code:"internalError",message:"STALLED_OLD",retryable:true}};
const stages=["early","late","replacement","unrelated","unchanged","newHost","close"];
for(const timing of stages){
 let total=0,miss=0,stale=0,unexpected=0,repeat=0,lateEvents=0,lostFake=0,healthyChecks=0,otherReads=0;
 for(const outcome of ["reject","unavailable"])for(const alone of [false,true])for(let i=0;i<10;i++){
   const host=nativeCodex(new FakeChChannel());
   const source=host.request.bind(host);
   const events=new EventHub("/unused");
   let notifications=0,codex=0,fake=0;
   events.emit=()=>notifications++;
   const stalled=Promise.withResolvers(), started=Promise.withResolvers();
   const catalog=new ChHarnessCatalog(host,events,async()=>[],undefined,undefined,undefined,10);
   host.request=async (method,params)=>{
     if(alone&&method==="codexhost/harness/plugins/list")return {plugins:[]};
     if(method==="codexhost/harness/inspect"){
       if(params.harnessId==="codex" && ++codex===1){started.resolve();return stalled.promise}
       if(params.harnessId==="fake")fake++;
     }
     return source(method,params);
   };
   const signal=(id="codex")=>{for(const listener of host.listeners)listener({type:"harness-inspection-changed",harnessId:id,cursor:{epoch:host.epoch,sequence:++host.sequence}})};
   const read=()=>catalog.models().catch(error=>{a.equal(error.code,"host/no-harness");return {routableProviders:[],failures:[{message:error.message}]}});
   const count=3+i%3;
   const first=Promise.all(Array.from({length:count},read));
   await started.promise;
   if(timing==="unrelated")signal("fake");
   if(timing==="early"||timing==="replacement")signal();
   if(timing==="newHost"){
     for(const listener of host.listeners)listener({type:"hello",version:1,reset:true,cursor:{epoch:"new-epoch",sequence:0}});
   }
   if(timing==="replacement")a.ok((await read()).routableProviders.includes("codex"));
   const list=await first;
   a.equal(codex,["replacement","newHost"].includes(timing)?2:1);
   a.equal(list.length,count);
   if(timing==="late")signal();
   if(timing==="close")catalog.close();
   const emitted=notifications;
   if(outcome==="reject")stalled.reject(new RpcError("host/rejected","STALLED_OLD"));
   else stalled.resolve(failed);
   await tick();lateEvents+=notifications-emitted;
   const expectOld=timing==="unchanged"||timing==="unrelated"||(!fixed&&timing==="early");
   a.equal(notifications-emitted,Number(expectOld));
   if(timing!=="close"){
     const batch=await Promise.all(Array.from({length:count},read));
     const absent=!batch[0].routableProviders.includes("codex");
     miss+=Number(absent);
     if(batch[0].failures.some(row=>row.message?.includes("STALLED_OLD")))stale++;
     for(const result of batch){
       if(result.routableProviders.includes("codex")===expectOld) unexpected++;
       if(!alone){healthyChecks++;if(!result.routableProviders.includes("fake"))lostFake++}
     }
     const next=await read();
     if(!next.routableProviders.includes("codex"))repeat++;
     a.equal(codex,2);
   }
   if(!alone)otherReads+=fake;
   total++;catalog.close();
 }
 console.log("CATALOG",arm,timing,JSON.stringify({total,miss,stale,unexpected,repeat,lateEvents,lostFake,healthyChecks,otherReads}));
 a.equal(unexpected+repeat+lostFake,0);
 if(timing==="early"){a.equal(miss,fixed?0:40);a.equal(stale,miss)}
}
