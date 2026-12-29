"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
size=int(sys.argv[1])
plan=json.loads(Path("tools/component-checks/requests/history01.json").read_bytes())
base=plan["source"]
assert base=="258f5c804ff9f31ddce4daa9cfd39ce809f6725d" and size in plan["sizes"]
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
assert git("rev-parse","HEAD:"+plan["file"])==plan["gitObject"]
node=shutil.which("node")
assert subprocess.check_output([node,"--version"],env=env,timeout=10).decode().strip()=="v"+plan["node"]
source=work/plan["file"]
shutil.copyfile(source,tmp/"session-log.mts")
shutil.copyfile("tools/component-checks/history.mjs",tmp/"history.mjs")
assert source.read_bytes()==(tmp/"session-log.mts").read_bytes()
context={k:v for k,v in env.items() if k not in ("PATH","CARGO_HOME","RUSTUP_HOME")}
output=out/"history.ndjson"
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
records=[]
for i in range(-1,plan["reps"]):
    cmd=[node,"--permission","--allow-fs-read="+str(tmp),"--experimental-transform-types",str(tmp/"history.mjs"),str(size),str(i)]
    z=subprocess.run(cmd,cwd=tmp,env=context,capture_output=True,timeout=60)
    if z.returncode:
        lines=z.stderr.decode("utf8","replace").replace(str(tmp),"<fixture>").splitlines()
        for l in lines:
            if l.startswith(("Error","TypeError","RangeError","SyntaxError","ReferenceError","AssertionError","node:","  code:")):print("ERROR",l[:115])
        raise RuntimeError("journal contract")
    rec=json.loads(next(l.split(" ",1)[1] for l in z.stdout.decode().splitlines() if l.startswith("HISTORY ")))
    assert rec["ok"] and rec["rep"]==i and rec["n"]==size and rec["prior"]==sum(rec["counts"])==5*size
    assert rec["newRecords"]==5 and rec["final"]==5*size+5
    data=json.dumps(rec,separators=(",",":"))
    print("HISTORY",data,flush=True)
    with output.open("ab") as f:f.write(data.encode()+b"\n")
    records.append(rec)
assert len(records)==13 and len(set(r["finalHash"] for r in records))==13
meta=dict(source=base,object=plan["gitObject"],runner=platform.system(),image=os.environ["ImageVersion"],size=size,verified=len(records)-1,sha=sha(output),tool=sha(tmp/"history.mjs"),code=sha(source))
print("HISTORY_RECEIPT",json.dumps(meta,separators=(",",":")),flush=True)
(out/"result.json").write_bytes(json.dumps(meta).encode())
