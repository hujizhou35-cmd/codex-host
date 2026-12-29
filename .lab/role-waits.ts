// Offline fixture, no third-party CLI. The synthetic process only prints one controlled response.
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {expect,it} from "vitest";
import {HARNESS_PREFERENCES_PATCH_METHOD,ROLES_LIST_METHOD,harnessIdSchema} from "@codexhost/shared-contracts";
import {FakeHarnessAdapter} from "@codexhost/harness-adapter/testing";
import {createFixture,stopFixture} from "./app-server-host-fixture.js";
const npmChild=promisify(execFile);
const arm=process.env.ARM;const fixed=arm==='fixed'||arm==='restored';
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const unavailable={status:"notInstalled",error:{code:"notInstalled",message:"Fixture unavailable",retryable:false}} as const;
const ids=['pi','antigravity','claude-code','gemini','opencode'] as const;
function report(samples:number[]){
 const sorted=samples.slice().sort((a,b)=>a-b);
 return Object.fromEntries([["mean",samples.reduce((a,v)=>a+v,0)/samples.length],...([.5,.95,.99] as const).map(q=>["p"+q*100,sorted[Math.ceil(q*sorted.length)-1]])].map(([k,v])=>[k,Number(Number(v).toFixed(2))]));
}
it("checks unavailable preferences and waiting boundaries in Role initialization",async()=>{
 for(const mode of ['late','miss','throw','allMissing','preferred','registration','native','firstReady','lateThrow']){
  let extra=0,returned=0,expectedWait=0,children=0,probes=0,followers=0,totals=[],stalls=0;
  for(let i=0;i<10;i++){
    const n=3+i%3;
    const gate=Promise.withResolvers<void>(),reached=Promise.withResolvers<void>();
    const adapters=ids.slice(0,n).map(id=>new FakeHarnessAdapter(harnessIdSchema.parse(id)));
    let checks=adapters.map(()=>0);
    const isPreferred=!["firstReady","registration","lateThrow"].includes(mode);
    const blocked=mode==="late"||mode==="lateThrow"||mode==="registration"||mode==="firstReady";
    const slowIndex=mode==="registration"?0:n-1;
    const expected=mode==="native"||mode==="allMissing"?"codex":(mode==="preferred"||!isPreferred)?"pi":"antigravity";
    adapters.forEach((a,j)=>{
     const native=a.inspect.bind(a);
     a.inspect=async input=>{
       expect(input?.purpose).toBe("availability");
       checks[j]++;probes++;
       if (blocked&&j===slowIndex){
         reached.resolve();await gate.promise;
         if(mode==='lateThrow')throw Error("late adapter exit");
       }
       if(j===0&&mode==='miss'){
         const {stdout}=await npmChild(process.execPath,["-e","process.stdout.write('notInstalled')"],{timeout:5000});
         expect(stdout).toBe("notInstalled");children++;
       }
       if(j===0&&mode==='throw')throw Error("simulated unavailable");
       if((j===0&&isPreferred&&mode!=="preferred")||mode==="allMissing")return unavailable;
       return native(input);
     };
    });
    const f=createFixture({externalAdapters:new Map(adapters.map((a,j)=>[ids[j],a]))});
    try{
      await f.ready;
      if(isPreferred){
       const r=await f.host.handleClientRequest(HARNESS_PREFERENCES_PATCH_METHOD,{scope:'external',operations:[{kind:"newThread",lastHarness:mode==="native"?"codex":"pi"}]});
       expect(r.error).toBeUndefined();
      }
      const start=performance.now();
      let finished=0;
      const read=async()=>{
        const res=await f.host.handleClientRequest(ROLES_LIST_METHOD,{});
        expect(res.error).toBeUndefined();
        const roles=(res.result as {roles:Array<{harnessId:string;slug:string}>}).roles;
        expect(roles.length).toBe(5);expect(roles.every(r=>r.harnessId===expected)).toBe(true);finished++;followers++;
      };
      const batch=Promise.all(Array.from({length:n},read));
      let done=0;
      if(blocked){
        await reached.promise;
        const unblocked=batch.then(()=>true);
        const ready=await Promise.race([unblocked,sleep(350).then(()=>false)]);
        done=finished;
        if(ready) returned++;
        else stalls++;
        gate.resolve();
      }
      await batch;totals.push(performance.now()-start);
      expect(finished).toBe(n);
      if(blocked){
        const early=fixed&&mode!=='registration';
        expect(done).toBe(early?n:0);
        if(mode==='registration'&&done===0)expectedWait++;
      }
      const snapshot=checks.join();
      await Promise.all(Array.from({length:5},read));
      expect(checks.join()).toBe(snapshot);
      expect(adapters.every(a=>!a.sessions.length)).toBe(true);
      const preferMiss=isPreferred&&mode!=='preferred'&&mode!=='native';
      expect(checks[0]).toBe(mode==='native'?0:preferMiss&&!fixed?2:1);
      for(let j=1;j<n;j++)expect(checks[j]).toBe(mode==='native'||mode==='preferred'?0:1);
      extra+=Math.max(0,checks[0]-1);
    }finally{gate.resolve();await stopFixture(f)}
  }
  console.log("ROLE_OBS",arm,mode,JSON.stringify({rounds:totals.length,extra,returned,stalls,expectedWait,followers,probes,children,ms:report(totals)}));
 }
},120000);
