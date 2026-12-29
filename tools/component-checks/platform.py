"""Locked builds only, no package publication or application startup."""
import hashlib,json,os,sys,time,tempfile,subprocess,platform,pathlib,shutil
from pathlib import Path
kind,version=sys.argv[1:]
plan=json.loads(Path("tools/component-checks/requests/platform01.json").read_bytes())
base=plan["source"]
assert base=="d5a11211cdd90be5ae08b8c52f22a4ced0b6cdbd" and kind in ("lock","platform")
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

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def call(cmd,cwd=work,context=env,limit=480):
    q=subprocess.run(cmd,cwd=cwd,env=context,capture_output=True,timeout=limit)
    text=q.stdout.decode("utf8","replace").replace("\r\n","\n")
    if q.returncode:
        if "LOCK_RECEIPT" in text:print(text.strip())
        print("CHECK_FAILURE",Path(str(cmd[0])).name,q.returncode,flush=True)
        raise RuntimeError("component check failed")
    return text
assert call(["git","rev-parse","HEAD"]).strip()==base
meta=dict(revision=base,kind=kind,system=platform.system(),image=os.environ.get("ImageVersion"),arch=platform.machine(),script=sha(Path(__file__)))
if kind=="lock":
    assert version in plan["versions"]
    node=shutil.which("node")
    assert call([node,"--version"]).strip()=="v"+version
    files=tmp/"fixture"
    files.mkdir()
    source=work/plan["lock"]
    shutil.copyfile(source,files/"lock-file.mts")
    shutil.copyfile("tools/component-checks/locking.mjs",files/"locking.mjs")
    assert sha(source)==sha(files/"lock-file.mts")
    assigned={k:v for k,v in env.items() if k not in ("PATH","RUSTUP_HOME","CARGO_HOME")}
    msg=call([node,"--permission","--experimental-strip-types","--allow-fs-read="+str(tmp),"--allow-fs-write="+str(tmp),str(files/"locking.mjs")],cwd=tmp,context=assigned,limit=45)
    row=json.loads(next(x.split(" ",1)[1] for x in msg.splitlines() if x.startswith("LOCK_RECEIPT ")))
    assert row["ok"] and row["published"]==row["collisions"]==row["kept"]==plan["samples"]
    meta.update(summary=row,checked=sha(source))
else:
    assert windows and version=="1.97.1"
    src=work/plan["win"]
    assert call(["git","rev-parse","HEAD:"+plan["win"]]).strip()==plan["target"]
    compiler=call(["rustc","--version"]).strip()
    assert compiler.startswith("rustc "+version+" ")
    call(["cargo","fetch","--locked","--target","x86_64-pc-windows-msvc"])
    env.update(CARGO_NET_OFFLINE="true",RUST_TEST_THREADS="1")
    name="windows_desktop::tests::activation_does_not_take_ownership_of_a_preexisting_process"
    tests=[]
    for i in range(3):
        t=time.monotonic()
        msg=call(["cargo","test","--frozen","-p","codexhost-platform","--lib",name,"--","--exact","--test-threads=1"],limit=560)
        assert ("test "+name+" ... ok") in msg and "1 passed; 0 failed; 0 ignored" in msg
        tests.append(round(time.monotonic()-t,3))
    meta.update(compiler=compiler,checked=sha(src),lock=sha(work/"Cargo.lock"),checks=len(tests),commandSeconds=tests)
print("COMPONENT_OK",json.dumps(meta,separators=(",",":")),flush=True)
(out/"result.json").write_text(json.dumps(meta))
