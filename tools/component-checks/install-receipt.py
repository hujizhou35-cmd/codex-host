"""Check public release lengths, digests and container headers. Installer smoke check on a fresh Windows CI VM. Never start the application."""
import sys,os,hashlib,json,tarfile,zipfile,struct,io,time,re,tempfile
from pathlib import Path,PurePosixPath
from urllib.parse import urlsplit
from urllib.request import build_opener,ProxyHandler,HTTPRedirectHandler
from urllib.error import URLError

root=Path("tools/component-checks")
key=sys.argv[1]
plan=json.loads((root/"requests/assets04.json").read_bytes())
v=plan["items"][key]
fname=v["file"]
assert v["tag"] in ("v0.66.0","v0.67.0") and fname in ["codexhost-"+v["tag"][1:]+"-"+suffix for suffix in ("windows-x64.exe","linux-x64.tar.gz","android.apk")]
assert re.fullmatch("[0-9a-f]{64}",v["sha256"]) and 0<v["size"]<=250000000
assert os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted"
assert os.name=="nt" and os.environ.get("GITHUB_REPOSITORY")=="hujizhou35-cmd/codex-host"
assert key in ("0660-windows","0670-windows") and fname.endswith("-windows-x64.exe")
assert plan["id"]=="assets04"
url="https://github.com/BytePioneer-AI/codex-host/releases/download/"+v["tag"]+"/"+fname
class Safe(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        dest=urlsplit(newurl)
        if dest.scheme!="https" or dest.hostname not in ("github.com","release-assets.githubusercontent.com","objects.githubusercontent.com","github-releases.githubusercontent.com") or dest.username or dest.password or dest.port not in (None,443):
            raise RuntimeError("unexpected redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
reader=build_opener(ProxyHandler({}),Safe())
data=io.BytesIO()
for turn in range(3):
    try:
        data.seek(0)
        data.truncate()
        with reader.open(url,timeout=50) as source:
            while True:
                b=source.read(1024*1024)
                if not b:break
                data.write(b)
                assert data.tell()<=v["size"]
        break
    except (OSError,URLError) as exc:
        print("FETCH",turn,type(exc).__name__)
        if turn==2:raise RuntimeError("download failed") from None
        time.sleep(1+turn)
assert data.tell()==v["size"] and hashlib.sha256(data.getbuffer()).hexdigest()==v["sha256"]
data.seek(0)

import subprocess,platform,stat,ctypes,winreg
base=Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
assert base.is_dir() and platform.machine().upper() in ("AMD64","X86_64")
assert not (Path(os.environ["LOCALAPPDATA"])/"Programs/codexhost").exists()
for check in [winreg.HKEY_CURRENT_USER,winreg.HKEY_LOCAL_MACHINE]:
    try:
        probe=winreg.OpenKey(check,r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{8A7B4E80-A650-4D47-9D05-8D4D7F13E67E}_is1")
    except FileNotFoundError:continue
    else:
        probe.Close()
        raise RuntimeError("expected a clean VM")
scratch=Path(tempfile.mkdtemp(prefix="package-check-",dir=base)).resolve()
assert scratch.parent==base and not list(scratch.iterdir())
destination=scratch/"product"
exe=scratch/fname
with exe.open("xb") as f:f.write(data.getbuffer())
assert hashlib.sha256(exe.read_bytes()).hexdigest()==v["sha256"]
assert not destination.exists()
env={k:os.environ[k] for k in ("SystemRoot","SystemDrive","WINDIR","ProgramFiles","ProgramFiles(x86)","ProgramData","ComSpec","PATHEXT","PROCESSOR_ARCHITECTURE","NUMBER_OF_PROCESSORS","USERPROFILE","APPDATA","LOCALAPPDATA") if k in os.environ}
env.update(TEMP=str(scratch),TMP=str(scratch),PATH=os.path.join(os.environ["SystemRoot"],"System32"),DO_NOT_TRACK="1",CODEXHOST_TELEMETRY="0")
assert not any(re.search("TOKEN|KEY|PASSWORD|SECRET|GITHUB|PROXY|RUNNER",n) for n in env)
start=time.monotonic()
cmd=[str(exe),"/VERYSILENT","/SP-","/SUPPRESSMSGBOXES","/NORESTART","/NOCLOSEAPPLICATIONS","/NORESTARTAPPLICATIONS","/DIR="+str(destination)]
q=subprocess.run(cmd,env=env,cwd=scratch,timeout=190,capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
elapsed=time.monotonic()-start
assert q.returncode==0,("installer",q.returncode)
assert destination.resolve(strict=True)==destination
assert all((destination/k).is_file() for k in ("bin/codexhost.exe","runtime/node.exe","libexec/codexhost-updater.exe"))
fn=ctypes.WinDLL('kernel32',use_last_error=True).GetCompressedFileSizeW
fn.argtypes=[ctypes.c_wchar_p,ctypes.POINTER(ctypes.c_uint32)];fn.restype=ctypes.c_uint32
items=[]
groups={}
seen=set()
for item in sorted(destination.rglob("*")):
    entry=item.lstat()
    assert not (entry.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)
    assert item.resolve().is_relative_to(destination)
    if not item.is_file():continue
    rel=item.relative_to(destination)
    group="/".join(rel.parts[:2]) if len(rel.parts)>2 else rel.parts[0] if len(rel.parts)>1 else "root"
    if not re.fullmatch("[a-zA-Z0-9_./-]{1,95}",group):group="other"
    high=ctypes.c_uint32()
    low=fn(str(item),ctypes.byref(high))
    assert low!=0xffffffff
    disk=(high.value<<32)|low
    pair=(entry.st_dev,entry.st_ino)
    assert pair not in seen
    seen.add(pair)
    items.append([rel.as_posix(),entry.st_size,disk])
    total=groups.setdefault(group,[0,0,0])
    for i,k in enumerate((1,entry.st_size,disk)):total[i]+=k
r=dict(key=key,file=fname,sha256=v["sha256"],bytes=v["size"],vm=platform.platform(),revision=os.environ.get("ImageVersion"),files=len(items),fileBytes=sum(e[1] for e in items),allocated=sum(e[2] for e in items),layout=groups if len(groups)<42 else {},inventory=hashlib.sha256(json.dumps(items).encode()).hexdigest(),installSeconds=round(elapsed,3),attempt=turn+1,script=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),checked=True)
Path("release-info").mkdir(exist_ok=True)
result=json.dumps(r,separators=(",",":"),sort_keys=True)
Path("release-info/record.json").write_text(result+"\n")
print("INSTALLED_PACKAGE",result)
