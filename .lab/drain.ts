import {it,expect,vi} from "vitest";
import {MappingStore} from "../src/index.js";
import {open,readFile,readdir,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {setImmediate as tick} from "node:timers/promises";

it.each(["commit","reject"])("keeps the delegation order and drains late work after %s",async mode=>{
  for(let run=0;run<10;run++){
    const directory=await mkdtemp(path.join(tmpdir(),"order-"));
    const store=new MappingStore({directory});
    const id="d-1",child="child",parent="parent",newParent="other";
    const release=Promise.withResolvers<void>();
    let spy:any,closed=false,reopened:any,entered=false;
    let first:any,next:any,closing:any;
    try{
      await store.initialize();
      await store.createDelegation({delegationId:id,parentHostThreadId:parent,childHostThreadId:child,sourceHarnessId:"codex",targetHarnessId:"codex",taskDigest:"a".repeat(64),status:"running"} as any);
      const sample=await open(path.join(directory,"sample"),"w");
      const proto=Object.getPrototypeOf(sample);await sample.close();
      const sync=proto.sync;
      spy=vi.spyOn(proto,"sync").mockImplementationOnce(async function(this:any){
        const dir=path.join(directory,"delegations");
        const filename=(await readdir(dir)).find(n=>n.startsWith(id+".json.tmp-"));
        if(!filename||JSON.parse(await readFile(path.join(dir,filename),"utf8")).status!=="completed")throw Error("wrong file for hold");
        entered=true;await release.promise;
        if(mode==="reject")throw Error("synthetic delegation sync rejection");
        return sync.call(this);
      });
      first=store.setDelegationStatus(id as any,"completed").then(x=>x.status,e=>e.code);
      await vi.waitFor(()=>expect(entered).toBe(true),{interval:4,timeout:3000});
      let moved=false;
      next=store.reparentDelegations(parent as any,newParent as any).then(records=>{moved=true;return records});
      // An independent store write and a thread with the symbol's description can progress.
      const t=store.createProvisional({hostThreadId:"delegations",createRequestId:"req",harnessId:"pi",cwd:"/synthetic",ephemeral:false,historyMode:"paginated",transportModelId:"codexhost/pi-native"} as any);
      const section=store.createSectionDefinition({id:"new",name:"pending",appearance:null});
      await Promise.all([section,t]);
      expect(moved).toBe(false);
      expect(await store.getDelegation(id as any)).toMatchObject({status:"running",revision:1});
      closing=store.close().then(()=>{closed=true;});
      let retried=false;
      const retry=store.setDelegationStatus(id as any,"completed").then(x=>{retried=true;return x});
      await tick();expect(closed).toBe(false);
      release.resolve();
      await closing;
      expect(moved).toBe(true);expect(retried).toBe(true);
      expect(await first).toBe(mode==="commit"?"completed":"IO_ERROR");
      expect((await next)[0].status).toBe(mode==="commit"?"completed":"running");
      expect(await retry).toMatchObject({parentHostThreadId:newParent,status:"completed",revision:3});
      reopened=new MappingStore({directory});await reopened.initialize();
      expect(await reopened.getDelegation(id)).toMatchObject({parentHostThreadId:newParent,status:"completed",revision:3});
      expect((await reopened.listSectionDefinitions())[0].name).toBe("pending");
    }finally{
      release.resolve();spy?.mockRestore();
      await Promise.allSettled([first,next,closing]);
      if(!closed)await store.close();
      await reopened?.close();await rm(directory,{force:true,recursive:true,maxRetries:6});
    }
  }
  console.log("CLOSE",mode,"preserves order and independently progresses, 10/10 reloads");
},45000);
