// Scope: real production handoff packer on fully decoded histories.
// Acquisition, wire decoding and output validation are outside both measurements.
import {buildThreadHandoffPackage,cutEndUtf8,MAX_HANDOFF_BYTES} from "../packages/host-runtime/dist/thread-handoff.js";
import {dist,round,envInfo,self} from "./bench-support.mjs";
import {writeFileSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import path from "node:path";
const arm=process.argv[2]||"original";
envInfo();
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
function tailOracle(s,limit){
 let v=[],t=0;
 for(const ch of Array.from(s).reverse()){
   const size=Buffer.byteLength(ch);
   if(t+size>limit)break;
   v.push(ch);t+=size;
 }
 return v.reverse().join("");
}
let checked=0;
const chars=["x","0","\r\n","é","α","文","👍","️","🧩","\ud83d","\udc00","\ud800","\udfff","\u0301","\0"];
let seed=94758;
for(let j=0;j<1200;j++){
  const s=Array.from({length:j%71},()=>chars[(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%chars.length]).join("");
  const n=Buffer.byteLength(s);
  for(const limit of new Set([-2,0,1,2,3,4,5,6,7,10,j%150,n-1,n,n+1,Math.floor(n/2),n/2])){
    const r=cutEndUtf8(s,limit);
    assert.equal(r.text,tailOracle(s,limit));
    assert.equal(r.truncated,s.length>0&&n>limit);
    checked++;
  }
}
console.log("SUFFIX_ORACLE",arm,checked);
const output={};
const specs=[
 ["short",24,0,1,1,150,65],["below",4900,1,1,1,60,50],["at",5000,0,1,1,80,50],
 ["over",5001,0,1,1,12,50],["code16",16384,0,1,1,8,60],
 ["prose64",65536,1,1,1,4,60],["mixed128",131072,2,1,1,2,60],
 ["log256",262144,0,1,1,1,60],["mixed1M",1048576,2,1,1,1,40],
 ["longAscii",1048576,0,1,1,1,40],["longCJK",1048576,1,1,1,1,40],
 ["manySmall",180,2,80,1,7,40],["manyTurns",16384,2,64,1,2,36],
 ["batch3",131072,2,4,3,1,30],["batch4",131072,2,4,4,1,30],["batch5",131072,2,4,5,1,30],
 ["oneLarge",1048576,0,5,5,1,30]
];
function dataset([name,size,pattern,count,width]){
  const values=[];
  for(let j=0;j<width;j++){
    const turns=[];
    const block=["function main() { return readRows(1234567890); }\n", "机器学习与代码测试，进度报告。\n","📚 Review and repeat 测试 ✨\n  async run();\n"][pattern];
    for(let t=1;t<=count;t++){
      const marker="marker-"+j+"-"+t;
      const len=name==="oneLarge"&&(j!==0||t!==count)?160:size;
      const candidate=block.repeat(Math.ceil(len/block.length)).slice(0,len-marker.length).toWellFormed()+marker;
      const text=Buffer.from(candidate).toString();
      const items=[{id:"u"+t,type:"userMessage",content:[{type:"text",text:"Task "+j+" turn "+t+" — inspect the history of this project"}]}];
      if(count>1)items.push({id:"tool-"+t,type:"commandExecution",command:"read synthetic input",status:"completed",exitCode:0});
      items.push({id:"a"+t,type:"agentMessage",phase:"final",text});
      turns.push({id:"turn-"+t,status:"completed",items});
    }
    values.push({sourceThreadId:"fixture-"+j,sourceHarnessId:"codex",targetHarnessId:"pi",cwd:"/synthetic/project"+j,turns,createdAtMs:1770000000000});
  }
  return values;
}
for(const spec of specs){
  const [name,size,pattern,count,width,loops,samples]=spec;
  const values=dataset(spec);
  const last=values[0].turns.at(-1).items.at(-1).text;
  const bytes=values.reduce((sum,x)=>sum+x.turns.reduce((s,t)=>s+Buffer.byteLength(t.items.at(-1).text),0),0);
  const expectedSuffix=tailOracle(last,5000);
  const inputs=hash(values);
  for(const kind of (width===1&&count===1?["suffix","package"]:["package"])){
    const make=kind==="suffix"?()=>cutEndUtf8(last,5000):()=>values.map(buildThreadHandoffPackage);
    const first=make();
    if(kind==="suffix")assert.equal(first.text,expectedSuffix);
    else first.forEach((r,i)=>{
      assert.ok(r.ok);
      assert.ok(Buffer.byteLength(r.value.contextText)<=MAX_HANDOFF_BYTES);
      assert.ok(r.value.contextText.includes("marker-"+i+"-"+count));
      assert.ok(r.value.contextText.isWellFormed());
    });
    const digest=hash(first);
    output[kind+"/"+name]={inputs,digest};
    for(let i=0;i<5;i++)assert.equal(hash(make()),digest);
    global.gc?.();
    const before=self(),times=[];
    let retained;
    for(let i=0;i<samples;i++){
      const start=performance.now();
      for(let j=0;j<loops;j++)retained=make();
      times.push((performance.now()-start)/loops);
      assert.equal(hash(retained),digest);
    }
    const after=self();
    global.gc?.();const steady=self();
    const metrics={name,kind,bytes,pattern,count,width,loops,samples,input:inputs,out:digest,
      durationMs:dist(times),callsPerSecond:round(1000*width*samples/times.reduce((a,b)=>a+b)),
      cpuMsWithChecks:round(after.cpuMs-before.cpuMs),peak:after.peak,rss:after.rss,steady:steady.rss,heap:steady.heap,heapDelta:steady.heap-before.heap};
    console.log("HANDOFF_COST",arm,JSON.stringify(metrics));
    console.log("SAMPLES",arm,name,kind,times.map(x=>Number(x.toFixed(6))).join(","));
    assert.equal(hash(values),inputs);
  }
}
const master=path.join(process.env.HOME,"expected-packages.json");
if(arm==="original")writeFileSync(master,JSON.stringify(output));
else assert.deepEqual(output,JSON.parse(readFileSync(master,"utf8")));
console.log("HANDOFF_EXACT",arm,hash(output));
