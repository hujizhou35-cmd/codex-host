"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
plan=json.loads(Path("tools/component-checks/requests/compatible14.json").read_bytes())
base=plan["source"]
kind="js"
assert base=="af606630ade3e7fb38fd7c6091db9a458228cbb6"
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
for spec,oid in zip(paths,plan["inputs"],strict=True):
    assert run("source-test",["git","rev-parse","HEAD:"+spec])==oid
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
assert success and summary["total"]>0
