import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {syncBuiltinESMExports} from 'node:module';
import {performance} from 'node:perf_hooks';
assert.ok(process.permission&&!process.permission.has('child')&&!process.permission.has('worker'));
const dir=process.env.HOME,root=path.join(dir,'isolated-root'),rep=+process.argv[2];
assert(Number.isInteger(rep)&&rep>=-1&&rep<12);
const ids=Array.from({length:24},(_,i)=>'sample'+String(i+1).padStart(2,'0'));
await fs.mkdir(root);
await fs.writeFile(path.join(root,'enabled.json'),JSON.stringify({version:1,enabled:[ids[0],ids[1]]}),{flag:'wx'});
for(const id of ids){
 const p=path.join(root,id);await fs.mkdir(p);
 await fs.writeFile(path.join(p,'manifest.json'),JSON.stringify({manifestVersion:1,id,name:'Example '+id,version:'1.0.0',adapterApiVersion:1,entry:'index.mjs'}),{flag:'wx'});
}
const files=[],open=fs.open;
fs.open=async function(p,...a){if(path.relative(root,String(p)).split(path.sep)[0]!=='..')files.push(path.basename(p));return open.call(this,p,...a)};
syncBuiltinESMExports();
const {discoverHarnessPlugins}=await import('./packages/harness-plugin-files/dist/discovery.js');
const {HarnessProbeCache}=await import('./packages/host-runtime/dist/harness-probe-cache.js');
const warn=[],clock=()=>performance.now();
if(rep===-1){
 const tests=[['root',()=>fs.realpath(root)],['list',()=>fs.readdir(root,{withFileTypes:true})],['config',()=>fs.realpath(path.join(root,'enabled.json'))],['file',()=>fs.realpath(path.join(root,ids[0],'manifest.json'))],['meta',()=>fs.stat(path.join(root,'enabled.json'))],['read',async()=>{const h=await open(path.join(root,'enabled.json'),'r');try{await h.stat();await h.readFile()}finally{await h.close()}}]];
 const sample={};
 for(const [k,fn] of tests){try{await fn();sample[k]='ok'}catch(err){sample[k]=/^[A-Z_]+$/.test(err.code)?err.code:'unavailable'}}
 const {readPluginConfiguration,pluginResourcePath}=await import('./packages/harness-plugin-files/dist/plugin-files.js');
 const canonical=await fs.realpath(root);
 sample.canonical=canonical===root;sample.equalCase=canonical.toLowerCase()===root.toLowerCase();
 for(const [label,func] of [['resolved',()=>pluginResourcePath(canonical,'enabled.json')],['full',()=>readPluginConfiguration(canonical)]]){
   try{await func();sample[label]='ok'}catch(err){sample[label]=/^[A-Z_]+$/.test(err.code)?err.code:err.message.includes('escapes')?'outside':err.message.includes('regular')?'kind':'unavailable'}
 }
 console.log('FIXTURE_CHECK '+JSON.stringify(sample));
 files.length=0;
}
const start=clock(),first=await discoverHarnessPlugins([root,root],k=>warn.push(k)),t1=clock();
const check=r=>{
 assert.deepEqual(r.plugins.map(x=>x.manifest.id).sort(),ids);
 assert.deepEqual([...r.enabledIds].sort(),ids.slice(0,2));
 assert.deepEqual(r.plugins.filter(x=>x.enabled).map(x=>x.manifest.id).sort(),ids.slice(0,2));
 assert.equal(warn.length,0)
};
if(rep===-1)console.log('FIXTURE_COUNT '+JSON.stringify({found:first.plugins.length,enabled:first.enabledIds.size,opens:files.length,warnings:warn.length,configuration:warn.filter(k=>k==='invalidConfiguration').length,roots:warn.filter(k=>k==='invalidRoot').length,manifests:warn.filter(k=>k==='invalidManifest').length}));
check(first);
const f=files.slice();files.length=0;
const t2=clock(),second=await discoverHarnessPlugins([root],k=>warn.push(k)),t3=clock();
check(second);
for(const l of [f,files]){assert.equal(l.filter(x=>x==='manifest.json').length,24);assert.equal(l.filter(x=>x==='enabled.json').length,1);assert.equal(l.length,25)}
let at=1200,calls=0;
const cache=new HarnessProbeCache({now:()=>at}),params={harnessId:ids[0],cwd:root};
const fake=async()=>({status:'ready',catalog:{models:[{label:'synthetic-'+(++calls)}]}});
const read=(q=params)=>cache.inspect(q,fake,v=>v.status==='ready'?v:undefined);
const ta=clock(),a=await Promise.all(Array.from({length:32},()=>read())),tb=clock();
assert.equal(calls,1);
assert(a.every(r=>r.catalog.models[0].label==='synthetic-1'));
a[0].catalog.models[0].label='a';
assert.equal(a[1].catalog.models[0].label,'synthetic-1');
const tc=clock();for(let j=0;j<120;j++)assert.equal((await read()).catalog.models[0].label,'synthetic-1');
const td=clock();
assert.equal(calls,1);at+=59999;await read();assert.equal(calls,1);
at++;await read();assert.equal(calls,2);
await read({...params,cwd:dir});assert.equal(calls,3);
cache.invalidateInspect(params.harnessId);
await read();assert.equal(calls,4);
console.log('DISCOVERY_SAMPLE '+JSON.stringify({rep,scanned:first.plugins.length,marked:first.plugins.filter(z=>z.enabled).length,opens:f.length,again:files.length,firstMs:t1-start,repeatMs:t3-t2,simultaneous:32,fanoutMs:tb-ta,lookups:120,hitsMs:td-tc,calls,digest:createHash('sha256').update(JSON.stringify(first.plugins.map(p=>p.manifest))).digest('hex')}));
