import { strict as assert } from "node:assert";
import { mkdtemp, rm, cp } from "node:fs/promises";
import { FileExternalThreadQueueStore as Store } from "../packages/host-runtime/dist/external-thread-queue-store.js";
import { ExternalThreadQueue as Queue } from "../packages/host-runtime/dist/external-thread-queue.js";
const mode = process.argv[2] ?? "observe";
const input = v => [{type:"text",text:v}];
for (const volume of [256,257]) {
  let duplicated=0,wrongAccepted=0,rejected=0,advanced=0;
  for (let pass=0;pass<10;pass++){
    const dir=await mkdtemp(process.env.HOME+"/capacity-");
    try {
      const a=new Queue({persistence:new Store(dir)});
      for (let i=0;i<volume;i++){
        a.add("queue-"+(i%10),input("pending-"+i),"msg-"+i,input("shown-"+i));
      }
      await a.flush();
      const files=await new Store(dir).loadAll();
      assert.equal(files.length,10);
      assert.equal(files.reduce((v,q)=>v+q.items.length,0),volume);
      const {threadId,items}=files[0], head=items[0];
      assert(items.length<32);
      const b=new Queue({persistence:new Store(dir)});
      const loaded=await b.loadFromPersistence({autoResume:false});
      assert.equal(loaded.loadedThreadIds[0],threadId);
      assert.deepEqual(loaded.autoStartThreadIds,[]);
      assert(b.isPaused(threadId));
      await b.flush();
      await cp(dir+"/thread-queues",dir+"/alternative/thread-queues",{recursive:true});
      const testConflict=new Queue({persistence:new Store(dir+"/alternative")});
      await testConflict.loadFromPersistence({autoResume:false});
      try{
        testConflict.add(threadId,input("changed"),head.clientUserMessageId,head.presentationInput);
        wrongAccepted++;
      }catch(err){assert.match(err.message,/different input/);rejected++;}
      await testConflict.flush();
      const retry=b.add(threadId,head.input,head.clientUserMessageId,head.presentationInput);
      await b.flush();
      if(b.snapshot(threadId).items.length!==items.length)duplicated++;
      if(retry.id!==head.id)advanced++;
      assert.equal(b.snapshot(threadId).items.length,items.length+(retry.id===head.id?0:1));
    }finally{await rm(dir,{recursive:true,force:true})}
  }
  console.log("CAPACITY",mode,"persisted",volume,JSON.stringify({duplicated,advanced,wrongAccepted,rejected}));
  if(mode==="expect-fix")assert.deepEqual([duplicated,advanced,wrongAccepted,rejected],[0,0,0,10]);
}
for(const volume of [255,256]){
  let duplicates=0,wrongAccepted=0;
  for(let i=0;i<10;i++){
    for(const conflict of [false,true]){
      const q=new Queue();
      const item=q.add("A",input("queued"),"same");
      for(let j=0;j<volume;j++){
        const fresh=q.add("B",input("work"),"next-"+j);
        assert(q.delete("B",fresh.id));
      }
      try{
        const retry=q.add("A",input(conflict?"other":"queued"),"same");
        if(conflict)wrongAccepted++;
        else if(retry.id!==item.id)duplicates++;
      }catch(err){assert(conflict);assert.match(err.message,/different input/);}
      assert(!q.has("B"));
    }
  }
  console.log("CAPACITY",mode,"later arrivals",volume,JSON.stringify({duplicates,wrongAccepted}));
  if(mode==="expect-fix")assert.deepEqual([duplicates,wrongAccepted],[0,0]);
}
