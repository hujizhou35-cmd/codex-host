// Timing and accounting helpers for ephemeral hosted runner fixtures.
import {execFileSync} from "node:child_process";
import {readFileSync,readdirSync} from "node:fs";
import {cpus,release,arch,platform,totalmem} from "node:os";
export const clock=()=>performance.timeOrigin+performance.now();
export const round=n=>Number(n.toFixed(3));
export const dist=values=>{
  const samples=[...values].sort((a,b)=>a-b);
  if(!samples.length)return {n:0};
  const q=x=>round(samples[Math.ceil(samples.length*x)-1]);
  const m=Math.floor(samples.length/2);
  return {n:samples.length,mean:round(samples.reduce((a,b)=>a+b,0)/samples.length),median:round((samples[m]+samples[samples.length-m-1])/2),p95:q(.95),p99:q(.99),min:round(samples[0]),max:round(samples.at(-1))};
};
export const delay=ms=>new Promise(r=>setTimeout(r,ms));
export async function bounded(p,ms,label){
  let t;
  try{return await Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error("timeout "+label)),ms)})]);}
  finally{clearTimeout(t)}
}
export function envInfo(){
  const chips=cpus();
  console.log("SYSTEM",JSON.stringify({node:process.version,platform:platform(),release:release(),arch:arch(),model:chips[0].model,cpus:chips.length,totalmem:totalmem(),versions:{v8:process.versions.v8,uv:process.versions.uv}}));
}
export function snapshots(pids){
  if(!pids.every(id=>Number.isSafeInteger(id)&&id>0))throw Error("no owned child");
  if(platform()==='linux'){
    const hz=Number(execFileSync("getconf",["CLK_TCK"],{encoding:"utf8"}).trim());
    return pids.map(id=>{
      let dir="/proc/"+id+"/";
      let fields=readFileSync(dir+"stat","utf8").split(") ").at(-1).split(" ");
      const m=readFileSync(dir+"status","utf8"),io=Object.fromEntries(readFileSync(dir+"io","utf8").trim().split("\n").map(l=>l.split(": ")));
      return {cpuMs:1000*(Number(fields[11])+Number(fields[12]))/hz,
        rss:Number(m.match(/VmRSS:\s*(\d+)/)[1])*1024,peak:Number(m.match(/VmHWM:\s*(\d+)/)[1])*1024,
        handles:readdirSync(dir+"fd").length,threads:Number(fields[17]),
        read:Number(io.read_bytes),write:Number(io.write_bytes),readLogical:Number(io.rchar),writeLogical:Number(io.wchar)};
    });
  }
  if(platform()!=="win32")throw Error("runner platform");
  const cmd='$ErrorActionPreference="Stop"; $stats=@(foreach($n in @('+pids.join(",")+')){ $p=Get-Process -Id $n; $w=Get-CimInstance -ClassName Win32_Process -Filter ("ProcessId="+$n) -Property ReadTransferCount,WriteTransferCount; if(!$w){throw "missing owned process"}; [pscustomobject]@{cpuMs=$p.TotalProcessorTime.TotalMilliseconds;rss=$p.WorkingSet64;peak=$p.PeakWorkingSet64;handles=$p.HandleCount;threads=$p.Threads.Count;readLogical=[double]$w.ReadTransferCount;writeLogical=[double]$w.WriteTransferCount}}); ConvertTo-Json -InputObject $stats -Compress';
  return JSON.parse(execFileSync("pwsh",["-NoProfile","-NonInteractive","-Command",cmd],{encoding:"utf8",windowsHide:true,timeout:25000}).trim());
}
export const self=()=>{let r=process.resourceUsage(),m=process.memoryUsage();return {cpuMs:round((r.userCPUTime+r.systemCPUTime)/1000),rss:m.rss,heap:m.heapUsed,peak:r.maxRSS*1024,readBlocks:r.fsRead,writeBlocks:r.fsWrite,active:process.getActiveResourcesInfo().reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{})}};
