// Synthetic contract checks on unmodified, dependency-free TypeScript entry points.
import assert from 'node:assert/strict';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const [task,idx,condition]=process.argv.slice(2),rep=Number(idx),arm=Number(condition);
assert(rep>=-1&&rep<12&&(arm===0||arm===1));
const seed=45081+rep,digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const bench=fn=>{
 const m=process.memoryUsage(),cpu=process.cpuUsage(),before=performance.now();
 const result=fn();
 const ms=performance.now()-before,used=process.cpuUsage(cpu),last=process.memoryUsage();
 return {result,metrics:{ms,user:used.user,sys:used.system,heap0:m.heapUsed,heap1:last.heapUsed,rss0:m.rss,rss1:last.rss}};
};
const history=(id,n)=>Array.from({length:n},(_,i)=>({
 id:id+'-turn-'+i,
 items:[
  {id:id+'-user-'+i,type:'userMessage',content:[{type:'text',text:'subject '+(i%2?'[a.9]':'input')+' at '+i+' '+('p'.repeat(184))}]},
  {id:id+'-event-'+i,type:'toolOutput',text:'[a.9]'},
  {id:id+'-reply-'+i,type:'agentMessage',text:'synthetic ab📎 '+(i%2?'reply':'[A.9]')+' '+('z'.repeat(240))}
 ]
}));
const actions={
 async streams(){
   const {StreamHeartbeat:Stream}=await import('./streams.mts');
   const {setTimeout:wait}=await import('node:timers/promises');
   const watchers=new Set();
   globalThis.document={visibilityState:'visible',addEventListener:(n,fn)=>{assert.equal(n,'visibilitychange');watchers.add(fn)},removeEventListener:(n,fn)=>{assert.equal(n,'visibilitychange');watchers.delete(fn)}};
   const change=s=>{document.visibilityState=s;for(const fn of Array.from(watchers))fn()};
   const count=arm?15:5;
   let stage='idle',sends=0,standby=0,updates=0,success=0,group=[],miss=[],idle=[];
   const start=performance.now(),m=process.memoryUsage(),cpu=process.cpuUsage();
   let release;
   const enough=new Promise(resolve=>release=resolve);
   const emit=(i,id)=>{
    sends++;
    if(stage==='idle'){
      assert.equal(id,'heartbeat-1');
      idle.push(performance.now()-start);
      setTimeout(()=>{group[i].received(id);if(updates===count)release()},13+(seed+i)%9);
    }else if(stage==='miss'){
      if(i===2)throw Error('EXPECTED');
      if(i===0)queueMicrotask(()=>group[i].received('heartbeat-1'));
      else setTimeout(()=>group[i].received(id),10);
    }else if(stage==='back')setTimeout(()=>group[i].received(id),10);
   };
   group=Array.from({length:count},(_,i)=>new Stream(id=>emit(i,id),()=>miss.push([i,performance.now()-start]),{
    onProbeSucceeded:()=>success++,onRttUpdated:()=>updates++,onStandbyNeeded:()=>standby++
   }));
   assert.equal(watchers.size,count);assert.equal(group[0].getRestoreTimeoutMs(),600);
   let timer;
   await Promise.race([enough,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('IDLE_WAIT')),33500)})]);clearTimeout(timer);
   const ms=performance.now()-start,used=process.cpuUsage(cpu),last=process.memoryUsage();
   const metrics={ms,user:used.user,sys:used.system,heap0:m.heapUsed,heap1:last.heapUsed,rss0:m.rss,rss1:last.rss};
   assert.equal(sends,count);assert.equal(updates,count);assert.equal(miss.length,0);assert(Math.min(...idle)>=24955&&Math.max(...idle)<33000);
   stage='miss';const when=performance.now()-start;
   for(const stream of group)stream.probe();
   await wait(1030);
   assert.equal(miss.length,2);assert.equal(miss[0][0],2);assert.equal(miss[1][0],0);
   assert.equal(success,count-2);assert.equal(standby,1);assert.equal(watchers.size,count-2);
   const loss=miss[1][1]-when;
   const h=group[1];stage='hide';h.probe();change('hidden');await wait(680);assert.equal(miss.length,2);assert.equal(standby,1);
   change('visible');stage='back';const resumed=performance.now();
   for(const stream of group)stream.probe({disableStandby:true});
   await wait(100);assert.equal(success,2*(count-2));assert.equal(updates,count+success);assert.equal(miss.length,2);
   for(const stream of group){stream.stop();stream.stop();stream.probe();stream.received('none')}
   assert.equal(watchers.size,0);assert.equal(sends,3*count-1);
   const settle=performance.now()-resumed;
   return {metrics,work:count,count,sends,updates,success,standby,loss,settle,first:Math.min(...idle),last:Math.max(...idle),guard:miss.length,output:digest([seed,count,sends,updates,success,miss.map(m=>m[0]),watchers.size])};
 },
 async find(){
   const {searchExternalThreadOccurrences:query,ExternalThreadSearchRequestError:Invalid}=await import('./find.mts');
   const length=1500,limit=arm?200:20;
   const sets=Array.from({length:5},(_,i)=>{const id='topic-'+seed+'-'+i;return {id,records:history(id,length)}});
   let calls=0;
   const {result,metrics}=bench(()=>sets.map(({id,records})=>{
    let cursor=null,all=[],initial=null;
    do{
      const page=query(id,records,{limit,searchTerm:'[a.9]',cursor});
      calls++;
      all.push(...page.data);
      if(!initial)initial=page.nextCursor;
      cursor=page.nextCursor;
      if(calls>400)throw Error('PAGES');
    }while(cursor!==null);
    return {all,initial};
   }));
   const names=[];
   for(const [j,{all,initial}] of result.entries()){
    const {id,records}=sets[j];assert.equal(all.length,length);
    for(let i=0;i<length;i++){
      const v=all[i],span=v.snippetMatchRange;
      assert.equal(v.turnId,id+'-turn-'+i);
      assert.equal(v.itemId,id+(i%2?'-user-':'-reply-')+i);
      assert.equal(v.snippet.slice(span.start,span.end).toLowerCase(),'[a.9]');names.push([v.turnId,v.itemId]);
    }
    assert.throws(()=>query(id+'-other',records,{searchTerm:'[a.9]',cursor:initial}),Invalid);
    assert.throws(()=>query(id,records,{searchTerm:'other',cursor:initial}),Invalid);
   }
   assert.equal(calls,5*Math.ceil(length/limit));
   return {metrics,work:names.length,output:digest(names),limit,calls,guard:10};
 },
 async retain(){
   const {retainContent}=await import('./retain.mts');
   const count=arm?1024:32,pattern='◇📎abc';
   const part=pattern.repeat(32768/count);
   const source=Array.from({length:count},()=>({type:'text',text:part}));
   const total=source.map(v=>v.text).join(''),expected=Buffer.byteLength(total);
   const price=b=>b.type==='text'?Buffer.byteLength(b.text):100000;
   const budgets=Array.from({length:56},(_,i)=>2001+(seed+79*i)%7919);
   const {result,metrics}=bench(()=>budgets.map(b=>retainContent(source,b,price)));
   let kept=0,omitted=0;
   for(let i=0;i<result.length;i++){
     const {head,tail,omittedBytes,omittedImages}=result[i];
     let a=head.map(v=>v.text).join(''),b=tail.map(v=>v.text).join(''),size=Buffer.byteLength(a)+Buffer.byteLength(b);
     assert(a.isWellFormed()&&b.isWellFormed()&&total.startsWith(a)&&total.endsWith(b));
     assert(size<=budgets[i]&&size>=budgets[i]-6&&omittedBytes+size===expected&&omittedImages===0);
     kept+=size;omitted+=omittedBytes;
   }
   const check=retainContent([{type:'text',text:'abc'},{type:'image',data:'',mimeType:'image/png'},{type:'text',text:'xyz'}],10,price);
   assert.equal(check.omittedImages,1);assert.equal(check.omittedBytes,0);
   return {metrics,work:budgets.length,output:digest([seed,kept,omitted]),count,expected,kept,omitted,guard:1};
 },
 async cache(){
   const {ColdHistoryCache:Cache,MAX_COLD_HISTORY_BYTES:cap,MAX_COLD_HISTORY_ENTRY_BYTES:maxOne,estimateColdHistoryEntryBytes:estimate}=await import('./cache.mts');
   const count=15,n=arm?1500:500;
   const records=Array.from({length:count},(_,i)=>{
     const name='c'+seed+'-'+String(i).padStart(2,'0');
     return [name,{revision:1,turns:history(name,n),historicalPlans:new Map()}];
   });
   const cache=new Cache(),a=bench(()=>records.map(([k,e])=>cache.set(k,e)));
   assert(a.result.every(Boolean));
   const admitted=cache.stats();
   assert(admitted.totalBytes<=cap);
   const b=bench(()=>records.map(([k])=>cache.take(k)));
   const hits=b.result.filter(Boolean);
   const sizes=records.map(([k,e])=>estimate(k,e));
   assert(sizes.every(s=>s<=maxOne&&s>0));
   let remaining=0,held=0;
   for(let i=count-1;i>=0&&remaining+sizes[i]<=cap;i--){remaining+=sizes[i];held++}
   assert(held>0&&hits.length===held&&admitted.size===held&&admitted.totalBytes===remaining);
   assert(hits.every((e,i)=>e.revision===1&&e.turns===records[count-held+i][1].turns&&e.turns.length===n));
   assert.equal(cache.totalBytes,0);assert.equal(cache.size,0);
   const r=new Cache({maxEntries:1,maxBytes:sizes[0]}),[key,item]=records[0];
   assert(r.set(key,item));assert(!r.set(key,{...item,turns:[...item.turns,item.turns[0]]}));assert.equal(r.take(key),undefined);
   return {metrics:a.metrics,read:b.metrics,work:n*count,n,count,cap,held,evicted:count-held,estimated:admitted.totalBytes,largest:Math.max(...sizes),output:digest([seed,held,n,remaining]),guard:1};
 },
 async calendar(){
   const {createUsageStatisticsCalendar:make,shiftUsageDate}=await import('./calendar.mts');
   const zone='Asia/Shanghai',base=Date.UTC(2024,0,1,15,0)+(seed%17)*86400000;
   const count=32768,step=arm?300000:1000,times=Array.from({length:count},(_,i)=>base+step*i);
   const clock=make(zone),a=bench(()=>times.map(ms=>clock.at(ms))),b=bench(()=>times.map(ms=>clock.at(ms)));
   for(let i=0;i<count;i++){
     let d=new Date(times[i]+8*3600000),p=a.result[i];
     assert.equal(d.toISOString().slice(0,10),p.date);assert.equal(d.getUTCDay(),p.weekday);assert.equal(d.getUTCHours(),p.hour);assert.deepEqual(p,b.result[i]);
   }
   assert.equal(shiftUsageDate('2024-02-28',1),'2024-02-29');assert.equal(shiftUsageDate('2024-03-01',-1),'2024-02-29');
   return {metrics:a.metrics,read:b.metrics,work:count,zone,step,unique:new Set(times.map(ms=>Math.floor(ms/60000))).size,output:digest(a.result),guard:2};
 },
 async prompt(){
   const {projectCodexApprovalRequest:project}=await import('./prompt.mts');
   const {applyCompactionSnapshotState:snapshot}=await import('./summary.mts');
   const make=(id,effect)=>({id,effect,label:id});
   const choices=[make('ok','allowOnce'),make('no','deny')];
   if(arm)choices.push(make('other','allowOnce'));
   const cases=Array.from({length:5000},(_,i)=>({threadId:'t'+seed+'-'+(i%5),serverName:'local',interaction:{
     title:'Example '+i,description:'Example only',turnId:'turn'+i,subject:{type:'nativeAction'},actions:choices
   }}));
   const {metrics,result}=bench(()=>cases.map((c,i)=>{
     const p=project(c),r=i%2===0?{action:'cancel'}:arm?{action:'accept',content:{actionId:'other'}}:{action:'accept'};
     return [p.request.params.threadId,p.request.params.turnId,p.parseResponse(r).actionId];
   }));
   result.forEach(([id,turn,action],i)=>{assert.equal(id,cases[i].threadId);assert.equal(turn,'turn'+i);assert.equal(action,i%2?(arm?'other':'ok'):'no')});
   let denied=0;
   for(const p of cases.slice(0,100).map(project)){
     assert.equal(p.parseResponse({action:'decline'}).actionId,'no');denied++;
     assert.throws(()=>p.parseResponse({action:'accept',content:{actionId:'unknown'}}));
   }
   const b=bench(()=>cases.map((c,i)=>{
     const item={id:c.threadId},mode=i%4;
     snapshot(item,{type:'contextCompaction',compactionResult:'result'+i},mode===0?{status:'cancelled',reason:'stop'}:mode===1?{status:'failed',error:{message:'failed'}}:null,mode===1?'failed':mode===2?'inProgress':'completed');
     return item;
   }));
   b.result.forEach((v,i)=>{assert.equal(v.status,['interrupted','failed','inProgress','completed'][i%4]);assert.equal(v.compactionResult,'result'+i);assert.equal(v.id,cases[i].threadId);assert.equal(v.error?.message,['stop','failed',undefined,undefined][i%4])});
   return {metrics,read:b.metrics,work:cases.length,actions:choices.length,output:digest(result),state:digest(b.result),guard:denied};
 }
};
assert(Object.hasOwn(actions,task));
const sample=await actions[task]();
console.log('CHECK_ROW '+JSON.stringify({ok:true,task,rep,arm,seed,cpu:os.cpus()[0].model,memory:os.totalmem(),os:os.platform(),pid:process.pid,...sample}));
