import assert from "node:assert/strict";
import { ChHarnessCatalog } from "../src/ch-harness-catalog.ts";
import { EventHub, RpcError } from "../src/transport.ts";
import { FakeChChannel } from "../test/support/ch-channel.ts";
import { nativeCodex } from "../test/support/native-codex.ts";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const p=(values,q)=>values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*q)-1];
const metrics=a=>Object.fromEntries([['mean',a.reduce((s,x)=>s+x,0)/a.length],['p50',p(a,.5)],['p95',p(a,.95)],['p99',p(a,.99)]].map(([k,v])=>[k,Number(v.toFixed(3))]));
const ids=['fake','pi','antigravity','claude-code','copilot'];
for(const mode of ['ready','missing','reported','rejected','timedOut','restricted','reconnect','resume','invalidate','manual']){
  const times=[],cold=[],seen=[],nCalls=[],totals=[];
  let all=0,pass=0,firstPhase=0,afterClose=0;
  for(let round=0;round<10;round++){
    const n=3+round%3;
    const host=nativeCodex(new FakeChChannel()), request=host.request.bind(host);
    const calls=[],events=new EventHub("/unused");
    let changes=0;events.emit=()=>{changes++};
    const deferred=Promise.withResolvers();
    host.request=async(method,params)=>{
      if(method==="codexhost/harness/plugins/list"){
        const {plugins}=await request(method,params);
        return {plugins:ids.map((id,i)=>({...plugins[0],id,name:"Synthetic "+i}))};
      }
      if(method==="codexhost/harness/inspect"){
        calls.push({...params});
        if(params.harnessId==="fake"){
          if(mode==="timedOut")await deferred.promise;
          if(mode==="rejected")throw new RpcError("host/rejected","fixture");
          if(mode==="missing")return {status:"notInstalled",error:{code:"notInstalled",message:"synthetic",retryable:false}};
          if(mode==="reported")return {status:"unavailable",error:{code:"authenticationRequired",message:"synthetic",retryable:true}};
        }
      }
      return request(method,params);
    };
    const catalog=new ChHarnessCatalog(host,events,async()=>[],undefined,mode==='restricted'?new Set(["codex"]):undefined,undefined,60);
    const count=()=>calls.filter(x=>x.harnessId==="fake").length;
    const before=performance.now();
    try{
      const initial=await catalog.models();
      cold.push(performance.now()-before);
      assert(initial.routableProviders.includes('codex'));
      assert.equal(count(),mode==='restricted'?0:1);
      const warmed=calls.length;
      firstPhase+=warmed;
      const native=await request("codexhost/harness/inspect",{harnessId:"codex"});
      for(let i=0;i<25;i++){
        const method=i%3;
        if(i===10){
          if(mode==="reconnect"){host.connection(false);host.connection(true)}
          if(mode==="resume"||mode==="invalidate"){
            for(const listener of host.listeners)listener(mode==='resume'?{type:"hello",version:1,cursor:{epoch:host.epoch,sequence:++host.sequence},reset:false}:{type:"harness-inspection-changed",harnessId:"fake",cursor:{epoch:host.epoch,sequence:++host.sequence}});
          }
          if(mode==="manual")await Promise.all(Array.from({length:n},()=>catalog.models(true,"fake")));
        }
        const then=performance.now();
        const result=await Promise.all(Array.from({length:n},()=>method===0?catalog.models():method===1?catalog.models(false,undefined,undefined,"codex"):catalog.sessionModels('codex',native.catalog)));
        times.push(performance.now()-then);all+=n;
        assert(result.every(x=>x.routableProviders.includes("codex")));
        if(mode==="restricted")assert(result.every(x=>x.routableProviders.length===1));
      }
      seen.push(count());nCalls.push(calls.length-warmed);
      const idle=calls.length;
      await sleep(80);assert.equal(calls.length,idle);
      if(!["rejected"].includes(mode)){
        assert.equal(count(),mode==="restricted"?0:["reconnect","invalidate","manual"].includes(mode)?2:1);
      }
      if(mode==="timedOut"){
        deferred.resolve();await sleep(10);
        const restored=await catalog.models();assert(restored.routableProviders.includes("fake"));
        assert.equal(count(),1);
      }
      pass++;
    }finally{
      deferred.resolve();catalog.close();
      afterClose+=host.listeners.size;
    }
    totals.push(performance.now()-before);
  }
  console.log("CATALOG_BURST",mode,JSON.stringify({pass,all,firstPhase,postWarming:nCalls.reduce((a,b)=>a+b,0),unselected:seen.reduce((a,b)=>a+b,0),range:[Math.min(...seen),Math.max(...seen)],warmupMs:metrics(cold),perWaveMs:metrics(times),remainingListeners:afterClose}));
}