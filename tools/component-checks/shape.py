"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
category=sys.argv[1]
plan=json.loads(Path("tools/component-checks/requests/shapes01.json").read_bytes())
base=plan["source"]
assert base=="258f5c804ff9f31ddce4daa9cfd39ce809f6725d" and category in plan["sets"]
assert os.environ.get("GITHUB_REPOSITORY")=="hujizhou35-cmd/codex-host" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted"
work=Path("product").resolve()
out=Path("proof")
out.mkdir(exist_ok=True)
tmp=Path(tempfile.mkdtemp(prefix="build-only-"))
windows=os.name=="nt"
env={k:os.environ[k] for k in ("PATH","PATHEXT","SystemRoot","WINDIR","ComSpec","LANG","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE","ProgramFiles","ProgramFiles(x86)","ProgramData","SystemDrive","USERDOMAIN") if k in os.environ}
env.update(HOME=str(tmp),USERPROFILE=str(tmp),TMPDIR=str(tmp),TMP=str(tmp),TEMP=str(tmp),CI="true",APPDATA=str(tmp/"roam"),
           LOCALAPPDATA=str(tmp/"local"),CODEX_HOME=str(tmp/"empty"),CODEXHOST_DATA_DIR=str(tmp/"empty-host"),CODEXHOST_TELEMETRY="0",DO_NOT_TRACK="1",
           CARGO_INCREMENTAL="0",CARGO_NET_RETRY="2",CARGO_HOME=str(tmp/"cargo"),RUSTUP_HOME=os.environ.get("RUSTUP_HOME",str(Path.home()/".rustup")))


def git(*args):
    return subprocess.check_output(["git",*args],env=env,cwd=work,timeout=30).decode().strip()
assert git("rev-parse","HEAD")==base
node=shutil.which("node")
assert subprocess.check_output([node,"--version"],env=env,timeout=10).decode().strip()=="v"+plan["node"]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for label in [category]+(["summary"] if category=="prompt" else []):
    path,oid,expected=plan["modules"][label]
    assert git("rev-parse","HEAD:"+path)==oid
    src=work/path
    assert hashlib.sha256(src.read_text(encoding="utf8").encode("utf8")).hexdigest()==expected
    shutil.copyfile(src,tmp/(label+".mts"))
    assert src.read_bytes()==(tmp/(label+".mts")).read_bytes()
shutil.copyfile("tools/component-checks/shape.mjs",tmp/"shape.mjs")
context={k:v for k,v in env.items() if k not in ("PATH","CARGO_HOME","RUSTUP_HOME")}
context["TZ"]="UTC"
output=out/"checks.ndjson"
records=[]
for i in range(-1,plan["reps"]):
    pair=[]
    for a in ([1,0] if i%2 else [0,1]):
        cmd=[node,"--permission","--allow-fs-read="+str(tmp),"--experimental-transform-types",str(tmp/"shape.mjs"),category,str(i),str(a)]
        z=subprocess.run(cmd,cwd=tmp,env=context,capture_output=True,timeout=45)
        if z.returncode:
            lines=z.stderr.decode("utf8","replace").replace(str(tmp),"<fixture>").splitlines()
            for l in lines:
                if l.startswith(("Error","TypeError","RangeError","SyntaxError","ReferenceError","AssertionError","node:","  code:","    at Object.","    at file:")):print("ERROR",l[:135])
            print("CHECK_FAIL",json.dumps(dict(task=category,rep=i,arm=a,rc=z.returncode,digest=hashlib.sha256(z.stderr).hexdigest())))
            raise RuntimeError("contract")
        val=next(l.split(" ",1)[1] for l in z.stdout.decode().splitlines() if l.startswith("CHECK_ROW "))
        rec=json.loads(val)
        assert rec["ok"] and rec["rep"]==i and rec["arm"]==a and rec["task"]==category and rec["seed"]==plan["seed"]+i
        assert rec["work"]>0 and rec["guard"]>0 and rec["metrics"]["ms"]>0
        print("CHECK_ROW",val,flush=True)
        with output.open("ab") as f:f.write(val.encode("utf8")+b"\n")
        pair.append(rec)
        records.append(rec)
    if category in ["find","retain"]:assert pair[0]["output"]==pair[1]["output"]
    if category=="prompt":assert pair[0]["state"]==pair[1]["state"]
assert len(records)==26 and all(len(set(r["output"] for r in records if r["arm"]==x))==13 for x in (0,1))
cpu="(unreported)"
if windows:
    cpu=subprocess.check_output(["powershell.exe","-NoProfile","-NonInteractive","-Command","(Get-CimInstance Win32_Processor | Select-Object -First 1).Name"],env=env,timeout=30).decode(errors="replace").strip()
else:
    cpu=next(l for l in Path("/proc/cpuinfo").read_text().splitlines() if "model name" in l).split(":")[-1].strip()
meta=dict(source=base,os=platform.platform(),runner=platform.system(),cpu=cpu,cores=os.cpu_count(),image=os.environ["ImageVersion"],task=category,verified=12,sha=sha(output),tool=sha(tmp/"shape.mjs"))
print("CHECK_RECEIPT",json.dumps(meta,separators=(",",":")),flush=True)
(out/"result.json").write_bytes(json.dumps(meta).encode())
