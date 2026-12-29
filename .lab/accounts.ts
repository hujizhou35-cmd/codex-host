
// Extends only the upstream synthetic test helpers extracted in the temporary runner directory.
it("measures synthetic status and managed-copy boundaries without authenticating", async () => {
  const total = {fresh:0, changed:0, stable:0, liveMissing:0, nonFileNew:0, nonFileOld:0, runtimeReads:0, offlineReads:0, fileRefreshRequests:0, nonFileRefreshRequests:0, missingRestored:0, invalidCopied:0};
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
      total.runtimeReads+=fake.controlRequest.mock.calls.length-calls;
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
