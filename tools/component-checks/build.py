"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
base,kind=sys.argv[1:]
assert base in ["258f5c804ff9f31ddce4daa9cfd39ce809f6725d","59e1825777b667fdde9ad5e72e0d0b82ae32bfa3"] and kind in ("js","rust")
work=Path("product").resolve()
out=Path("build-info")
out.mkdir(exist_ok=True)
tmp=Path(tempfile.mkdtemp(prefix="build-only-"))
windows=os.name=="nt"
env={k:os.environ[k] for k in ("PATH","PATHEXT","SystemRoot","WINDIR","ComSpec","LANG","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE","ProgramFiles","ProgramFiles(x86)","ProgramData","SystemDrive","USERDOMAIN") if k in os.environ}
env.update(HOME=str(tmp),USERPROFILE=str(tmp),TMPDIR=str(tmp),TMP=str(tmp),TEMP=str(tmp),CI="true",APPDATA=str(tmp/"roam"),
           LOCALAPPDATA=str(tmp/"local"),CODEX_HOME=str(tmp/"empty"),CODEXHOST_DATA_DIR=str(tmp/"empty-host"),CODEXHOST_TELEMETRY="0",DO_NOT_TRACK="1",
           CARGO_INCREMENTAL="0",CARGO_NET_RETRY="2",CARGO_HOME=str(tmp/"cargo"),RUSTUP_HOME=os.environ.get("RUSTUP_HOME",str(Path.home()/".rustup")))
def run(name,args,cwd=work,limit=720):
    start=time.monotonic()
    print("Start",name,flush=True)
    q=subprocess.run(args,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=limit)
    text=q.stdout.decode("utf-8","replace")
    results["steps"][name]=dict(ms=round((time.monotonic()-start)*1000),status=q.returncode)
    if q.returncode:
        for line in (text+"\n"+q.stderr.decode("utf-8","replace")).splitlines()[-22:]:print("Build detail",line[:350].replace(str(tmp),"<temporary>"))
        raise RuntimeError(name)
    return text.strip()
def sha(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda:f.read(1048576),b""):h.update(chunk)
    return h.hexdigest()
def measure(name,p):
    files=sorted([p] if p.is_file() else [f for f in p.rglob("*") if f.is_file() and not f.is_symlink()])
    assert len(files)>0,name
    h=hashlib.sha256()
    for f in files:h.update((str(f.relative_to(work)).replace("\\","/")+"\0"+sha(f)+"\n").encode())
    results["outputs"][name]={"files":len(files),"bytes":sum(f.stat().st_size for f in files),
      "precompressed":sum(f.stat().st_size for f in files if f.suffix in (".br",".gz")),
      "tree":h.hexdigest()}
results={"source":base,"tool":sha(Path(__file__)),"kind":kind,"image":os.environ.get("ImageOS"),"revision":os.environ.get("ImageVersion"),
         "architecture":platform.machine(),"os":platform.platform(),"cores":os.cpu_count(),"outputs":{},"steps":{},"success":False}
try:
    assert run("revision",["git","rev-parse","HEAD"])==base
    lockFile="package-lock.json" if kind=="js" else "Cargo.lock"
    results["lock"]=sha(work/lockFile)
    assert results["lock"]=={"258f5c804ff9f31ddce4daa9cfd39ce809f6725d":{"Cargo.lock":"ecd2d750064828566bb5aacddb77c5961d011accafdc911a8565b5f38859b2a5","LICENSE":"e3a994d82e644b03a792a930f574002658412f62407f5fee083f2555c5f23118","package-lock.json":"f39d54df0fa042bc90c495f874c11ee46021e9817170724fb0f0c937acbfcf6e","package.json":"3f9ead848df7076960764fc3dd0f5aae0659052f5f3bf8d8bf2c8cf4cb7dfd8a"},"59e1825777b667fdde9ad5e72e0d0b82ae32bfa3":{"Cargo.lock":"ecd2d750064828566bb5aacddb77c5961d011accafdc911a8565b5f38859b2a5","LICENSE":"e3a994d82e644b03a792a930f574002658412f62407f5fee083f2555c5f23118","package-lock.json":"9b3f18a2680bfa8291817e858568d11ff6ad55f467ca02b82a35dff3b29731d1","package.json":"55955eae84552ec33ffbbd8dc59f9ceb31bdb608acb929d9e1d7e213d2c0875c"}}[base][lockFile]
    if kind=="js":
        results["node"]=run("node",["node","--version"])
        assert results["node"]=="v22.22.0"
        o=["--no-fund","--no-audit","--ignore-scripts","--fetch-retries=2"]
        run("tool", [shutil.which("npm.cmd" if windows else "npm"),"install","npm@11.8.0",*o],tmp)
        npm=["node",str(tmp/"node_modules/npm/bin/npm-cli.js")]
        assert run("npm",npm+["--version"])=="11.8.0"
        run("install",npm+["ci",*o])
        run("patch",["node","scripts/apply-dependency-patches.mjs"])
        run("ts",["node","node_modules/typescript/bin/tsc","-b","--pretty","false"])
        measure("runtime",work/"packages/host-runtime/dist")
        run("plugins",["node","scripts/release/harness-plugins.mjs","--output","packages/host-runtime/dist/plugins"])
        measure("plugins",work/"packages/host-runtime/dist/plugins")
        run("shell",["node","apps/desktop-shell/scripts/build.mjs","--js-only"])
        measure("shell-js",work/"apps/desktop-shell/dist")
        assert not Path("tsconfig.json").exists()
        run("renderer",["node","scripts/build.mjs"],work/"packages/renderer-extension")
        measure("renderer",work/"packages/renderer-extension/dist/production.js")
        run("web",["node","--max-old-space-size=6144","--import","tsx","scripts/build.ts"],work/"apps/web-ui",limit=1100)
        measure("web",work/"apps/web-ui/apps/web/dist")
    else:
        results["rust"]=run("compiler",["rustc","--version"]).splitlines()[-1]
        assert results["rust"].startswith("rustc 1.97.1 ")
        run("fetch",["cargo","fetch","--locked"])
        data=json.loads(run("metadata",["cargo","metadata","--format-version","1","--frozen"]))
        deps=sorted([[q["name"],q["version"],q.get("license"),bool(q.get("license_file"))] for q in data["packages"] if q.get("source")])
        (out/"crates.json").write_text(json.dumps(deps),encoding="utf8")
        print("CRATE_COUNT",len(deps))
        for i in range(0,len(deps),50): print("CRATE_ROWS",json.dumps(deps[i:i+50],separators=(",",":")))
        run("build",["cargo","build","--frozen","--release"],limit=1500)
        for q in data["packages"]:
            if q["id"] not in data["workspace_default_members"]:continue
            for target in q["targets"]:
                if "bin" in target["kind"] and not target.get("required-features"):
                    measure(target["name"],work/"target/release"/(target["name"]+(".exe" if windows else "")))
        assert len(results["outputs"])>0
    results["success"]=True
finally:
    results["key"]=hashlib.sha256(json.dumps([base,kind,results["os"],results["architecture"],results["image"],results["revision"],results["lock"],results.get("node"),results.get("rust"),results["tool"]]).encode()).hexdigest()
    row=json.dumps(results,separators=(",",":"))
    (out/"report.json").write_text(row+"\n",encoding="utf8")
    print("BUILD_REPORT",row)
