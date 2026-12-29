"""Check public release lengths, digests and container headers. Do not launch a package."""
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
assert not any(re.search("TOKEN|KEY|PASSWORD|SECRET|GITHUB",n) for n in os.environ)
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
r={"key":key,"file":fname,"bytes":v["size"],"sha256":v["sha256"],"format":None,"trial":turn+1,"checked":False,"expanded":None,"script":hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
entries=[]
if fname.endswith(".tar.gz"):
    with tarfile.open(mode="r|gz",fileobj=data) as tar:
        for item in tar:
            if item.isfile():entries.append((item.name,item.size))
            assert len(entries)<200000
    r["format"]="tar.gz"
elif fname.endswith(".apk"):
    with zipfile.ZipFile(data) as apk:
        entries=[(e.filename,e.file_size) for e in apk.infolist() if not e.is_dir()]
        assert any(p=="AndroidManifest.xml" for p,n in entries)
        assert sum(n for p,n in entries)<500000000 and apk.testzip() is None
    r["format"]="apk"
else:
    raw=data.getvalue()
    assert raw.startswith(b"MZ")
    pe=struct.unpack_from("<I",raw,60)[0]
    assert raw[pe:pe+4]==b"PE\0\0"
    machine,count=struct.unpack_from("<HH",raw,pe+4)
    headers=pe+24+struct.unpack_from("<H",raw,pe+20)[0]
    assert 0<count<100 and machine in (0x14c,0x8664)
    sections=[struct.unpack_from("<II",raw,headers+40*i+16) for i in range(count)]
    end=max(a+b for a,b in sections)
    assert end<=len(raw)
    versions=sorted(set(m.group().decode("ascii") for m in re.finditer(rb"Inno Setup Setup Data \([.0-9a-zA-Z -]{3,25}\)",raw)))
    r.update(format="pe",containerMachine=machine,sections=count,afterSections=len(raw)-end,versions=versions)
if entries:
    groups={}
    for name,size in entries:
        p=PurePosixPath(name)
        assert not p.is_absolute() and ".." not in p.parts and size>=0
        part=p.parts[1] if fname.endswith(".tar.gz") and len(p.parts)>1 else p.parts[0]
        if not re.fullmatch("[a-zA-Z0-9_.+-]{1,80}",part):part="misc"
        stats=groups.setdefault(part,[0,0])
        stats[0]+=1
        stats[1]+=size
    r.update(files=len(entries),expanded=sum(size for _,size in entries),groups=groups if len(groups)<50 else None)
assert r["format"]=="pe" or len(entries)>0
r["checked"]=True
Path("release-info").mkdir(exist_ok=True)
record=json.dumps(r,separators=(",",":"),sort_keys=True)
Path("release-info/record.json").write_text(record+"\n")
print("PACKAGE",record)
