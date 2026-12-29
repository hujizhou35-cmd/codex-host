import {it,expect} from "vitest";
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
it.each(Array.from({length:5},()=>["direct","host","host","direct"]).flat())("real offline app server %s",async mode=>{
  const root=home();
  const official=spawnOfficialAppServerConnection({
    stockCodexPath:process.env.LAB_BIN!,arguments:["app-server"],cwd:root,
    environment:{HOME:root,CODEX_HOME:root,PATH:process.env.PATH,LANG:"C.UTF-8",RUST_LOG:"error"},
    closeTimeoutMs:1500
  });
  const delayed=new PassThrough(), arrivals=new Map<string,number>();
  let hold:string|undefined,release:undefined|(()=>void),partial="";
  const ready=Promise.withResolvers<void>();
  official.stdout.setEncoding("utf8");
  official.stdout.on("data",chunk=>{
    partial+=chunk;
    while(partial.includes("\n")){
      const n=partial.indexOf("\n"),line=partial.slice(0,n);partial=partial.slice(n+1);
      if(!line.trim())continue;
      const message=JSON.parse(line);
      const id=message.result?.thread?.id;
      if(id)arrivals.set(id,(arrivals.get(id)??0)+1);
      if(hold && id===hold && !release){
        release=()=>delayed.write(line+"\n");ready.resolve();
      } else delayed.write(line+"\n");
    }
  });
  official.stdout.on("end",()=>delayed.end());
  const proxy={...official,stdout:delayed};
  const f=mode==="host"?createFixture({createOfficialConnection:()=>proxy}):undefined;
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
    const summary=await rpc("thread/read",{threadId:ids[0]});
    const explicit=await rpc("thread/read",{threadId:ids[0],includeTurns:false});
    expect(summary.thread.id).toBe(ids[0]);
    expect(summary.thread.turns).toEqual([]);
    expect(summary.thread.turns).toEqual(explicit.thread.turns);
    console.log("REAL",mode,"omitted/false",summary.thread.status.type,explicit.thread.status.type,summary.thread.turns.length,explicit.thread.turns.length);
    const read=async (id:string)=>{
      const r=await rpc("thread/read",{threadId:id,includeTurns:true});
      expect(r.thread.id).toBe(id);
      const content=JSON.stringify(r.thread.turns);
      expect(content).toContain("fixture-"+id.slice(-2)+"-marker-1");
      expect(content).toContain("fixture-"+id.slice(-2)+"-marker-3");
      return Buffer.byteLength(content);
    };
    const measure=async (title:string,scope:string[])=>{
      const before=Array.from(arrivals.values()).reduce((n,v)=>n+v,0);
      const start=performance.now();
      const sizes=await Promise.all(scope.map(read));
      const count=Array.from(arrivals.values()).reduce((n,v)=>n+v,0)-before;
      console.log("METRIC",mode,title,count,sizes.reduce((n,v)=>n+v,0),Math.round(100*(performance.now()-start))/100);
      expect(sizes).toHaveLength(scope.length);
    };
    await measure("cold-fields",ids);
    console.log("REAL",mode,"five histories matched");
    hold=ids[0];
    const first=read(hold);void first.catch(()=>{});
    await Promise.race([ready.promise,first.then(()=>{throw Error("missed gate")})]);
    await Promise.all([...ids.slice(1).map(read),rpc("config/read",{includeLayers:false})]);
    expect(out.messages.some(m=>m.id===9)).toBe(false);
    console.log("REAL",mode,"B-E and config all complete before release of A");
    release!();hold=undefined;
    await first;
    for(const method of ["thread/turns/list","thread/items/list"]){
      let r;
      try{r=await rpc(method,{threadId:ids[2],limit:1});}
      catch(err){
        if(method==="thread/items/list" && (err as Error).message==="thread/items/list -32601 thread/items/list is not supported yet"){
          console.log("REAL",mode,"items-list UNSUPPORTED -32601");
          continue;
        }
        throw err;
      }
      expect(r.data.length).toBe(1);
      expect(r.nextCursor).toBeTruthy();
      const r2=await rpc(method,{threadId:ids[2],limit:1,cursor:r.nextCursor});
      expect(r2.data.length).toBe(1);
      const entry=(v:any)=>method==="thread/items/list"?v.data[0].item:v.data[0];
      expect(entry(r).id).toBeTruthy();
      expect(entry(r2).id).toBeTruthy();
      expect(entry(r2).id).not.toBe(entry(r).id);
      expect(JSON.stringify(entry(r))).toContain("fixture-03-marker");
      expect(JSON.stringify(entry(r2))).toContain("fixture-03-marker");
      console.log("REAL",mode,method,"2 pages verified");
    }
    await measure("single",[ids[0]]);
    await measure("five-same",Array.from({length:5},()=>ids[0]));
    await measure("five-warm",[...ids].reverse());
    const empty=await rpc("thread/turns/list",{threadId:"019421e9-0a00-7000-8000-000000000006",limit:1});
    expect(empty.data).toEqual([]);
    console.log("REAL",mode,"separate paginated fixture without projections is empty");
  }finally{
    if(hold)release?.();
    if(f)await stopFixture(f);else official.close();
    await official.stopProcess?.();
  }
},40000);
