import {strict as assert} from "node:assert";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const action=process.argv[2];
const dir="tools/component-checks/";
const sha=x=>createHash("sha256").update(x).digest("hex");
const get=p=>fs.readFileSync(p,"utf8");
const read=p=>JSON.parse(get(p));
const put=(p,x)=>fs.writeFileSync(p,JSON.stringify(x)+"\n");
const req=read(dir+"request.json");
const input=sha(get(dir+"request.json")+get(dir+"smoke.mjs")+get(dir+"control.mjs"));
const env=process.env, commit=env.GITHUB_SHA;
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const targets={"apps":"644c61b980275c933c99f394ffc3f4fd762ea4fc","package-lock.json":"dde9b32fddd638b43bc939bfb31dd7b8fc85adb1","package.json":"6a90080dfee0ae58541f01a1a629c73a727532fe","packages":"642d23308f543f779bdf562a9bae42162536be70","patches":"3f3e800c2c9b02ac8be13c40cbc938ad3b286845","scripts":"00319dd6c1c358b1f5cf4ea4105a6616d8cc34ed","tsconfig.base.json":"a24ff2e6627647aaa0049bcfb3a95b6ea34e6a86","tsconfig.json":"69296fdc07bde413852a444b2ee87ec0d19af165"};
const root=path.join(os.tmpdir(),"synthetic-check-"+env.GITHUB_RUN_ID);
const state="reports/status.json";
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
if(action==="plan"){
  fs.mkdirSync("reports",{recursive:true});
  fs.mkdirSync(root,{recursive:true});
  assert.equal(process.version,"v22.22.0");
  assert.equal(req.base,"258f5c804ff9f31ddce4daa9cfd39ce809f6725d");
  assert.match(req.id,/^persistence-\d{3}$/);
  assert.ok(Number.isInteger(req.count)&&req.count>=1&&req.count<=12);
  assert.ok(Number.isInteger(req.turns)&&req.turns>0&&req.turns<=2000);
  const key=dir+"requests/"+req.id+".json";
  const added=new Set(git("diff","--diff-filter=A","--name-only","HEAD^","HEAD","--",key).split("\n"));
  const valid=(s,has)=>s.has(key)&&!has;
  assert.equal(valid(added,false),true);
  assert.equal(valid(added,true),false);
  assert.equal(valid(new Set(),false),false);
  assert.equal(get(key),get(dir+"request.json"));
  for(const [p,id] of Object.entries(targets))assert.equal(git("rev-parse","HEAD:"+p),id);
  const lock=sha(get("package-lock.json"));
  const packages=Object.values(read("package-lock.json").packages);
  for(const p of packages)if(p.resolved&&!p.link){
    assert.ok(p.resolved.startsWith("https://registry.npmjs.org/")||p.resolved==="https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz");
    assert.ok(p.integrity);
  }
  const host={platform:process.platform,os:os.release(),arch:os.arch,cpu:os.cpus()[0].model,
    cores:os.cpus().length,ram:os.totalmem(),image:env.ImageOS,revision:env.ImageVersion,
    freeBytes:fs.statfsSync(".").bsize*fs.statfsSync(".").bavail,node:process.version};
  const buildKey=sha(JSON.stringify([req.base,lock,host.platform,host.image,host.revision,host.arch,host.node,"npm@11.8.0","tsc -b packages/mapping-store","no lifecycle"]));
  put(state,{req,host,buildKey,input,commit,lock,started:Date.now(),expected:req.count*req.turns*2,repeatGuard:true});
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
} else if(action==="test"){
  const st=read(state);
  assert.equal(st.input,input);
  assert.equal(st.bundle,sha(get("packages/mapping-store/dist/index.js")+get("packages/mapping-store/dist/mapping-store.js")));
  child(process.execPath,["--permission","--allow-fs-read="+process.cwd(),"--allow-fs-read="+root,"--allow-fs-write="+root,dir+"smoke.mjs"],{timeout:90000});
  const result=read(path.join(root,"result.json"));
  assert.equal(result.ok,true);
  assert.equal(result.done,st.expected);
  assert.ok(result.points.length>=7 && result.bytes>0);
  put(state,{...st,result});
} else if(action==="seal"){
  fs.mkdirSync("reports",{recursive:true});
  const v=fs.existsSync(state)?read(state):{input,commit};
  const expected=process.platform==="linux"?"failure":"skipped";
  const ok=env.PREVIOUS==="success" && env.SAMPLE===expected && v.result?.ok===true;
  const row={...v,finished:Date.now(),sample:env.SAMPLE,status:env.PREVIOUS,ok};
  assert.ok(JSON.stringify(row).length<32768);
  put(state,row);
  put("reports/hash.json",{sha256:sha(get(state))});
  console.log("CHECK_DATA",JSON.stringify(row));
  assert.equal(ok,true);
} else if(action==="collect"){
  const items=[];
  for(const [label,platform] of [["windows-2025","win32"],["ubuntu-24.04","linux"]]){
    const from="received/check-"+label+"/";
    try{
      const row=read(from+"status.json"),signature=read(from+"hash.json").sha256;
      assert.equal(sha(get(from+"status.json")),signature);
      assert.equal(row.input,input);
      assert.equal(row.commit,commit);
      assert.equal(row.host.platform,platform);
      assert.equal(row.result.done,2*req.count*req.turns);
      assert.equal(row.ok,true);
      assert.equal(row.repeatGuard,true);
      items.push({label,signature,ok:true,fixture:row.result.fixture,done:row.result.done,sample:row.sample});
    }catch{items.push({label,ok:false});}
  }
  const ok=items.every(x=>x.ok)&&items[0].fixture===items[1].fixture&&env.PREVIOUS==="success";
  const report={ok,input,commit,items,expected:2,valid:items.filter(x=>x.ok).length};
  put("summary.json",report);
  console.log("CHECK_SUMMARY",JSON.stringify(report));
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY,"Synthetic storage checks: "+report.valid+"/2 validated. Matching input and successful checks: "+ok+"\n");
  assert.equal(ok,true);
} else throw Error("unrecognized operation");
