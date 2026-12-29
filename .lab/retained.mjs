import {strict as assert} from 'node:assert';
import {setImmediate as tick} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {SharedThreadBridge} from '../packages/host-runtime/dist/shared-thread-bridge.js';
import {decodeThreadListRequest} from '@codexhost/protocol-core';
const [arm,reps]=process.argv.slice(2);
const assertOutcome=['upstream','fixed','withdrawn','restored'].includes(arm),fixed=['fixed','restored'].includes(arm);
assert.equal(typeof global.gc,'function');
const collect=async()=>{for(let i=0;i<3;i++){await tick();global.gc();}};
const percentile=(arr,p)=>[...arr].sort((a,b)=>a-b)[Math.ceil(arr.length*p)-1];
const summary=(a)=>({avg:+(a.reduce((n,x)=>n+x,0)/a.length).toFixed(3),median:percentile(a,.5),p95:percentile(a,.95),p99:percentile(a,.99)});
const canon='experiment-benchmark-metrics-and-plots';
async function round(projects,steps,per,interval,n){
 let now=0,calls=0,walks=0;const lat=[];
 const ended=Promise.withResolvers();
 let endedCalled=false;
 const peer={
   async request(method,params){
     if(method!=='thread/list')return {result:{}};
     calls++;
     const pos=Number(params.cursor??0);
     if(pos===0)walks++;
     assert.equal(params.limit,200);
     const data=Array.from({length:Math.min(per-pos,params.limit)},(_,i)=>({
       id:'r'+params.cwd+'-'+(pos+i),name:canon+' '+(pos+i),cwd:params.cwd,preview:'Synthetic log '+(pos+i)+' '+'x'.repeat(256),archived:false
     }));
     const next=pos+data.length;
     return JSON.parse(JSON.stringify({result:{data,nextCursor:next<per?String(next):null}}));
   },subscribe:()=>()=>{},closed:ended.promise,close:()=>{endedCalled=true;ended.resolve()},respond:async()=>{}
 };
 const bridge=new SharedThreadBridge({connect:async()=>peer,delegateCreates:true,diagnose:e=>{throw e},now:()=>now});
 const weak=[];
 const run=async(project,typed,record=true)=>{
   const q={cwd:'/synthetic/'+project,searchTerm:canon.slice(0,typed),archived:false,limit:50};
   const decoded=decodeThreadListRequest({id:1,method:'thread/list',params:q});assert(decoded?.supportsExternal);
   const t=performance.now();
   const rows=await Promise.all(Array.from({length:projects},(_,p)=>bridge.list({...decoded.params,limit:50+p})));
   if(record)lat.push(+(performance.now()-t).toFixed(4));
   for(const result of rows){assert.equal(result.length,per);assert.equal(result[0].cwd,q.cwd);assert.equal(result.at(-1).id,'r'+q.cwd+'-'+(per-1));assert.equal(result,rows[0]);}
   if(record)weak.push(new WeakRef(rows[0]));
 };
 const live=()=>weak.filter(ref=>ref.deref()!==undefined).length;
 await run(0,1,false);await collect();
 const base=process.memoryUsage().heapUsed;
 calls=0;walks=0;
 const cpu=process.cpuUsage(),start=performance.now();
 for(let j=0;j<steps;j++)for(let p=0;p<projects;p++){now+=interval;await run(p+1,j+1)}
 const elapsed=performance.now()-start,cost=process.cpuUsage(cpu);
 assert.equal(walks,projects*steps); assert.equal(calls,projects*steps*Math.ceil(per/200));
 const queries=walks,requests=calls;const peak=process.memoryUsage().rss;
 await collect();
 const retained=live(),activeBytes=process.memoryUsage().heapUsed-base;
 await run(projects,steps,false);assert.equal(walks,queries);
 now+=5001;
 await run(0,steps+1,false);
 assert.equal(walks,queries+1);
 await collect();
 const stale=live(),expiredBytes=process.memoryUsage().heapUsed-base;
 bridge.close();await collect();
 const released=live();
 assert(endedCalled);assert.equal(released,0);
 if(assertOutcome){assert.equal(stale,fixed?0:queries);if(!fixed)assert.equal(retained,queries)}
 return {n,queries,requests,retained,stale,released,activeBytes,expiredBytes,peak,elapsed:+elapsed.toFixed(3),cpuMs:(cost.user+cost.system)/1000,lat};
}
for(const [projects,steps,per,interval] of [[3,12,50,1000],[5,25,230,250],[5,25,230,30]]){
 const samples=[];
 for(let i=0;i<Number(reps);i++)samples.push(await round(projects,steps,per,interval,i));
 const by=(k)=>samples.map(x=>x[k]);
 console.log('RETAINED',arm,JSON.stringify({projects,steps,per,intervalMs:interval,n:samples.length,queries:by('queries')[0],requests:by('requests')[0],beforeExpiry:by('retained'),expired:by('stale'),afterClose:by('released'),activeDelta:summary(by('activeBytes')),staleDelta:summary(by('expiredBytes')),rssAtEnd:summary(by('peak')),elapsedMs:summary(by('elapsed')),cpuMs:summary(by('cpuMs')),responseMs:summary(samples.flatMap(s=>s.lat))}));
}
