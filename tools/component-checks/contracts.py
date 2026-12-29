"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
plan=json.loads(Path("tools/component-checks/requests/compatible09.json").read_bytes())
base=plan["source"]
kind="js"
assert base=="33e5191b84fe432949bcc33fc4fed18527ae44f8"
assert os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted" and os.environ.get("GITHUB_REPOSITORY")=="hujizhou35-cmd/codex-host"
work=Path("product").resolve()
out=Path("report")
out.mkdir(exist_ok=True)
tmp=Path(tempfile.mkdtemp(prefix="build-only-"))
windows=os.name=="nt"
env={k:os.environ[k] for k in ("PATH","PATHEXT","SystemRoot","WINDIR","ComSpec","LANG","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE","ProgramFiles","ProgramFiles(x86)","ProgramData","SystemDrive","USERDOMAIN") if k in os.environ}
env.update(HOME=str(tmp),USERPROFILE=str(tmp),TMPDIR=str(tmp),TMP=str(tmp),TEMP=str(tmp),CI="true",APPDATA=str(tmp/"roam"),
           LOCALAPPDATA=str(tmp/"local"),CODEX_HOME=str(tmp/"empty"),CODEXHOST_DATA_DIR=str(tmp/"empty-host"),CODEXHOST_TELEMETRY="0",DO_NOT_TRACK="1",
           CARGO_INCREMENTAL="0",CARGO_NET_RETRY="2",CARGO_HOME=str(tmp/"cargo"),RUSTUP_HOME=str(tmp/"not-used"))
def run(name,args,cwd=work,limit=720):
    start=time.monotonic()
    print("Start",name,flush=True)
    q=subprocess.run(args,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=limit)
    text=q.stdout.decode("utf-8","replace")
    results["steps"][name]=dict(ms=round((time.monotonic()-start)*1000),status=q.returncode)
    if q.returncode:
        print("FAILED_PHASE",name,q.returncode,flush=True)
        raise RuntimeError(name)
    return text.strip()
def sha(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda:f.read(1048576),b""):h.update(chunk)
    return h.hexdigest()
results={"source":base,"tool":sha(Path(__file__)),"kind":kind,"image":os.environ.get("ImageOS"),"revision":os.environ.get("ImageVersion"),
         "architecture":platform.machine(),"os":platform.platform(),"cores":os.cpu_count(),"outputs":{},"steps":{},"success":False}
try:
    assert run("revision",["git","rev-parse","HEAD"])==base
    lockFile="package-lock.json" if kind=="js" else "Cargo.lock"
    results["lock"]=sha(work/lockFile)
    assert run("lock",["git","rev-parse","HEAD:package-lock.json"])==plan["root"]
    for v in json.loads((work/lockFile).read_bytes())["packages"].values():
        if v.get("resolved") and not v.get("link"):assert v.get("integrity") and (v["resolved"].startswith("https://registry.npmjs.org/") or v["resolved"]=="https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz")
    if kind=="js":
        results["node"]=run("node",["node","--version"])
        assert results["node"]=="v22.22.0"
        o=["--no-fund","--no-audit","--ignore-scripts","--fetch-retries=2"]
        run("tool", [shutil.which("npm.cmd" if windows else "npm"),"install","npm@11.8.0",*o],tmp)
        npm=["node",str(tmp/"node_modules/npm/bin/npm-cli.js")]
        assert run("npm",npm+["--version"])=="11.8.0"
        run("install",npm+["ci",*o])
        assert run("patch-file",["git","rev-parse","HEAD:scripts/apply-dependency-patches.mjs"])==plan["patch"]
        run("patch",["node","scripts/apply-dependency-patches.mjs"])
    shell=work/"apps/desktop-shell"
    assert run("lock-shell",["git","rev-parse","HEAD:apps/desktop-shell/package-lock.json"])==plan["shell"]
    assert all(p.get("integrity") and p["resolved"].startswith("https://registry.npmjs.org/") for key,p in json.loads((shell/"package-lock.json").read_bytes())["packages"].items() if key)
    run("install-shell",npm+["ci",*o],shell)
    run("ts",["node","node_modules/typescript/bin/tsc","-b","--pretty","false"])
    results.update(platform=platform.system(),success=True)
finally:
    (out/"source.json").write_text(json.dumps(results),encoding="utf8")
    print("SETUP",json.dumps(results,separators=(",",":")),flush=True)


