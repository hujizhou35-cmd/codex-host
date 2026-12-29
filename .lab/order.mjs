import {strict as a} from 'node:assert';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {ExternalThreadQueue as Q} from '../packages/host-runtime/dist/external-thread-queue.js';
import {FileExternalThreadQueueStore as Files} from '../packages/host-runtime/dist/external-thread-queue-store.js';
const arm=process.argv[2],fixed=['fixed','restored'].includes(arm);
const input=id=>[{type:'text',text:id}];
const seq=q=>q.snapshot('t').items.map(x=>x.clientUserMessageId).join('');
let disk=0,manual=0,auto=0,live=0;
for(let i=0;i<10;i++){
 const root=await mkdtemp(join(process.env.HOME,'order-'));
 const open=()=>new Q({persistence:new Files(root)});
 try{
   const q=open();
   const [x,b,c]=['a','b','c'].map(id=>q.add('t',input(id),id));
   const marker=q.takeSteered('t','b',b.input);a(marker);
   a(q.delete('t',x.id));a.equal(seq(q),'c');await q.flush();
   const idle=open(),state=await idle.loadFromPersistence({autoResume:true});
   disk+=Number(seq(idle)!=='bc');auto+=Number(state.autoStartThreadIds.includes('t'));
   a.equal(idle.canStartAutomatically('t'),!fixed);await idle.flush();
   const restart=open();const saved=await restart.loadFromPersistence({autoResume:false});
   a.deepEqual(saved.autoStartThreadIds,[]);a(restart.isPaused('t'));manual+=Number(seq(restart)!=='bc');await restart.flush();
   q.restore('t',marker);live+=Number(seq(q)!=='bc');await q.flush();
   a.equal(q.find('t',c.id).clientUserMessageId,'c');
 }finally{await rm(root,{force:true,recursive:true})}
}
console.log("REVIEW_ORDER",arm,{rounds:10,disk,manual,auto,live});
for(const n of [disk,manual,auto,live])a.equal(n,fixed?0:10);
let checks=0,mismatch=0,orders=0,staleAuto=0;
const toStr=xs=>xs.join('');
const permute=xs=>xs.length?xs.flatMap(id=>permute(xs.filter(x=>id!==x)).map(t=>[id,...t])):[[]];
for(let n=3;n<=6;n++){
 const basis=Array.from('abcdef').slice(0,n);
 for(const [x,y,z] of basis.flatMap(x=>basis.filter(y=>y!==x).flatMap(y=>basis.filter(z=>z!==x&&z!==y).map(z=>[x,y,z])))){
 for(const completion of permute([x,y])){
 for(const disposition of [0,1,2,3])for(const reorder of [true,false])for(const persistence of [true,false]){
   const fixture={save(t,r){fixture.record=r},loadAll:async()=>fixture.record?[fixture.record]:[],flush:async()=>{}};
   const q=new Q(persistence?{persistence:fixture}:undefined);
   const full=[...basis],hidden=new Map(),records=new Map();
   const add=id=>records.set(id,q.add('t',input(id),id));
   for(const id of full)add(id);
   orders++;
   const inspect=()=>{
     checks++;
     const expected=full.filter(k=>!hidden.has(k));
     const visible=seq(q);
     const durable=!persistence||toStr(fixture.record?.items.map(x=>x.clientUserMessageId)??[])===toStr(full);
     if(!durable||visible!==toStr(expected)){mismatch++;if(fixed)throw Error(JSON.stringify({basis,x,y,z,completion,disposition,reorder,persistence,full,visible,durable}))}
     if(persistence&&fixture.record){
       const ids=new Set(fixture.record.blockedItemIds??[]);
       a.equal(ids.size,hidden.size);
       for(let id of hidden.keys())a(ids.has(records.get(id).id));
       if(hidden.has(full[0])&&!ids.has(fixture.record.items[0].id))staleAuto++;
     }
   };
   for(let id of [x,y]){const held=q.takeSteered('t',id,input(id));a(held);hidden.set(id,held);inspect()}
   a(q.delete('t',records.get(z).id));full.splice(full.indexOf(z),1);inspect();
   add('g');full.push('g');inspect();
   if(reorder){
     const visible=full.filter(k=>!hidden.has(k)).reverse();
     a(q.reorder('t',visible.map(k=>records.get(k).id)));
     for(let i=0,j=0;i<full.length;i++)if(!hidden.has(full[i]))full[i]=visible[j++];
     inspect();
   }
   for(const [i,id] of completion.entries()){
     if(disposition&(1<<i)){q.acceptSteered('t',hidden.get(id));full.splice(full.indexOf(id),1)}
     else q.restore('t',hidden.get(id));
     hidden.delete(id);
     inspect();
   }
 }
 }
 }
}
console.log("ORDER_MATRIX",arm,{orders,checks,mismatch,staleAuto});if(fixed){a.equal(mismatch,0);a.equal(staleAuto,0)}else a(mismatch>0);
