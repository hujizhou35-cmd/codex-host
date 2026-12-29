// Offline lifecycle checks on synthetic directories and a local status callback.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import os from 'node:os'
import path from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
const [task,index,branch]=process.argv.slice(2), rep=Number(index),arm=Number(branch),seed=49235+rep
assert(Number.isInteger(rep)&&rep>=-1&&rep<12&&[0,1].includes(arm))
assert(!process.permission.has('child')&&!process.permission.has('fs.write'))
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const bench=async fn=>{
 const before=process.memoryUsage(),startCPU=process.cpuUsage(),start=performance.now()
 const result=await fn()
 const ms=performance.now()-start,used=process.cpuUsage(startCPU),m=process.memoryUsage()
 return {result,metrics:{ms,user:used.user,system:used.system,rss:m.rss,beforeRss:before.rss,heap:m.heapUsed,heapDelta:m.heapUsed-before.heapUsed}}
}
const tests={
 async poll(){
  const {createRendererUpdateStatusPoll}=await import('./poll.mts')
  const {RendererSettingsPageScope}=await import('./scope.mts')
  const page=new RendererSettingsPageScope(),out=[],timers=new Set(),calls=[]
  let stale=0,unavailable=0,reconnect=0
  const win={setTimeout(f,ms){const t=setTimeout(()=>{timers.delete(t);f()},ms);timers.add(t);return t},clearTimeout(t){clearTimeout(t);timers.delete(t)}}
  const poll=createRendererUpdateStatusPoll({signal:page.signal,runLatest:page.runLatest.bind(page),content:{ownerDocument:{defaultView:win}}},{status(s){out.push(s.phase)},unavailable(){unavailable++},reconnecting(){reconnect++}})
  const earlier={phase:'succeeded',version:String(seed),updatedAt:seed}
  const start=performance.now()
  const read=async()=>{calls.push(performance.now()-start);switch(calls.length){
    case 1:return {status:earlier}
    case 2:throw new Error('synthetic restart')
    case 3:return {status:{phase:'installing',version:String(seed),updatedAt:seed+1}}
    case 4:return {status:{phase:'succeeded',version:String(seed),updatedAt:seed+2}}
    default:stale++;return {status:earlier}
  }}
  const a=await bench(async()=>{
    if(arm)poll.start(read,earlier)
    await sleep(3950)
    for(let i=0;arm&&i<50&&out.length<2;i++)await sleep(100)
    return [calls.length,out,reconnect,unavailable,timers.size]
  })
  assert.deepEqual(a.result,arm?[4,['installing','succeeded'],1,0,0]:[0,[],0,0,0])
  assert.equal(stale,0)
  for(let i=0;i<calls.length;i++)assert(calls[i]-(i?calls[i-1]:0)>=725)
  poll.start(read);poll.stop();assert.equal(timers.size,0)
  poll.start(read);poll.dispose();page.dispose();assert.equal(timers.size,0)
  await sleep(820);assert.equal(calls.length,arm?4:0)
  return {metrics:a.metrics,work:1,guard:3,output:digest([seed,a.result]),calls,reconnect,out}
 },
 async paths(){
  const {WorkspaceFileSearch,DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES}=await import('./paths.mts')
  const root=path.resolve('samples'),cfg={maxEntries:4096,maxResults:20,excludedDirectories:DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES}
  const create=()=>new WorkspaceFileSearch(root,cfg)
  const signal=new AbortController().signal
  const prep=await bench(async()=>{
    const store=create(),q=await store.list('file0000.txt',signal)
    assert.equal(q[0]?.path,'block00/file0000.txt')
    return store
  })
  if(arm===0)prep.result.dispose()
  const {metrics,result}=await bench(async()=>{
    const records=[]
    for(let j=0;j<16;j++){
      const n=(seed*7+j*61)%1024,term='file'+String(n).padStart(4,'0')+'.txt'
      const s=arm?prep.result:create(),r=await s.list(term,signal)
      const file='block'+String(Math.floor(n/32)).padStart(2,'0')+'/'+term
      assert.equal(r[0]?.path,file);assert.equal(r[0]?.kind,'file')
      assert(!r.some(x=>x.path.includes('node_modules')))
      records.push(r.map(x=>[x.path,x.kind]))
      if(!arm)s.dispose()
    }
    return records
  })
  const guard=arm?prep.result:create()
  const denied=new AbortController();denied.abort()
  await assert.rejects(guard.list('file',denied.signal))
  assert.deepEqual(await guard.list('secret-sentinel.txt',signal),[])
  guard.invalidate();guard.dispose()
  assert.deepEqual(await guard.list('file0000.txt',signal),[])
  return {metrics,first:prep.metrics,work:result.length,guard:3,output:digest(result),files:1024}
 },
 async folders(){
  const {discoverProjects}=await import('./folders.mts')
  const root=path.resolve(arm?'many':'few'),n=arm?256:32
  const {metrics,result}=await bench(()=>discoverProjects([root,root],{}))
  assert.deepEqual(result.projects,[]);assert.deepEqual(result.unavailableRoots,[])
  assert.equal(result.truncated,false)
  const bad=await discoverProjects([path.join(root,'absent-'+seed)],{})
  assert.equal(bad.unavailableRoots.length,1);assert.equal(bad.projects.length,0)
  return {metrics,work:n,guard:4,output:digest([seed,result.projects,result.truncated]),n}
 }
}
assert(Object.hasOwn(tests,task))
const record=await tests[task]()
console.log('CHECK_ROW '+JSON.stringify({ok:true,task,rep,arm,seed,cpu:os.cpus()[0].model,memory:os.totalmem(),os:os.platform(),pid:process.pid,...record}))
