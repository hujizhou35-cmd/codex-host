import { readFileSync as read, writeFileSync as write, appendFileSync as add } from "node:fs";
const h="packages/host-runtime/test/";
const r="packages/renderer-extension/test/";
const bind=r+"renderer-binding-probe.test.ts";
const anchor="    const skeletonLoadingWithOwner = (";
const binding = read(bind,"utf8");
if(binding.split(anchor).length!==2)throw Error("unexpected binding fixture");
write(bind,binding.replace(anchor,`
    {
      const sibling = new FakeElement();
      for(const [k,v] of replacement.attributes)sibling.setAttribute(k,v);
      const siblingRoot = {...noNativeRequest,querySelectorAll:(s:string)=>s.includes('data-composer-navigation-target="reasoning"')?[sibling]:[]} as unknown as Element;
      sibling.closest=(s:string)=>s===CODEX_COMPOSER_SELECTOR?siblingRoot:null;
      const neighbor = {...control,composer:siblingRoot,composerId:"second-composer",nativeModelControl:null,modelPicker:{...control.modelPicker,trigger:new FakeElement()}} as unknown as ComposerAgentControl;
      sibling.setAttribute("aria-hidden","false");
      live=[replacement];
      for(let i=0;i<10;i++){
        reconcileComposerNativeControls(control,false,false);
        reconcileComposerNativeControls(neighbor,false,false);
        expect([replacement.hidden,sibling.hidden]).toEqual([false,false]);
        reconcileComposerNativeControls(control,true,true);
        expect([replacement.hidden,sibling.hidden]).toEqual([true,false]);
        reconcileComposerNativeControls(neighbor,true,true);
        live=[retry];
        reconcileComposerNativeControls(control,true,true);
        expect([replacement.hidden,retry.hidden,sibling.hidden]).toEqual([false,true,true]);
        reconcileComposerNativeControls(control,false,false);
        expect([retry.hidden,sibling.hidden]).toEqual([false,true]);
        expect(retry.getAttribute("aria-hidden")).toBeNull();
        reconcileComposerNativeControls(neighbor,false,false);
        expect(sibling.getAttribute("aria-hidden")).toBe("false");
        live=[replacement];
      }
      live=[];
      reconcileComposerNativeControls(control,false,false);
      sibling.hidden=true;
      sibling.setAttribute("aria-hidden","true");
      const hidden={...neighbor,nativeModelControl:null};
      reconcileComposerNativeControls(hidden,true,true);
      reconcileComposerNativeControls(hidden,false,false);
      expect(sibling.hidden).toBe(true);
      expect(sibling.getAttribute("aria-hidden")).toBe("true");
      console.log("NATIVE two independent composers; button replacement, original hidden and aria retained for 10 rounds");
    }

`+anchor));
const catalog=r+"renderer-binding-probe-host-catalog.test.ts";
const fixture=read(catalog,"utf8");
const begin=fixture.indexOf('  it("lab: rebinds native controls when an external refresh arrives late"');
const end=fixture.indexOf('  it("discards a model refresh that finishes after switching Harnesses"',begin);
if(begin<0||end<0)throw Error("missing delayed response test");
let failure=fixture.slice(begin,end).replace("arrives late","rejects late")
 .replace('pending.resolve(readyInspection("stale-claude-model"));','pending.reject(new Error("synthetic inspection failure"));')
 .replace('await pending.promise;', 'await pending.promise.catch(()=>{});')
 .replace("after delayed model refresh","after failed late model refresh");
write(catalog,fixture.slice(0,begin)+failure+fixture.slice(begin));
add(h+"shared-thread-bridge-list.test.ts",`
it("lab: ignores superseded walks, retries failures and isolates project and peer",async()=>{
  let stamped=0,queries=0;
  for(let i=0;i<10;i++){
    const shared=fakePeer(450), independent=fakePeer(450);
    const original=shared.peer.request.bind(shared.peer);
    const stale=Promise.withResolvers<void>(), entered=Promise.withResolvers<void>();
    let slow=true;
    shared.peer.request=async(method,params)=>{
      const tag=slow?"v1":"v2";
      const page=await original(method,params);
      if(method!=="thread/list")return page;
      if(slow && params.cursor===null){entered.resolve();await stale.promise;}
      if(!page.result)return page;
      return {result:{...page.result,data:(page.result.data as any[]).map(x=>({...x,version:tag,project:params.cwd}))}};
    };
    const a=bridgeFor(shared.peer),b=bridgeFor(independent.peer);
    const p={...query,cwd:"/synthetic/first"};
    try{
      const previous=Array.from({length:5},()=>a.list(p));
      await entered.promise;
      const side=await b.list(p);
      expect(side).toHaveLength(450);expect(side[0]?.version).toBeUndefined();
      slow=false;
      shared.notify({method:"thread/name/updated",params:{}});
      const fresh=await Promise.all(Array.from({length:5},(_,n)=>a.list({...p,limit:n+1})));
      for(const v of fresh){
        expect(v).toHaveLength(450);
        expect(v.every((row,n)=>row.id==="shared-"+n && row.version==="v2" && row.project===p.cwd)).toBe(true);
      }
      expect(shared.listCalls).toHaveLength(4);
      stale.resolve();
      await Promise.all(previous);
      expect(shared.listCalls).toHaveLength(6);
      const after=await a.list(p);
      expect(after[0]?.version).toBe("v2");
      expect(shared.listCalls).toHaveLength(6);
      const other=await a.list({...p,cwd:"/synthetic/second"});
      expect(other[0]?.project).toBe("/synthetic/second");
      expect(shared.listCalls).toHaveLength(9);
      shared.notify({method:"thread/started",params:{}});
      shared.failNext(true);
      const bad=await Promise.all(Array.from({length:5},()=>a.list(p)));
      expect(bad.every(rows=>rows.length===0)).toBe(true);
      shared.failNext(false);
      expect(await a.list(p)).toHaveLength(450);
      expect(shared.listCalls).toHaveLength(13);
      stamped+=fresh.reduce((n,v)=>n+v.length,0);queries+=shared.listCalls.length;
    }finally{stale.resolve();a.close();b.close()}
  }
  console.log("CATALOG versioned current rows",stamped,"requests including changes, error and retry",queries);
});
`);
add(h+"update-recovery-runner.test.ts",`
it("lab: a second recovery never consumes the same update twice",async()=>{
  for(const mode of ["current","stale","disabled"]){
    const seen:string[]=[];
    for(let i=0;i<10;i++){
      const root=await makeTempDir();
      await writeUpdateRecoveryManifest(root,makeManifest({
        autoResume:mode!=="disabled",
        threads:[makeThread("current"),makeThread("pending-approval",{wasWaitingForInteraction:true})]
      }));
      const instance=()=>new UpdateRecoveryRunner({dataDirectory:root,now:()=>1_000_000+(mode==="stale"?UPDATE_RECOVERY_STALE_MANIFEST_MS+1:1000),resumeThread:async(thread)=>{seen.push(thread.threadId);return {status:"resumed"};}});
      const first=instance();const firstState=await first.start();await first.whenIdle();
      expect(firstState.manualThreadIds.has("pending-approval")).toBe(true);
      const again=instance();const other=await again.start();await again.whenIdle();
      expect(other.manifest).toBeNull();
      expect([...other.autoResumingThreadIds]).toEqual([]);
    }
    expect(seen).toEqual(mode==="current"?Array(10).fill("current"):[]);
    console.log("MANIFEST",mode,"10 pairs, simulated resumptions",seen.length,"approval tasks",seen.filter(x=>x==="pending-approval").length);
  }
});
`);
