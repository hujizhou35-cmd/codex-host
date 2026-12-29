import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const size=+process.argv[2],repeats=12,periods=+process.argv[3],interval=20000;
const stamp=process.argv[4];
const sha=b=>createHash('sha256').update(b).digest('hex');
assert([500,1500].includes(size));
assert(periods===0||(size===1500&&process.platform==='win32'&&periods===360));
if(process.platform==='linux'){
 assert(process.getuid()>0);
 assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trim().split('\n').slice(2).map(l=>l.trim().split(':')[0]),['lo']);
 assert.equal(fs.readFileSync('/proc/net/route','utf8').trim().split('\n').length,1);
}
const art=fs.readFileSync('check-rows.js'),dest=process.env.CHECK_FILE,route='http://127.0.0.1:39129/fixture';
const send=(kind,data)=>{
 const row=JSON.stringify(data);
 fs.appendFileSync(dest,JSON.stringify({kind,data})+'\n');
 console.log(kind+' '+row);
};
const sum=x=>x.reduce((a,b)=>a+b,0),Clock=()=>new Date().toISOString();
let step='init',browser,crashed=0,invalid=0,expected=0,trial=-1;
const check=async()=>{
 let boot,ctx,tab,browserPid,docStamp,worker,cdp,blocked=0,errors=0;
 function ok(){assert.equal(errors+crashed+invalid+blocked,0)}
 async function loadClient(){
   step='launch';
   browser=await chromium.launch({executablePath:process.env.LOCAL_CHROME,chromiumSandbox:true,headless:true,timeout:25000,
     args:['--disable-background-networking','--disable-component-update','--no-first-run','--disable-extensions','--disable-default-apps']});
   ctx=await browser.newContext({permissions:[],serviceWorkers:'block',viewport:{width:1000,height:800}});
   let docs=0;
   await ctx.route('**/*',r=>{
      const q=r.request();
      if(q.url()===route&&q.resourceType()==='document'&&q.method()==='GET'&&++docs===1)
       return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Row check</title><link rel=icon href="data:,"><input id="scratch" value="untouched"><main id=panel></main>'});
      blocked++;
      return r.abort();
   });
   step='open';
   tab=await ctx.newPage();
   tab.on('crash',()=>crashed++);tab.on('pageerror',()=>errors++);
   worker=await browser.newBrowserCDPSession();
   cdp=await ctx.newCDPSession(tab);
   await cdp.send('Performance.enable');
   const info=await worker.send('SystemInfo.getProcessInfo');
   browserPid=info.processInfo.find(t=>t.type==='browser').id;
   await tab.goto(route,{timeout:10000});
   assert.equal(docs,1);
   step='script';
   await tab.addScriptTag({content:art.toString('utf8')});
   assert.equal(await tab.evaluate(()=>typeof window.inspectScene),'function');
   docStamp=await tab.evaluate(()=>performance.timeOrigin);
   boot=Clock();ok();
 }
 async function memory(){
   const data=await cdp.send('Performance.getMetrics'),names=['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','JSEventListeners','LayoutCount','RecalcStyleCount','TaskDuration','ScriptDuration','Frames'];
   let stats=Object.fromEntries(data.metrics.filter(t=>names.includes(t.name)).map(t=>[t.name,t.value]));
   const info=await worker.send('SystemInfo.getProcessInfo');
   assert(info.processInfo.find(q=>q.type==='browser'&&q.id===browserPid));
   assert(stats.JSHeapUsedSize>0);
   return {pid:browserPid,docStamp,boot,procs:info.processInfo.length,...stats}
 }
 async function move(seed,views,jumps,seq){
   step='navigate';
   const row=await tab.evaluate(q=>window.inspectScene(q),{n:size,seed,views,jumps});
   assert.equal(row.counter,seq);assert.equal(row.seed,seed);assert.equal(row.source,docStamp);
   assert.equal(row.event.length,views);assert.equal(row.all,views*jumps);assert.equal(row.n,size);
   assert.equal(row.gaps,sum(row.event.flatMap(x=>x.blank)));
   assert(row.event.every((x,i)=>x.name==='channel-'+((seed+i)%5)&&x.values.length===jumps&&x.values.every(k=>k>0&&Number.isFinite(k))));
   assert.equal(row.frameCount,sum(row.event.flatMap(x=>x.steps)));assert(row.max>0&&row.max<=80);
   ok();return row;
 }
 async function finish(){
   step='unmount';
   assert.equal(await tab.evaluate(()=>window.endScene()),true);
   ok();await ctx.close();await browser.close();browser=null;
 }
 send('VIEW_ENV',{n:size,repeats,periods,interval,os:os.release(),platform:process.platform,cpu:os.cpus()[0].model,memory:os.totalmem(),hostBoot:stamp,driver:process.pid,artifact:sha(art)});
 for(trial=-1;trial<repeats;trial++){
   await loadClient();
   const complete=await move(17704+trial,5,6,1);
   const row={rep:trial,version:browser.version(),...complete,stats:await memory()};
   await finish();send('VIEW_SAMPLE',row);
   if(trial>=0)expected+=row.all;
 }
 assert.equal(expected,360);
 if(periods){
   trial=-2;
   await loadClient();
   await move(17899,5,6,1);
   const zero=performance.now(),utc=Date.now(),age=os.uptime();
   let count=0,waiting=0,empty=0,slowest=0;
   const started={n:size,version:browser.version(),utc,age,hostBoot:stamp,driver:process.pid,stats:await memory()};send('VIEW_BEGIN',started);
   for(let j=1;j<=periods;j++){
      step='cadence';
      await wait(Math.max(0,zero+interval*j-performance.now()));
      const offset=performance.now()-zero;
      assert(offset>=interval*j-5&&offset<=interval*j+9000);
      const out=await move(18100+j,2,6,j+1);
      const live=performance.now()-zero,wall=Date.now()-utc;
      const st=await memory(),peak=Math.max(...out.event.flatMap(q=>q.values));
      assert(Math.abs(live-wall)<4500&&Math.abs((os.uptime()-age)*1000-live)<6500);
      count+=out.all;waiting+=out.frameCount;empty+=out.gaps;slowest=Math.max(slowest,peak);
      send('VIEW_STEP',{j,count,waiting,empty,elapsed:live,offset,wall,utc:Clock(),uptime:os.uptime(),driver:process.pid,stats:st,peak,slowest,max:out.max,openMs:out.event.map(q=>q.latency),frameMs:out.event.flatMap(q=>q.values),blankByJump:out.event.flatMap(q=>q.blank)});
   }
   assert.equal(count,periods*12);
   assert(performance.now()-zero>=periods*interval&&Date.now()-utc>=periods*interval-1);
   await finish();send('VIEW_END',{count,periods,utc:Clock(),elapsed:performance.now()-zero,empty,waiting,slowest});
 }
 send('VIEW_OK',{repeats,n:size,expected,crashed,invalid,blocked,errors,periods});
};
try{await check()}catch(err){
 const message=String(err.message);
 send('VIEW_FAIL',{step,trial,crashed,invalid,digest:sha(message),kinds:['namespace','sandbox','Permission denied','Timeout','timed out','ORDER','SIZE','FIRST','RANGE','CALL','MISS_0','MISS_1','MISS_2','MISS_3','MISS_4','MISS_5','DRAFT','not a function','undefined','is not defined','Cannot read','Unexpected','strictly equal','ERR_','AssertionError'].filter(t=>message.includes(t))});
 process.exitCode=1
}finally{await browser?.close()}
