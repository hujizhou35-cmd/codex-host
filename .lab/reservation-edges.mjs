import { strict as assert } from 'node:assert';
import { mkdtemp, rm, writeFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ExternalThreadQueue as Queue } from '../packages/host-runtime/dist/external-thread-queue.js';
import { FileExternalThreadQueueStore as Store,externalThreadQueuePath as file,EXTERNAL_THREAD_QUEUE_MAX_BYTES as LIMIT } from '../packages/host-runtime/dist/external-thread-queue-store.js';
const input=i=>[{type:"text",text:String(i)}];
async function fixture(run) {
  const root=await mkdtemp(join(process.env.HOME,'queue-edge-'));
  const open=()=>new Queue({persistence:new Store(root)});
  try{await run(open(),open,root)}finally{await rm(root,{recursive:true,force:true})}
}
for(let n=0;n<10;n++){
 await fixture(async(q,open,root)=>{
   const items=Array.from({length:32},(_,i)=>q.add('t',input(i),'msg-'+i));
   const marker=q.takeSteered('t','msg-7',input(7));
   assert(marker);
   assert.equal(q.snapshot('t').items.length,31);
   assert.throws(()=>q.add('t',input('extra'),'new'),/queue is full/);
   q.update('t',items[1].id,input('edit'));
   await q.flush('t');
   const recovered=open();
   assert.deepEqual((await recovered.loadFromPersistence({autoResume:true})).autoStartThreadIds,['t']);
   assert.deepEqual(recovered.snapshot('t').items.map(i=>i.id),items.map(i=>i.id));
   assert.deepEqual(recovered.find('t',items[1].id).input,input('edit'));
   assert(recovered.reorder('t',[items[7].id]));assert(!recovered.canStartAutomatically('t'));
   assert.equal(recovered.snapshot('t').pausedReason,'outcome-unknown');
   await recovered.flush();
   q.restore('t',marker);
   q.restore('t',marker);
   assert.equal(q.snapshot('t').items.length,32);
   assert.equal(q.snapshot('t').items[7].id,items[7].id);
   await q.flush();assert.equal(JSON.parse(await readFile(file(root,'t'),'utf8')).blockedItemIds,undefined);
 });
 await fixture(async(q,open,root)=>{
   const primary=q.add('t',input('held'),'target');
   const ticket=q.takeSteered('t','target',primary.input);
   for(let i=0;i<256;i++){const a=q.add('noise',input(i),'n'+i);q.delete('noise',a.id)}
   assert.equal(q.add('t',primary.input,'target').id,primary.id);
   assert.throws(()=>q.add('t',input('wrong'),'target'),/different input/);
   assert(!q.has('t'));await q.flush();
   q.clear('t');q.restore('t',ticket);await q.flush();
   assert(!q.has('t'));assert.equal((await open().loadFromPersistence({autoResume:true})).loadedThreadIds.length,0);
 });
 await fixture(async(q,open,root)=>{
   const first=q.add('t',input('first'),'1');
   const second=q.add('t',input('second'),'2');
   const a=q.takeSteered('t','1',first.input);
   const b=q.takeSteered('t','2',second.input);
   await q.flush();
   const restore=open();
   assert.deepEqual((await restore.loadFromPersistence({autoResume:true})).autoStartThreadIds,[]);
   assert.deepEqual(restore.snapshot('t').items,[first,second]);
   assert(restore.delete('t',first.id));assert(!restore.canStartAutomatically('t'));await restore.flush();
   q.restore('t',b);q.acceptSteered('t',a);await q.flush();
   assert(q.canStartAutomatically('t'));assert.deepEqual(q.snapshot('t').items,[second]);
 });
 await fixture(async(q,open,root)=>{
   const good=q.add('healthy',input('ready'),'G');
   await q.flush();
   await mkdir(file(root,'broken'));
   q.add('broken',input('bad'),'B');
   await assert.rejects(q.flush('broken'),/unsafe thread queue file/i);
   const t=q.takeSteered('healthy','G',good.input);await q.flush('healthy');
   const recovered=open();assert.deepEqual((await recovered.loadFromPersistence({autoResume:true})).autoStartThreadIds,[]);
   assert.equal(recovered.head('healthy').id,good.id);await recovered.flush();
   await assert.rejects(q.flush(),/unsafe thread queue file/i);
   q.acceptSteered('healthy',t);await q.flush('healthy');
 });
}
await fixture(async(q,open,root)=>{
 const large=q.add('big',input('x'.repeat(LIMIT-3200)),'lg');
 const small=q.add('big',input('small'),'sm');await q.flush();
 const taken=q.takeSteered('big','lg',large.input);await q.flush('big');
 assert.throws(()=>q.update('big',small.id,input('b'.repeat(4000))),/exceeds maximum/);
 assert.throws(()=>q.add('big',input('b'.repeat(4000)),'excess'),/exceeds maximum/);
 q.restore('big',taken);await q.flush();
 const recovered=open();await recovered.loadFromPersistence({autoResume:false});assert.deepEqual(recovered.snapshot('big').items,[large,small]);await recovered.flush();
});
console.log('RESERVATIONS boundary 10x capacity, eviction, restore, isolation; 4MiB transactional rejection passed');
