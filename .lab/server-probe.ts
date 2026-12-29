import {it,expect,vi} from "vitest";
import {open,readFile,readdir} from "node:fs/promises";
import {PassThrough} from "node:stream";
import {mkdirSync, mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {createFixture,stopFixture,writeRequest,JsonLineCollector} from "./app-server-host-fixture.js";
import {spawnOfficialAppServerConnection} from "../src/official-app-server-connection.js";
const ids=Array.from({length:5},(_,i)=>"019421e9-0a00-7000-8000-00000000000"+(i+1));
const start="2025-01-05T12-00-00";
function home(){
  const root=mkdtempSync(path.join(process.env.HOME!,"offline-rollouts-"));
  const dir=path.join(root,"sessions","2025","01","05");
  mkdirSync(dir,{recursive:true});
  writeFileSync(path.join(root,"config.toml"),'model_provider = "offline"\ncheck_for_update_on_startup = false\n[model_providers.offline]\nname = "Offline"\nbase_url = "http://127.0.0.1:1/v1"\nwire_api = "responses"\n[analytics]\nenabled = false\n');
  const emptyId="019421e9-0a00-7000-8000-000000000006";
  for(const id of [...ids,emptyId]){
    const rows:any[]=[];
    const at="2025-01-05T12:00:00Z";
    rows.push({timestamp:at,type:"session_meta",payload:{id,session_id:id,timestamp:at,source:"cli",originator:"codex",cwd:root,cli_version:"0.180.0",model_provider:"offline",...(id===emptyId?{history_mode:"paginated"}:{})}});
    for(let t=1;t<=3;t++){
      const timestamp="2025-01-05T12:00:0"+t+"Z", text="fixture-"+id.slice(-2)+"-marker-"+t;
      if(t===1)rows.push({timestamp,type:"response_item",payload:{type:"message",role:"user",content:[{type:"input_text",text}]}});
      rows.push({timestamp,type:"event_msg",payload:{type:"user_message",message:text,text_elements:[],local_images:[]}});
    }
    writeFileSync(path.join(dir,"rollout-"+start+"-"+id+".jsonl"),rows.map((r,i)=>JSON.stringify(id===emptyId?{...r,ordinal:i}:r)).join("\n")+"\n");
  }
  return root;
}
it.each(Array.from({length:5},()=>["direct","ordinary","host","host","ordinary","direct"]).flat())("real offline app server %s",async mode=>{
  const root=home();
  const official=spawnOfficialAppServerConnection({
    stockCodexPath:process.env.LAB_BIN!,arguments:["app-server"],cwd:root,
    environment:{HOME:root,CODEX_HOME:root,PATH:process.env.PATH,LANG:"C.UTF-8",RUST_LOG:"error"},
    closeTimeoutMs:1500
  });
  const delayed=new PassThrough(), arrivals=new Map<string,number>();
  let hold:string|undefined,release:undefined|(()=>void),partial="";
  let configReplies=0;
  const ready=Promise.withResolvers<void>();
  official.stdout.setEncoding("utf8");
  official.stdout.on("data",chunk=>{
    partial+=chunk;
    while(partial.includes("\n")){
      const n=partial.indexOf("\n"),line=partial.slice(0,n);partial=partial.slice(n+1);
      if(!line.trim())continue;
      const message=JSON.parse(line);
      if(message.result?.config)configReplies++;
      const id=message.result?.thread?.id;
      if(id)arrivals.set(id,(arrivals.get(id)??0)+1);
      if(hold && id===hold && !release){
        release=()=>delayed.write(line+"\n");ready.resolve();
      } else delayed.write(line+"\n");
    }
  });
  official.stdout.on("end",()=>delayed.end());
  const proxy={...official,stdout:delayed};
  const f=mode!=="direct"?createFixture({createOfficialConnection:()=>proxy}):undefined;
  if(!f) official.stderr.resume();
  const input=f?.desktopInput??official.stdin;
  const out=f?.collector??new JsonLineCollector(delayed);
  let index=0;
  const rpc=async(method:string,params:any)=>{
    const id=++index;
    writeRequest(input as any,{id,method,params});
    const msg:any=await out.waitFor(value=>value.id===id,9000);
    if(msg.error)throw new Error(method+" "+msg.error.code+" "+String(msg.error.message).slice(0,180));
    return msg.result;
  };
  try{
    if(f)await f.ready;
    await rpc("initialize",{clientInfo:{name:"offline_probe",title:"Offline probe",version:"1"},capabilities:{experimentalApi:true}});
    writeRequest(input as any,{method:"initialized",params:{}});
    const store=f?.mappingStore as any;
    const delegationId="019421e9-0a00-7000-8000-000000000007";
    const paused=Promise.withResolvers<void>();
    let entered=false,settled=false,spy:any,writing:Promise<any>|undefined;
    const sendEvent=(phase:string)=>delayed.write(JSON.stringify({method:"turn/"+phase,params:{threadId:ids[0],turn:{id:"notice-a",status:phase==="started"?"inProgress":"completed",items:[]}}})+"\n");
    try{
      if(mode==="host"){
        await store.createDelegation({delegationId,parentHostThreadId:"parent",childHostThreadId:ids[0],sourceHarnessId:"codex",targetHarnessId:"codex",status:"running",taskDigest:"a".repeat(64)});
      }
      sendEvent("started");
      await out.waitFor(m=>m.method==="turn/started",4000);
      if(f){
        const handle=await open(path.join(f.mappingStoreDirectory,"sync-probe"),"w");
        const proto=Object.getPrototypeOf(handle);
        await handle.close();
        const realSync=proto.sync;
        const dir=path.join(f.mappingStoreDirectory,"sections");
        spy=vi.spyOn(proto,"sync").mockImplementationOnce(async function(this:any){
          const temp=(await readdir(dir)).find(n=>n.startsWith("definitions.json.tmp-"));
          if(!temp||JSON.parse(await readFile(path.join(dir,temp),"utf8")).sections[0]?.name!=="Synthetic section")throw Error("missing section");
          entered=true;await paused.promise;return realSync.call(this);
        });
        writing=store.createSectionDefinition({id:"probe",name:"Synthetic section",appearance:null}).then((v:any)=>{settled=true;return v;});
        void writing?.catch(()=>{});
        await vi.waitFor(()=>expect(entered).toBe(true),{timeout:2500,interval:4});
      }
      let statusCall:any;
      if(mode==="host")statusCall=vi.spyOn(store,"setDelegationStatus");
      sendEvent("completed");
      if(statusCall)await vi.waitFor(()=>expect(statusCall).toHaveBeenCalledWith(delegationId,"completed"),{interval:2,timeout:2500});
      const startCfg=configReplies;
      const before=ids.slice(1).map(id=>arrivals.get(id)??0);
      const targets=ids.slice(1);
      const readers=targets.map(async id=>{
        const data=await rpc("thread/read",{threadId:id,includeTurns:true});
        expect(data.thread.id).toBe(id);
        const content=JSON.stringify(data.thread.turns);
        expect(content).toContain("fixture-"+id.slice(-2)+"-marker-1");
        expect(content).toContain("fixture-"+id.slice(-2)+"-marker-3");
      });
      const all=Promise.all([...readers,rpc("config/read",{includeLayers:false})]);void all.catch(()=>{});
      await vi.waitFor(()=>{
        expect(targets.every((id,i)=>(arrivals.get(id)??0)===before[i]+1)).toBe(true);
        expect(configReplies).toBeGreaterThan(startCfg);
      },{interval:8,timeout:4500});
      let timer:any;
      await Promise.race([all,new Promise<void>(resolve=>timer=setTimeout(resolve,1300))]);clearTimeout(timer);
      const delivered=out.messages.filter(m=>typeof m.id==="number"&&m.id>=2&&m.id<=6).length;
      if(f)expect(settled).toBe(false);
      const stored=mode==="host"?(await store.getDelegation(delegationId)).status:"n/a";
      console.log("HYBRID",mode,"source=5 client="+delivered,"status="+stored);
      paused.resolve();await all;
      if(f){
        expect((await writing).name).toBe("Synthetic section");
        expect((await store.listSectionDefinitions())[0].id).toBe("probe");
      }
      if(mode==="host")expect((await store.getDelegation(delegationId)).status).toBe("completed");
      await out.waitFor(m=>m.method==="turn/completed",3000);
      for(let id=2;id<=6;id++)expect(out.messages.filter(m=>m.id===id)).toHaveLength(1);
      expect(delivered).toBe(5);
      if(mode==="host")expect(stored).toBe("completed");
    }finally{
      paused.resolve();
      spy?.mockRestore();
      await writing;
    }
  }finally{
    if(hold)release?.();
    if(f)await stopFixture(f);else official.close();
    await official.stopProcess?.();
  }
},40000);