assert not (work/"packages/host-runtime/dist/plugins").exists()
run("plugin-files",["node","scripts/release/harness-plugins.mjs","--output","packages/host-runtime/dist/plugins"])
assert run("config",["git","rev-parse","HEAD:tests/vitest.config.js"])==plan["config"]
paths=plan["files"]
assert all((work/k).is_file() and k.endswith(".test.ts") for k in paths)
node=shutil.which("node")
def sandbox():
    folder=tmp
    assert folder.is_dir() and not folder.is_symlink()
    home=Path(tempfile.mkdtemp(prefix="q-",dir=folder))
    for sub in ["roam","local","codex","state","temp","xdg","cache"]: (home/sub).mkdir()
    e={k:env[k] for k in ("SystemRoot","WINDIR","LANG","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE","SystemDrive") if k in env}
    e.update(HOME=str(home),USERPROFILE=str(home),TMPDIR=str(home/"temp"),TMP=str(home/"temp"),TEMP=str(home/"temp"),CI="true",APPDATA=str(home/"roam"),
             LOCALAPPDATA=str(home/"local"),CODEX_HOME=str(home/"codex"),CODEXHOST_DATA_DIR=str(home/"state"),CODEXHOST_TELEMETRY="0",DO_NOT_TRACK="1",
             XDG_CONFIG_HOME=str(home/"xdg"),XDG_CACHE_HOME=str(home/"cache"),PATH=str(home/"empty"),TZ="UTC")
    return home,e
home,e=sandbox()
e.update(PATH=env["PATH"],PATHEXT=env.get("PATHEXT",""),GIT_TERMINAL_PROMPT="0",GIT_CONFIG_NOSYSTEM="1",GIT_CONFIG_GLOBAL=str(home/"gitconfig"),OFFLINE_ALERT=str(home/"outside"))
if windows:e.update(ComSpec=env["ComSpec"])
e["ELECTRON_OVERRIDE_DIST_PATH"]=str(home/"empty")
(home/"gitconfig").write_text("[core]\n  longpaths = true\n",encoding="utf-8")
shutil.copyfile("tools/component-checks/loopback-only.mjs",work/"loopback-only.mjs")
e.update(NODE_OPTIONS="--import="+(work/"loopback-only.mjs").as_uri())
import re

assert run("discovery",["git","rev-parse","HEAD:packages/harness-plugin-files/src/discovery.ts"])==plan["discovery"]
assert run("cache",["git","rev-parse","HEAD:packages/host-runtime/src/harness-probe-cache.ts"])==plan["cache"]
assert not (work/"inspect-discovery.mjs").exists()
shutil.copyfile("tools/component-checks/inspect-discovery.mjs",work/"inspect-discovery.mjs")
probes=[]
for index in (range(-1,12) if windows else []):
    h,clean=sandbox()
    clean.update(NODE_OPTIONS=e["NODE_OPTIONS"],OFFLINE_ALERT=str(h/"outside"))
    cmd=[node,"--permission","--allow-fs-read="+str(work),"--allow-fs-read="+str(h),"--allow-fs-write="+str(h),"inspect-discovery.mjs",str(index)]
    q=subprocess.run(cmd,env=clean,cwd=work,capture_output=True,timeout=18)
    assert not (h/"outside").exists(),"network guard"
    if index==-1:
        for line in q.stdout.decode("utf8","ignore").splitlines():
            if line.startswith(("FIXTURE_CHECK ","FIXTURE_COUNT ")):print(line,flush=True)
    if q.returncode:
        err=q.stderr.decode("utf8","ignore")
        print("SAMPLE_REFUSED",json.dumps(dict(index=index,codes=re.findall(r"\b(?:ERR_[A-Z_]+|SyntaxError|TypeError|EACCES|ENOENT|AssertionError|ReferenceError)\b",err)[:5],lines=re.findall(r"inspect-discovery\.mjs:\d+",err)[:4])))
        break
    row=json.loads(next(v for v in q.stdout.decode().splitlines() if v.startswith("DISCOVERY_SAMPLE ")).split(" ",1)[1])
    print("DISCOVERY_SAMPLE",json.dumps(row,separators=(",",":")),flush=True)
    probes.append(row)
