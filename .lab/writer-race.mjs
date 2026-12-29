import {spawn} from 'node:child_process';
import {mkdtemp,rm,readFile,readdir,writeFile,access} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const arm=process.argv[2],fixed=arm==='fixed'||arm==='restored';
let lost=0,interleaved=0,tests=0;
for(let i=0;i<10;i++){
 const data=await mkdtemp(join(process.env.HOME,"surface-change-"));
 const seen=name=>access(join(data,name)).then(()=>true,()=>false);
 const wait=async(name)=>{const start=performance.now();while(!await seen(name)){if(performance.now()-start>2100)throw Error("missing "+name);await delay(4)}};
 const child=(role)=>new Promise(resolve=>{
   const p=spawn(process.env.LAB_TEST_EXE,['synthetic_surface_writer','--test-threads=1'],{env:{...process.env,SYNTHETIC_WRITER:role,CODEXHOST_DATA_DIR:data},timeout:6500,windowsHide:true});
   let log='';p.stdout.on('data',x=>log+=x);p.stderr.on('data',x=>log+=x);
   p.on('close',status=>resolve({status,log:log.slice(-950)}));
 });
 try {
   await writeFile(join(data,'launch-preferences-v1.json'),JSON.stringify({version:1,defaultDesktopSurface:'codex-desktop',onboardingCompleted:true}));
   // Delay just one filesystem publish, after the surface writer read the old setting.
   const p1=child('surface');await wait('publishing');
   const p2=child('explicit');await wait('explicit');
   await delay(225);
   if(await seen('explicit-ok'))interleaved++;
   await writeFile(join(data,'release'),'release');
   for(const r of await Promise.all([p1,p2])){assert.equal(r.status,0,r.log);assert.match(r.log,/1 passed; 0 failed/)}
   const current=JSON.parse(await readFile(join(data,"launch-preferences-v1.json"),'utf8'));
   if(current.preserveRunningCodex!==true)lost++;
   assert.equal(current.defaultDesktopSurface,'native-shell');
   assert(!(await readdir(data)).some(f=>f.endsWith('.tmp')||f.endsWith('.lock')));
   tests++;
 } finally {await rm(data,{recursive:true,force:true})}
}
console.log('PREF_RACE',arm,JSON.stringify({tests,lost,interleaved}));
assert.equal(interleaved,fixed?0:10);assert.equal(lost,fixed?0:10);
