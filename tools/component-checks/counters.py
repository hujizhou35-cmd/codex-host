import ctypes as c
import json, os, pathlib, subprocess, sys, time, hashlib
from ctypes import wintypes as w
K=c.WinDLL("kernel32",use_last_error=True)
P=c.WinDLL("psapi",use_last_error=True)
U=c.c_size_t
class Mem(c.Structure):
    _fields_=[("cb",w.DWORD),("faults",w.DWORD)]+[(k,U) for k in ["peakWS","ws","peakPaged","paged","peakNonPaged","nonPaged","page","peakPage","private"]]
class IO(c.Structure):
    _fields_=[(k,c.c_ulonglong) for k in ["reads","writes","other","rbytes","wbytes","obytes"]]
class Entry(c.Structure):
    _fields_=[(k,w.DWORD) for k in ["size","use","tid","pid","base","delta","flags"]]
root=pathlib.Path(os.environ["HOME"])
node,worker=sys.argv[1:]
handle=None
def threads(pid):
    K.CreateToolhelp32Snapshot.restype=w.HANDLE
    snapshot=K.CreateToolhelp32Snapshot(4,0)
    if snapshot in (None,c.c_void_p(-1).value): return None
    try:
        x=Entry()
        x.size=c.sizeof(x)
        ok=K.Thread32First(w.HANDLE(snapshot),c.byref(x))
        n=0
        while ok:
            if x.pid==pid: n+=1
            ok=K.Thread32Next(w.HANDLE(snapshot),c.byref(x))
        return n
    finally:
        K.CloseHandle(w.HANDLE(snapshot))
p=subprocess.Popen([node,"--permission","--allow-fs-read="+os.getcwd(),"--allow-fs-read="+str(root),
                    "--allow-fs-read="+str(pathlib.Path(worker).parent),"--allow-fs-write="+str(root),worker])
start=time.monotonic()
K.OpenProcess.restype=w.HANDLE
handle=K.OpenProcess(0x0410,False,p.pid)
try:
    assert handle
    h=w.HANDLE(handle)
    while p.poll() is None:
        mem=Mem()
        mem.cb=c.sizeof(mem)
        io=IO()
        handles=w.DWORD()
        if P.GetProcessMemoryInfo(h,c.byref(mem),mem.cb) and K.GetProcessIoCounters(h,c.byref(io)) and K.GetProcessHandleCount(h,c.byref(handles)):
            row=dict(elapsed=time.monotonic()-start,pid=p.pid,handles=handles.value,threads=threads(p.pid),
                     ws=mem.ws,private=mem.private,faults=mem.faults,readOps=io.reads,writeOps=io.writes,readBytes=io.rbytes,writeBytes=io.wbytes)
            line=json.dumps(row,separators=(",",":"))
            with (root/"counter.ndjson").open("a",encoding="utf8") as f:f.write(line+"\n")
            print("WIN "+line,flush=True)
        if time.monotonic()-start>14700: raise TimeoutError("test deadline")
        try: p.wait(timeout=30)
        except subprocess.TimeoutExpired: pass
    assert p.returncode==0
finally:
    if handle: K.CloseHandle(w.HANDLE(handle))
    if p.poll() is None:
        p.terminate()
        p.wait(timeout=10)
