import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import {setImmediate as tick} from 'node:timers/promises';
import {HarnessAvailabilityCache,AVAILABILITY_REVALIDATION_COOLDOWN_MS as period} from '../packages/host-runtime/dist/availability-cache.js';
const missing=(label='offline')=>({status:'notInstalled',error:{code:'notInstalled',message:label,retryable:false}});
const error=()=>({status:'unavailable',error:{code:'timeout',message:'synthetic',retryable:true}});
const stats={rounds:10,cold:0,cool:0,expiry:0,manual:0,afterReject:0,scoped:0,lateProbes:0,lateCalls:0,invalidated:0,unrelated:0};
const once=async(fn)=>{for(let i=0;i<200;i++){if(await fn())return;await tick()}throw Error("observation missed")};
for(let i=0;i<10;i++){
 const dir=await mkdtemp(path.join(process.env.HOME,'synthetic-availability-'));
 let clock=100,reader=new HarnessAvailabilityCache(path.join(dir,'status.json'),{now:()=>clock});
 const q={harnessId:"pi"},count=5,window=50;
 const batch=(n,probe,params=q)=>Promise.all(Array.from({length:n},()=>reader.inspect(params,probe)));
 try{
  let c=0;
  const inspect=async()=>{c++;return missing()};
  const a=await batch(count,inspect);
  assert.equal(c,1);assert(a.every(x=>x.status==='notInstalled')); stats.cold+=c;
  clock+=period-1;c=0;
  await batch(window,inspect);stats.cool+=c;assert.equal(c,0);
  clock++;const gate=Promise.withResolvers();
  const out=await batch(window,async(f)=>{assert(f);c++;return gate.promise});
  assert(out.every(x=>x.status==='notInstalled'));assert.equal(c,1);
  gate.resolve(missing("updated"));await once(async()=>(await reader.get('pi'))?.inspection.error.message==='updated');
  stats.expiry+=c;c=0;
  await batch(count,inspect,{...q,refresh:true});assert.equal(c,count);stats.manual+=c;c=0;
  await Promise.all(Array.from({length:5},(_,k)=>batch(count,inspect,{...q,cwd:'/synthetic/project-'+k})));
  assert.equal(c,5);stats.scoped+=c;c=0;
  clock+=period;
  const views=await batch(window,async()=>{c++;throw Error("synthetic failed discovery")});
  assert(views.every(x=>x.status==='notInstalled'));await once(async()=>!await reader.get("pi"));
  assert.equal(c,1);c=0;
  await batch(count,async()=>{c++;return error()});assert.equal(c,1);stats.afterReject+=c;c=0;
  clock+=period-1;await batch(window,inspect);assert.equal(c,0);
  clock++;await batch(count,inspect);assert.equal(c,1);
  const late=Promise.withResolvers(),started=Promise.withResolvers();
  const blocked=reader.inspect({...q,refresh:true},async()=>{started.resolve();return late.promise});
  await started.promise;await reader.invalidate("pi");
  await reader.inspect(q,async()=>missing("newer"));
  late.resolve(missing("stale"));
  await assert.rejects(blocked,/invalidated/);stats.invalidated++;
  assert.equal((await reader.get('pi')).inspection.error.message,'newer');
  const other=Promise.withResolvers();
  const deadline={harnessId:"synthetic",timeoutMs:10};
  let lateCalls=0;
  const onceLate=async()=>{lateCalls++;return other.promise};
  const keep=setTimeout(()=>{},7500);
  try{
   const immediate=await batch(count,onceLate,deadline);
   const retry=await batch(window,onceLate,deadline);
   assert([...immediate,...retry].every(r=>r.error.code==='timeout'&&r.error.retryable));
   stats.lateCalls+=count+window;stats.lateProbes+=lateCalls;assert.equal(lateCalls,1);
   const healthy=await batch(count,async()=>{stats.unrelated++;return missing()},{harnessId:"good"});
   assert(healthy.every(x=>x.status==='notInstalled'));
   other.resolve(missing("arrived"));await once(async()=>(await reader.get("synthetic"))?.inspection.error.message==="arrived");
  }finally{clearTimeout(keep);other.resolve(missing())}
  await reader.flush();
 }finally{await rm(dir,{recursive:true,force:true})}
}
console.log("AVAILABILITY",JSON.stringify(stats));
