
// Extends only the upstream synthetic test helpers extracted in the temporary runner directory.
it("measures synthetic status and managed-copy boundaries without authenticating", async () => {
  const total = {fresh:0, changed:0, stable:0, liveMissing:0, nonFileNew:0, nonFileOld:0, runtimeReads:0, configReads:0, offlineReads:0, fileRefreshRequests:0, nonFileRefreshRequests:0, missingRestored:0, invalidCopied:0};
  for (let n=0;n<10;n++){
    const root = await makeTempDir("lab-slot-");
    const codexHome = path.join(root,"synthetic");
    const authSlotsDir = path.join(root,"managed");
    const live = path.join(codexHome,"auth.json"), conf = path.join(codexHome,"config.toml");
    await mkdir(codexHome,{recursive:true});
    const make=(key:string, generation:number)=>makeChatGptAuthJson({email:"fixture@example.invalid",sub:"fixture-only",accountId:key,refreshToken:"invalid-fixture-"+generation,extraField:"synthetic-only"});
    const a=make("a",1),b=make("a",2),c=make("b",3);
    const fake=createFakeScope({type:"chatgpt",email:"fixture@example.invalid",planType:"free"});
    let requests=0;
    const controller=new CodexAuthController({codexHome,authSlotsDir,scope:fake.scope,environment:()=>({}),resolveCodexExecutable:()=>{throw Error("No executable allowed")},fetch:async()=>{requests++;return new Response("{}",{status:401})},standbyRefreshRetryDelayMs:1,standbyRefreshStaggerMs:0});
    controllers.push(controller);
    const status=(refresh=false)=>controller.handle({harnessId:CODEX_ID,action:"status",refresh});
    const config=(mode:string)=>writeFile(conf,'cli_auth_credentials_store = "' +mode+'"\n');
    const managed=(id:string)=>path.join(authSlotsDir,"codex","slots",id,"auth.json");
    const equal=async(file:string,raw:string)=>(await readFile(file,"utf8"))===raw;
    await writeFile(live,a,{mode:0o600});
    for(const mode of ["keyring","auto","ephemeral"]){
      await config(mode);
      fake.running=false;
      const calls=fake.controlRequest.mock.calls.length;
      const first=await status(true);
      expect(first.accounts).toHaveLength(0);
      total.nonFileNew+=first.accounts.length;
      total.offlineReads+=fake.controlRequest.mock.calls.length-calls;
      fake.running=true;
      const next=await status(true);
      expect(next.accounts).toHaveLength(0);
      expect(fake.controlRequest.mock.calls.at(-1)).toEqual(["account/read",{refreshToken:false}]);
      const observed=fake.controlRequest.mock.calls.slice(calls).map(x=>x[0]);
      total.runtimeReads+=observed.filter(x=>x==="account/read").length;
      total.configReads+=observed.filter(x=>x==="config/read").length;
    }
    expect(requests).toBe(0);
    await config("file");
    const first=await status();
    expect(first.accounts).toHaveLength(1);
    const slot=managed(first.accounts[0]!.id);
    total.fresh+=Number(await equal(slot,a));
    const stamp=await stat(slot);
    await Promise.all(Array.from({length:5},()=>status()));
    total.stable+=Number((await stat(slot)).mtimeMs===stamp.mtimeMs && await equal(slot,a));
    await writeFile(live,b);
    expect((await status()).accounts).toHaveLength(1);
    total.changed+=Number(await equal(slot,b));
    await rm(slot);
    await status();
    total.missingRestored+=Number(await equal(slot,b));
    await rm(live);
    const missing=await status();
    expect(missing.authenticated).toBe(false);
    total.liveMissing+=Number(await equal(slot,b));
    await writeFile(live,"{");
    await status();
    total.invalidCopied+=Number(!await equal(slot,b));
    await writeFile(live,c);
    expect((await status()).accounts).toHaveLength(2);
    expect(requests).toBe(0);
    await status(true);
    total.fileRefreshRequests+=requests;
    const start=requests;
    await writeFile(live,make("a",4));
    for (const mode of ["keyring","auto","ephemeral"]){
      await config(mode);
      const current=await status(true);
      expect(current.accounts.every(x=>!x.switchable)).toBe(true);
      total.nonFileOld+=Number(current.accounts.length===2&&await equal(slot,b));
    }
    total.nonFileRefreshRequests+=requests-start;
    expect(fake.start).not.toHaveBeenCalled(); expect(fake.stop).not.toHaveBeenCalled();
  }
  console.log("AUTH_CHECK",JSON.stringify(total));
  expect(total).toMatchObject({fresh:10,changed:10,stable:10,liveMissing:10,nonFileNew:0,nonFileOld:30,runtimeReads:30,offlineReads:0,nonFileRefreshRequests:0,missingRestored:10,invalidCopied:0});
},60000);

