import {strict as assert} from "node:assert";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const action=process.argv[2];
const dir=import.meta.dirname+path.sep;
const sha=x=>createHash("sha256").update(x).digest("hex");
const get=p=>fs.readFileSync(p,"utf8");
const read=p=>JSON.parse(get(p));
const put=(p,x)=>fs.writeFileSync(p,JSON.stringify(x)+"\n");
const req=read(dir+"requests/storage02.json");
const input=sha(get(dir+"requests/storage02.json")+get(dir+"stable-revision.mjs")+get(dir+"counters.py")+get(dir+"size-roundtrip.mjs")+get(dir+"revision-driver.mjs"));
const env=process.env, commit=env.GITHUB_SHA;
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const base=env.SOURCE_SHA;
const root=path.join(os.tmpdir(),"synthetic-check-"+env.GITHUB_RUN_ID);
const state=path.join(root,"status.json");
const clean={CI:"true",HOME:root,USERPROFILE:root,APPDATA:path.join(root,"roaming"),
  LOCALAPPDATA:path.join(root,"local"),TEMP:root,TMP:root,TMPDIR:root,
  CODEX_HOME:path.join(root,"empty"),CODEXHOST_DATA_DIR:path.join(root,"empty-host"),TZ:"UTC"};
for(const k of ["PATH","PATHEXT","SystemRoot","ComSpec","WINDIR","LANG"])if(env[k]) clean[k]=env[k];
const child=(cmd,args,opt={})=>{
  const r=spawnSync(cmd,args,{env:clean,encoding:"utf8",timeout:360000,maxBuffer:4194304,...opt});
  if(r.status!==0){
    const kind=(r.stderr||"").match(/EAI_AGAIN|ECONNRESET|ETIMEDOUT|EINTEGRITY|E[A-Z]{3,24}|ERR_[A-Z_]+/)?.[0]||r.error?.code||"exit";
    console.log("Failure",action,r.status,kind);
    const msg=[r.stderr,r.stdout].join("\n").split("\n").filter(x=>/error TS\d+|^Error|AssertionError|^TypeError|^SyntaxError|^    at .*component-checks/.test(x)).slice(0,6);
    for(const line of msg)console.log("diagnostic",line.slice(0,220).replaceAll(root,"<temp>"));
    throw Error("failed "+action+" "+kind);
  }
  return r.stdout.trim();
};
const allowed=["258f5c804ff9f31ddce4daa9cfd39ce809f6725d","d81c68ac25dd5a271563887824222437d86d224c"];
const dest=path.join(process.cwd(),"..","measurements");
assert.ok(allowed.includes(base));
assert.equal(git("rev-parse","HEAD"),base);
assert.equal(req.id,"storage02");
assert.equal(env.RUNNER_ENVIRONMENT,"github-hosted");
if(action==="plan"){
  fs.mkdirSync(root,{recursive:true});
  fs.mkdirSync(dest,{recursive:true});
  assert.equal(process.version,"v22.22.0");
  assert.ok(["win32","linux"].includes(process.platform));
  const check=execFileSync("git",["-C","..","diff","--name-only","--diff-filter=A","HEAD^","HEAD","--","tools/component-checks/requests/"+req.id+".json"],{encoding:"utf8"}).trim();
  assert.equal(check,"tools/component-checks/requests/"+req.id+".json");
  assert.deepEqual(req.sources,allowed);
  const lockExpected=base===allowed[0]?"dde9b32fddd638b43bc939bfb31dd7b8fc85adb1":"3ee5ad05bf5b16005e288820f99da309a823634c";
  assert.equal(git("rev-parse","HEAD:package-lock.json"),lockExpected);
  const lock=sha(get("package-lock.json"));
  const packages=Object.values(read("package-lock.json").packages);
  for(const p of packages)if(p.resolved&&!p.link){
    assert.ok(p.resolved.startsWith("https://registry.npmjs.org/")||p.resolved==="https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz");
    assert.ok(p.integrity);
  }
  const host={platform:process.platform,os:os.release(),arch:os.arch,cpu:os.cpus()[0].model,
    cores:os.cpus().length,ram:os.totalmem(),image:env.ImageOS,revision:env.ImageVersion,
    freeBytes:fs.statfsSync(".").bsize*fs.statfsSync(".").bavail,node:process.version};
  const buildKey=sha(JSON.stringify([base,lock,host.platform,host.image,host.revision,host.arch,host.node,"npm@11.8.0","tsc -b packages/mapping-store","no lifecycle"]));
  put(state,{req,base,host,buildKey,input,commit,lock,started:Date.now()});
} else if(action==="build"){
  const st=read(state);
  const start=Date.now();
  const opts=["--no-fund","--no-audit","--ignore-scripts","--fetch-retries=2"];
  child("npm",["install","npm@11.8.0",...opts],{cwd:root,shell:process.platform==="win32"});
  const npm=path.join(root,"node_modules","npm","bin","npm-cli.js");
  assert.equal(child(process.execPath,[npm,"--version"]),"11.8.0");
  child(process.execPath,[npm,"ci",...opts]);
  child(process.execPath,["scripts/apply-dependency-patches.mjs"]);
  st.installMs=Date.now()-start;
  const t=Date.now();
  child(process.execPath,["node_modules/typescript/bin/tsc","-b","packages/mapping-store","--pretty","false"]);
  st.compileMs=Date.now()-t;
  st.bundle=sha(get("packages/mapping-store/dist/index.js")+get("packages/mapping-store/dist/mapping-store.js"));
  put(state,st);
  console.log("REVISION_SETUP",JSON.stringify(st));
} else if(action==="measure"){
  const st=read(state);
  assert.equal(st.input,input);
  assert.equal(st.bundle,sha(get("packages/mapping-store/dist/index.js")+get("packages/mapping-store/dist/mapping-store.js")));
  const samples=[];
  for(let i=-1;i<12;i++){
    const row=req.order[(i+4)%4],seed=req.seed+i;
    for(const size of row){
      const h=fs.mkdtempSync(path.join(root,"unit-"));
      const e={HOME:h,USERPROFILE:h,APPDATA:path.join(h,"roam"),LOCALAPPDATA:path.join(h,"local"),TMP:h,TEMP:h,TMPDIR:h,LANG:"C",TZ:"UTC",CI:"true",CODEX_HOME:path.join(h,"blank"),CODEXHOST_DATA_DIR:path.join(h,"isolated")};
      for(const k of ["SystemRoot","WINDIR","SystemDrive"])if(clean[k])e[k]=clean[k];
      const line=child(process.execPath,["--permission","--allow-fs-read="+process.cwd(),"--allow-fs-read="+dir,"--allow-fs-read="+h,"--allow-fs-write="+h,dir+"size-roundtrip.mjs",String(size),String(seed),String(i)],{env:e,timeout:60000});
      assert.ok(line.startsWith("HISTORY_ROW "));
      const x=JSON.parse(line.slice("HISTORY_ROW ".length));
      assert.ok(x.rep===i&&x.initial===size&&x.seed===seed&&x.ok&&x.changes===15&&x.verified===15&&x.trace.length===3);
      samples.push(x);
      console.log(line);
      put(path.join(dest,"blocks.json"),samples);
    }
  }
  assert.equal(samples.length,52);
  console.log("BLOCK_RECEIPT",JSON.stringify({hash:sha(JSON.stringify(samples)),n:samples.length,input:st.input,base,ok:true}));
} else if(action==="run"){
  assert.ok(base===allowed[0]&&process.platform==="win32");
  const st=read(state);
  assert.equal(st.input,input);
  assert.equal(st.bundle,sha(get("packages/mapping-store/dist/index.js")+get("packages/mapping-store/dist/mapping-store.js")));
  console.log("DURABILITY_INPUT",JSON.stringify(st));
  const r=spawnSync("python",["-I","-u",path.join(dir,"counters.py"),process.execPath,path.join(dir,"stable-revision.mjs")],
    {env:clean,stdio:"inherit",timeout:14800000});
  assert.equal(r.status,0);
} else if(action==="seal"){
  fs.mkdirSync(dest,{recursive:true});
  const st=fs.existsSync(state)?read(state):{input,commit,base};
  const streams={};
  for(const f of ["beats","counter"]){
    const file=path.join(root,f+".ndjson");
    const data=fs.existsSync(file)?get(file).trim().split("\n").filter(Boolean).map(x=>JSON.parse(x)):[];
    assert.ok(JSON.stringify(data).length<1500000);
    streams[f]=data;
    put(path.join(dest,f+".json"),data);
    st[f+"Hash"]=sha(JSON.stringify(data));
  }
  const {beats,counter}=streams;
  const first=beats[0],last=beats.at(-1);
  const marks=beats.filter(x=>x.checkpoint);
  const ok=env.PREVIOUS==="success"&&last?.ok===true&&last.duration>=14400000&&
    last.writes===2400&&last.reads===2400&&first.run===last.run&&first.input===last.input&&
    beats.every(x=>x.pid===first.pid)&&counter.length>=460&&counter.every(x=>x.pid===first.pid)&&
    marks.length===3&&marks.every((x,i)=>x.tick===[180,720,1440][i])&&last.output===marks[2].checkpoint;
  const report={...st,first,last,marks,samples:counter.length,ok,finished:Date.now()};
  put(path.join(dest,"receipt.json"),report);
  console.log("DURABILITY_RECEIPT",JSON.stringify(report));
  assert.equal(ok,true);
} else throw Error("bad mode");
