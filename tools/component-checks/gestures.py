"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
plan=json.loads(Path("tools/component-checks/requests/desktop03.json").read_bytes())
sources=plan["sources"]
kind="js"
assert sources==["a6fe77b2198ca96f6757275ab2716bbd60f6b1da","e88e7c213ac768746c8cb75cd1e68c5f9eb8516f"]
assert os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted" and os.environ.get("GITHUB_REPOSITORY")=="hujizhou35-cmd/codex-host"
out=Path("report")
out.mkdir(exist_ok=True)
for which,base in enumerate(sources):
    work=Path(["product","reference"][which]).resolve()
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
        (out/("source-"+str(which)+".json")).write_text(json.dumps(results),encoding="utf8")
        print("SETUP",json.dumps(results,separators=(",",":")),flush=True)


    import re
    n=int(sys.argv[1])
    assert n in (500,1500)
    cycles=0
    assert len(plan["modules"][which])==4
    for p,h in plan["modules"][which].items():
        assert run("verify-"+p.rsplit("/",1)[-1],["git","rev-parse","HEAD:"+p])==h
    for file,origin in [("window-check.jsx","gesture-check.jsx"),("check-browser.mjs","gesture-browser.mjs"),("window-build.mjs","window-build.mjs"),("gesture-helper.js","gesture-"+str(which)+".mjs")]:
        assert not (work/file).exists()
        shutil.copyfile(Path("tools/component-checks")/origin,work/file)
    q=subprocess.run(["node","window-build.mjs"],cwd=work,env=env,capture_output=True,timeout=75)
    if q.returncode:
        msg=q.stderr.decode("utf8","replace")
        print("BUNDLE_REFUSED",json.dumps(dict(digest=hashlib.sha256(q.stderr).hexdigest(),flags=[w for w in ["Could not resolve","No loader","No matching export","Unsupported","not defined","not found","Unexpected"] if w in msg],names=re.findall(r"\b[a-zA-Z0-9\-_]{2,50}\.(?:tsx|jsx|ts|js|css|svg|png|woff2)\b",msg)[:16])))
        raise RuntimeError("browser build")
work=Path("product").resolve()
assert not (work/"reference-rows.js").exists()
shutil.copyfile(Path("reference")/"check-rows.js",work/"reference-rows.js")
assert sha(work/"reference-rows.js")!=sha(work/"check-rows.js")
exe=shutil.which("node")
home=Path(tempfile.mkdtemp(prefix="viewer-",dir=tmp))
output=(out/"layout.ndjson").resolve()
if windows:
    roots=[Path(env[k]) for k in ("ProgramFiles","ProgramFiles(x86)") if k in env]
    chrome=next(z for root in roots if (z:=root/"Google/Chrome/Application/chrome.exe").is_file())
    assert not chrome.is_symlink()
    e=dict(env,HOME=str(home),USERPROFILE=str(home),TEMP=str(home),TMP=str(home),TMPDIR=str(home),LOCALAPPDATA=str(home/"local"),APPDATA=str(home/"roam"),CHECK_FILE=str(output),LOCAL_CHROME=str(chrome))
    probe="$ErrorActionPreference='Stop';$p=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().Ticks;[Console]::WriteLine($p)"
    def boot():
        return subprocess.check_output(["powershell.exe","-NoProfile","-NonInteractive","-Command",probe],env=env,timeout=45).decode().strip()
    block="$ErrorActionPreference='Stop';foreach($pr in @($env:LOCAL_CHROME,$env:CHECK_NODE)){$x=New-NetFirewallRule -DisplayName 'Loopback view fixture' -Direction Outbound -Program $pr -Action Block -Profile Any -RemoteAddress @('0.0.0.0-126.255.255.255','128.0.0.0-255.255.255.255','::2-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff');if($x.Enabled -ne 'True'){throw 'offline rule'}}"
    assert not cycles or cycles==360
    subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",block],check=True,timeout=80,env={**e,"CHECK_NODE":exe})
    cmd=[exe,"check-browser.mjs"]
else:
    chrome=shutil.which("google-chrome") or shutil.which("google-chrome-stable")
    assert chrome and (Path(chrome).resolve().is_relative_to("/opt") or Path(chrome).resolve().is_relative_to("/usr"))
    def boot():return hashlib.sha256(Path("/proc/sys/kernel/random/boot_id").read_bytes()).hexdigest()
    e=dict(PATH="/usr/bin:/bin",LANG="C.UTF-8")
    cmd=["/usr/bin/sudo","-n","/usr/bin/unshare","--net","--","/usr/bin/setpriv","--reuid="+str(os.getuid()),"--regid="+str(os.getgid()),"--init-groups","--no-new-privs","/usr/bin/env","-i","PATH=/usr/bin:/bin","LANG=C.UTF-8","TMPDIR="+str(home),"HOME="+str(home),"LOCAL_CHROME="+chrome,"CHECK_FILE="+str(output),exe,"check-browser.mjs"]
stamp=boot()
assert re.fullmatch("[a-z0-9]{12,70}",stamp)
records=[]
with (tmp/"browser.err").open("wb") as err:
    task=subprocess.Popen(cmd+[str(n),str(cycles),stamp],env=e,stdout=subprocess.PIPE,stderr=err,cwd=work)
    for b in task.stdout:
        line=b.decode("utf-8","replace").strip()
        if not re.match(r"^VIEW_[A-Z]+ \{",line):continue
        kind,val=line.split(" ",1)
        rec=json.loads(val)
        print(kind,json.dumps(rec,separators=(",",":")),flush=True)
        records.append((kind,rec))
    rc=task.wait()
if rc:
    msg=(tmp/"browser.err").read_text(errors="replace")
    print("RUNNER_ERROR",json.dumps(dict(rc=rc,digest=sha(tmp/"browser.err"),categories=[z for z in ("TypeError","ReferenceError","AssertionError","Error","Timeout","ENOENT","EACCES","ERR_MODULE_NOT_FOUND","Permission denied","not permitted") if z in msg])))
    raise RuntimeError("layout")
assert stamp==boot()
assert [(r["rep"],r["revision"]) for k,r in records if k=="VIEW_SAMPLE"]==[(i,j) for i in range(-1,12) for j in ([0,1] if i%2==0 else [1,0])]
assert [r["j"] for k,r in records if k=="VIEW_STEP"]==list(range(1,cycles+1))
assert len(records)==len(output.read_bytes().splitlines()) and records[-1][0]=="VIEW_OK"
assert all(y["driver"]==task.pid for k,y in records if k=="VIEW_STEP" and windows)
print("VIEW_RECEIPT",json.dumps(dict(checked=True,sources=sources,n=n,periods=cycles,digest=sha(output),bundle=[sha(work/"check-rows.js"),sha(work/"reference-rows.js")],sameBoot=True)),flush=True)
