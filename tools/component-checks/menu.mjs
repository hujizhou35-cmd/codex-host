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
assert.equal(size,1);
assert.equal(periods,0);
if(process.platform==='linux'){
 assert(process.getuid()>0);
 assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trim().split('\n').slice(2).map(l=>l.trim().split(':')[0]),['lo']);
 assert.equal(fs.readFileSync('/proc/net/route','utf8').trim().split('\n').length,1);
}
let active=0;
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
       return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Local option check</title><link rel=icon href="data:,"><style>body{margin:0;background:white}#scratch{display:block;height:32px;box-sizing:border-box}#panel{position:fixed;left:440px;bottom:68px;width:350px}</style><input id="scratch" value="untouched"><main id=panel></main>'});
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
   const css=fs.readFileSync('check-rows.css','utf8');assert(css.length>10&&!/url\(\s*['"]?https?:|@import\s/i.test(css));
   await tab.addStyleTag({content:css});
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
 async function finish(){
   step='unmount';
   assert.equal(await tab.evaluate(()=>window.endScene()),true);
   ok();await ctx.close();await browser.close();browser=null;
 }
 send('VIEW_ENV',{sizes:[8,128],repeats,periods,os:os.release(),platform:process.platform,cpu:os.cpus()[0].model,memory:os.totalmem(),hostBoot:stamp,driver:process.pid,artifact:sha(art),css:sha(fs.readFileSync("check-rows.css"))});
 for(trial=-1;trial<repeats;trial++){
   const order=trial%2===0?[0,1]:[1,0];
   for(const index of order){
     active=index;
     step='initial';
     await loadClient();
     const zero=await memory();
     const n=index===0?8:128,seed=87312+trial,rank=1+(seed%8);
     step='mount';
     const init=await tab.evaluate(p=>window.inspectScene(p),{n,rank});
     assert.equal(init.source,docStamp);assert(init.unlocked.ms>0);ok();
     const ready=await memory();
     tab.setDefaultTimeout(4500);
     step='expand';await tab.locator('#panel button[aria-haspopup="menu"]').click();
     const expanded=await tab.evaluate(()=>window.expanded());assert.equal(expanded.count,n);ok();
     const shown=await memory();
     step='type';await tab.locator('input[role="searchbox"]').fill(init.query);
     const filter=await tab.evaluate(()=>window.filtered());
     step='submit';await tab.locator('button[role="menuitemradio"][title][id*="-model-"]').click();
     const done=await tab.evaluate(()=>window.chosen());
     assert.equal(done.title,init.query);assert.equal(done.calls,1);assert.equal(done.loads,0);
     assert([expanded.open,filter,done.choose,done.clean].every(v=>Number.isFinite(v.ms)&&v.ms>0));
     const stats=await memory();
     const row={rep:trial,condition:index,seed,rank,n,version:browser.version(),init,expanded,filter,done,zero,ready,shown,stats};
     await finish();send('VIEW_SAMPLE',row);
     if(trial>=0)expected++;
   }
 }
 assert.equal(expected,24);
 send('VIEW_OK',{repeats,sizes:[8,128],expected,crashed,invalid,blocked,errors,periods});
};
try{await check()}catch(err){
 const message=String(err.message);
 send('VIEW_FAIL',{step,active,trial,crashed,invalid,digest:sha(message),kinds:['namespace','sandbox','Permission denied','Timeout','timed out','ORDER','SIZE','FIRST','RANGE','CALL','MISS_0','MISS_1','MISS_2','MISS_3','MISS_4','MISS_5','MOUNT','LOCK','UNLOCK','MENU','FILTER','APPLY','MISMATCH','DISMISS','GEOMETRY','COVERAGE','MOTION','SETTLE','DRAFT','WIDTH','HEIGHT','not a function','undefined','is not defined','Cannot read','Unexpected','strictly equal','ERR_','AssertionError'].filter(t=>message.includes(t))});
 process.exitCode=1
}finally{await browser?.close()}
