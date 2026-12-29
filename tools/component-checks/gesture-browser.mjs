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
let active=0;
const art=[fs.readFileSync('check-rows.js'),fs.readFileSync('reference-rows.js')],dest=process.env.CHECK_FILE,route='http://127.0.0.1:39129/fixture';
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
   await tab.addScriptTag({content:art[active].toString('utf8')});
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
 send('VIEW_ENV',{n:size,repeats,periods,interval,os:os.release(),platform:process.platform,cpu:os.cpus()[0].model,memory:os.totalmem(),hostBoot:stamp,driver:process.pid,artifact:art.map(sha)});
 for(trial=-1;trial<repeats;trial++){
   const order=trial%2===0?[0,1]:[1,0];
   for(const index of order){
     active=index;
     step='initial';
     await loadClient();
     const zero=await memory();
     const complete=await move(19796+trial,5,6,1);
     const stats=await memory();
     assert(complete.event.every(x=>x.gesture.length===6&&x.gesture.every(g=>g.done===6&&g.motionMs>0)));
     const row={rep:trial,revision:index,version:browser.version(),...complete,zero,stats};
     await finish();send('VIEW_SAMPLE',row);
     if(trial>=0)expected+=row.all;
   }
 }
 assert.equal(expected,720);
 send('VIEW_OK',{repeats,n:size,expected,crashed,invalid,blocked,errors,periods});
};
try{await check()}catch(err){
 const message=String(err.message);
 send('VIEW_FAIL',{step,active,trial,crashed,invalid,digest:sha(message),kinds:['namespace','sandbox','Permission denied','Timeout','timed out','ORDER','SIZE','FIRST','RANGE','CALL','MISS_0','MISS_1','MISS_2','MISS_3','MISS_4','MISS_5','MOTION','SETTLE','DRAFT','WIDTH','HEIGHT','not a function','undefined','is not defined','Cannot read','Unexpected','strictly equal','ERR_','AssertionError'].filter(t=>message.includes(t))});
 process.exitCode=1
}finally{await browser?.close()}