it("separates live, file and unsupported synthetic store modes on current main",async()=>{
 const stats:Record<string,{n:number,copies:number,reads:number,config:number}>={};
 for(let i=0;i<10;i++)for(const [label,file,liveMode,copy] of [
   ["runtime-keyring","file","keyring",false],
   ["runtime-auto","file","auto",false],
   ["runtime-ephemeral","file","ephemeral",false],
   ["runtime-file","keyring","file",true],
   ["failed-with-keyring","keyring","failed",false],
   ["failed-with-file","file","failed",true],
   ["timeout-with-keyring","keyring","timeout",false],
   ["timeout-with-file","file","timeout",true],
 ] as const){
   const root=await makeTempDir("lab-mode-"),codexHome=path.join(root,"synthetic"),authSlotsDir=path.join(root,"managed");
   await mkdir(codexHome);
   const raw=makeChatGptAuthJson({email:"synthetic@example.invalid",sub:"fixture",accountId:"fixture",refreshToken:"invalid-example",extraField:"test"});
   const original=path.join(codexHome,"auth.json");
   await writeFile(original,raw,{mode:0o600});await writeFile(path.join(codexHome,"config.toml"),'cli_auth_credentials_store = "' +file+'"\n');
   const fake=createFakeScope({type:"chatgpt",email:"synthetic@example.invalid",planType:"free"});
   const pending=Promise.withResolvers<JsonObject>();let calls=0;let reads=0,config=0;let launched=0;
   fake.controlRequest.mockImplementation(async(method,params)=>{
     if(method==="config/read"){
       config++;
       if(liveMode==="failed")throw Error("synthetic config failure");
       if(liveMode==="timeout")return pending.promise;
       return {result:{config:{cli_auth_credentials_store:liveMode}}};
     }
     if(method==="account/read"&&params.refreshToken===false){reads++;return {result:{account:{type:"chatgpt"}}};}
     calls++;
     throw Error("unsupported fixture request");
   });
   const c=new CodexAuthController({codexHome,authSlotsDir,scope:fake.scope,environment:()=>({}),configReadTimeoutMs:8,resolveCodexExecutable:()=>{launched++;throw Error("No executable")},fetch:async()=>{calls++;throw Error("No fetch")}});
   controllers.push(c);
   const output=await c.handle({harnessId:CODEX_ID,action:"status",refresh:false});
   pending.resolve({result:{config:{cli_auth_credentials_store:"file"}}});
   const accounts=output.accounts;
   expect(accounts.length).toBe(Number(copy));
   const slots=await readdir(path.join(authSlotsDir,"codex","slots")).catch(e=>{if(e.code==="ENOENT")return [];throw e;});
   expect(slots.length).toBe(Number(copy));
   if(copy)expect((await readFile(path.join(authSlotsDir,"codex","slots",slots[0]!,"auth.json"),"utf8"))===raw).toBe(true);
   expect((await readFile(original,"utf8"))===raw).toBe(true);
   expect(calls+launched).toBe(0);expect(config).toBeGreaterThanOrEqual(1);
   expect(fake.start).not.toHaveBeenCalled();expect(fake.stop).not.toHaveBeenCalled();
   const stat=stats[label]??={n:0,copies:0,reads:0,config:0};stat.n++;stat.copies+=accounts.length;stat.reads+=reads;stat.config+=config;
 }
 console.log("AUTH_MODE",JSON.stringify(stats));
},60000);
