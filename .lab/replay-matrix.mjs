import {strict as a} from 'node:assert';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
const [arm,n]=process.argv.slice(2);
const phases=process.argv.slice(4);
let failed=0;
for(const phase of phases){
 let rows=[];
 for(let i=0;i<Number(n);i++){
  const root=await mkdtemp(join(process.env.HOME,'synthetic-interrupt-'));
  const call=mode=>{
    const p=spawnSync(process.execPath,[".lab/queued-replay.mjs",root,phase,mode],{encoding:"utf-8",timeout:15000});
    if(p.status!==(mode==='recover'?0:77))throw Error(JSON.stringify({mode,status:p.status,cause:p.error?.message,err:p.stderr?.slice(-940),out:p.stdout?.slice(-250)}));
    return p.stdout;
  };
  try{
    call('produce');
    const first=JSON.parse(await readFile(join(root,'fixture.json'),'utf8'));
    const next=JSON.parse(call('recover').split('OBSERVED ')[1].split('\n')[0]);
    a.equal(next.once,first.attempted);a.equal(next.unrelated,first.auto?1:0);
    a.equal(next.other,0);
    rows.push({...first,...next,guard:first.blocked,duplicate:next.once>0&&next.retry>0});
  }catch(e){console.error('REPLAY_FAIL',phase,i,String(e).slice(-1300));failed++;break}
  finally{await rm(root,{recursive:true,force:true})}
 }
 let keys=['called','ok','flushed','pending','eligible','scheduled','guard','once','retry','duplicate','unrelated','remains','blocked'];
 console.log('QUEUED_REPLAY',arm,phase,JSON.stringify({runs:rows.length,paused:rows[0]?.paused,err:rows[0]?.err,...Object.fromEntries(keys.map(k=>[k,rows.reduce((s,r)=>s+Number(r[k]),0)]))}));
}
if(failed)process.exitCode=1;
