"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
category=sys.argv[1]
plan=json.loads(Path("tools/component-checks/requests/lifecycle02.json").read_bytes())
base=plan["source"]
assert base=="258f5c804ff9f31ddce4daa9cfd39ce809f6725d" and category in plan["sets"]
assert os.environ.get("GITHUB_REPOSITORY")=="hujizhou35-cmd/codex-host" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted"
work=Path("product").resolve()
out=Path("proof")
out.mkdir(exist_ok=True)
tmp=Path(tempfile.mkdtemp(prefix="build-only-"))
raw=tmp
tmp=raw.resolve(strict=True)
assert raw.samefile(tmp) and raw.parent.samefile(tmp.parent) and tmp.is_dir() and not raw.is_symlink()
windows=os.name=="nt"
assert windows and category=="folders"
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
for label in plan["sets"][category]:
    path,oid,expected=plan["modules"][label]
    assert git("rev-parse","HEAD:"+path)==oid
    src=work/path
    assert hashlib.sha256(src.read_text(encoding="utf8").encode("utf8")).hexdigest()==expected
    data=src.read_text(encoding="utf8")
    if label=="scope":
        pos="export class RendererSettingsPageScope"
        assert data.count(pos)==1
        data=data[data.index(pos):]
    for key,a,b in (("poll","./update-request.js","./request.mts"),("paths","@deepseek-ai/dsh-file-reference/grammar","./grammar.mts")):
        if label==key:
            assert data.count(a)==1
            data=data.replace(a,b)
    (tmp/(label+".mts")).write_bytes(data.encode("utf8"))
if category=="paths":
    root=tmp/"samples"
    root.mkdir()
    for i in range(32):
        part=root/("block%02d"%i)
        part.mkdir()
        for j in range(32):
            (part/("file%04d.txt"%(i*32+j))).write_bytes(b"sample")
    (root/"node_modules").mkdir()
    (root/"node_modules"/"secret-sentinel.txt").write_bytes(b"excluded")
if category=="folders":
    for name,n in (("few",32),("many",256)):
        current=tmp/name
        current.mkdir()
        for i in range(n): (current/("area-%03d"%i)).mkdir()
        (current/"node_modules").mkdir()
        (current/"node_modules"/"ignored").mkdir()
shutil.copyfile("tools/component-checks/local-lifecycle.mjs",tmp/"local-lifecycle.mjs")
context={k:v for k,v in env.items() if k not in ("PATH","CARGO_HOME","RUSTUP_HOME")}
context["TZ"]="UTC"
output=out/"checks.ndjson"
records=[]
for i in range(-1,plan["reps"]):
    pair=[]
    for a in ([1,0] if i%2 else [0,1]):
        cmd=[node,"--permission","--allow-fs-read="+str(tmp),"--experimental-transform-types",str(tmp/"local-lifecycle.mjs"),category,str(i),str(a)]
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
    if category in ["paths","folders"]:assert pair[0]["output"]==pair[1]["output"]
assert len(records)==26 and all(len(set(r["output"] for r in records if r["arm"]==x))==13 for x in (0,1))
cpu=records[0]["cpu"]
assert cpu and all(row["cpu"]==cpu for row in records)
meta=dict(source=base,os=platform.platform(),runner=platform.system(),cpu=cpu,cores=os.cpu_count(),image=os.environ["ImageVersion"],task=category,verified=12,sha=sha(output),tool=sha(tmp/"local-lifecycle.mjs"))
print("CHECK_RECEIPT",json.dumps(meta,separators=(",",":")),flush=True)
(out/"result.json").write_bytes(json.dumps(meta).encode())