(out/"catalog.json").write_text(json.dumps(probes))
report=tmp/"result.json"
args=[node,"node_modules/vitest/vitest.mjs","run","--config","tests/vitest.config.js","--maxWorkers=1","--no-file-parallelism","--reporter=json","--outputFile="+str(report),*paths]
p=subprocess.run(args,env=e,cwd=work,capture_output=True,timeout=510)
assert not (home/"outside").exists(),"network guard"
assert report.is_file(),"missing report"
s=json.loads(report.read_bytes())
sets={}
for item in s["testResults"]:
    name=Path(item["name"]).resolve().relative_to(work).as_posix()
    assert name in paths and name not in sets
    tests=item["assertionResults"]
    print("DISCOVERED",json.dumps(dict(file=name,n=len(tests),rc=item["status"],testHash=hashlib.sha256(json.dumps(sorted(t["fullName"] for t in tests)).encode()).hexdigest())),flush=True)
    sets[name]=dict(total=len(tests),passed=sum(t["status"]=="passed" for t in tests),failed=sum(t["status"]=="failed" for t in tests),status=item["status"],source=sha(work/name))
    if not tests:
        print("EMPTY_SUITE",json.dumps(dict(file=name,diagnostic=hashlib.sha256(str(item.get("message","")).encode()).hexdigest())),flush=True)
    if sets[name]["failed"]:
        for i,t in enumerate(tests):
            if t["status"]=="failed":print("CASE_FAILURE",name,i,hashlib.sha256(t["fullName"].encode()).hexdigest())
success=(p.returncode==0 and s["success"] and set(sets)==set(paths) and all(q["total"]>0 and q["passed"]==q["total"] for q in sets.values()))
summary=dict(revision=base,system=platform.system(),versions=[results["node"],"11.8.0"],sources=sets,total=sum(t["total"] for t in sets.values()),success=success)
print("SUITES",json.dumps(summary,separators=(",",":")),flush=True)
(out/"result.json").write_text(json.dumps(summary),encoding="utf8")
def network_check(phase):
    flag=home/"outside"
    if flag.exists():
        tags=[s for s in flag.read_text(encoding="utf8").splitlines() if s in ("path","host","connect","bind","listen","fetch","other")]
        print("GUARD",json.dumps(dict(phase=phase,tags=tags[:8])),flush=True)
        raise RuntimeError("network guard")
assert not (work/"test-source.mjs").exists()
shutil.copyfile("tools/component-checks/test-source.mjs",work/"test-source.mjs")
extra={}
smoke=work/"isolated-loader.test.ts"
assert not smoke.exists()
smoke.write_text('import test from "node:test";test("loader only",()=>{});',encoding="utf-8")
q=subprocess.run([node,"--import","./test-source.mjs",smoke.name],env=e,cwd=work,capture_output=True,timeout=40)
network_check("loader")
if q.returncode or b"# tests 1" not in q.stdout:
    print("LOADER_ERROR",json.dumps(dict(rc=q.returncode,codes=re.findall(r"\b(?:ERR_[A-Z_]+|SyntaxError|TypeError|EACCES|ENOENT)\b",q.stderr.decode("utf8","ignore"))[:6])))
    raise RuntimeError("loader failed")
print("LOADER_OK",flush=True)
for spec in plan["suites"]:
    file=work/spec
    assert file.is_file() and spec.endswith(".test.ts") and file.resolve().is_relative_to(work)
    t=time.monotonic()
    q=subprocess.run([node,"--import","./test-source.mjs",spec],env=e,cwd=work,capture_output=True,timeout=100)
    network_check("suite")
    stream=q.stdout.decode("utf-8","replace").replace("\r","")
    counts={k:int(value) for k,value in re.findall(r"^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$",stream,re.M)}
    ok=(q.returncode==0 and counts.get("tests",0)>0 and counts.get("pass")==counts.get("tests") and all(counts.get(k)==0 for k in ("fail","cancelled","skipped","todo")))
    row=dict(name=spec,source=sha(file),rc=q.returncode,counts=counts,ok=ok,totalMs=round((time.monotonic()-t)*1000))
    extra[spec]=row
    if not ok:
        row["failedNumbers"]=re.findall(r"^not ok (\d+) ",stream,re.M)[:12]
        row["diagnostic"]=re.findall(r"\b(?:ERR_[A-Z_]+|EACCES|ENOENT|EISDIR|ETIMEDOUT|TypeError|AssertionError|SyntaxError|Error|unhandledRejection)\b",stream+q.stderr.decode("utf8","ignore"))[:8]
        diag=q.stderr.decode("utf-8","replace")
        row["cause"]=[x for x in ["does not provide an export","Cannot find package","Unsupported","Cannot find module","Invalid","experimental","Unexpected","decorator","outside isolated","as an ES module","Invalid left-hand side","no exported member","require is not defined","transpiler lock"] if x in diag]
        row["lines"]=re.findall(r"(?i)\b[\w\-\.]{1,45}\.(?:ts|tsx|js|mjs):\d+(?::\d+)?",diag)[:4]
    print("PACKAGE_SUITE",json.dumps(row,separators=(",",":")),flush=True)
(out/"session-checks.json").write_text(json.dumps(extra),encoding="utf8")
if windows:assert len(probes)==13 and len(set(r["digest"] for r in probes))==1
assert success and len(extra)==len(plan["suites"]) and all(r["ok"] for r in extra.values())
