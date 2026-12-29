import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync} from 'node:fs';
import {extname} from 'node:path';
const files=execFileSync('git',['ls-files','-z'],{maxBuffer:16*1024*1024}).toString().split('\0').filter(p=>p&&!p.startsWith(".lab/")&&!p.startsWith(".github/"));
const rules={
 process:/\b(?:execFileSync|execSync|spawnSync|spawn|spawnSync|execFile|Command::new|CreateProcess\w*|TerminateProcess|taskkill|Stop-Process|CloseHandle|WaitForSingleObject|killpg|ChildProcess|new Worker|std::process::exit|\.kill)\s*(?:\(|::|!|\b)/i,
 shell:/\b(?:explorer(?:\.exe)?|Shell_TrayWnd|Progman|WorkerW|IApplicationActivationManager|RestartManager|Dwm\w+|taskbar|FindWindow\w*|EnumWindows|SetWindowPos|ShellExecute\w*|SendMessageTimeout\w*|WM_CLOSE|PostMessage\w*)\b/i,
 windows:/\b(?:windowsHide|windowsVerbatimArguments|win32|cfg\(windows\)|process_group|CREATE_NO_WINDOW|JOB_OBJECT|JobObject|NamedPipe|CreateFileW|MoveFileExW|FlushFileBuffers|FILE_SHARE_DELETE|FileExt::|LockFileEx|powerMonitor|powerSaveBlocker|WM_POWERBROADCAST|sleep|resume|suspend|wake)\b/,
 io:/\b(?:readFileSync|readdirSync|openSync|lstatSync|statSync|writeFileSync|renameSync|realpathSync|mkdirSync|rmSync|existsSync|fsyncSync|copyFileSync|spawnSync|execFileSync|execSync|read_to_string|read_dir|fs::read)\b/,
 durability:/\b(?:sync_all|sync_data|fsync|fdatasync|LOCK_EX|sync_directory|rename|replace_file|synchronous|wal_checkpoint|busy_timeout|journal_mode|transaction|commit|create_new|fileLock|withFileLock|flush)\b/i,
 history:/\b(?:jsonl|rollout|rollouts|timeline|thread\/read|thread\/turns\/list|thread\/items\/list|thread\/resume|readHistory|readThread|readTurns|readline|createReadStream|readSnapshot|read_to_end|loadAll|readAll)\b/i,
 serialization:/\b(?:JSON\.(?:stringify|parse)|structuredClone|parseJson|serde_json::(?:from_str|from_slice|to_string)|Buffer\.concat|Buffer\.byteLength|TextEncoder|TextDecoder)\b/,
 fullCopy:/\[\s*\.\.\.(?:text|message|input|content|lines|entries|this\.)|Array\.from\(\s*(?:text|input|message)|\b(?:split\((?:['"]{2}|["']\\n)|\.flat\(|\.flatMap\(|\.sort\(|\.toSorted\()/,
 cache:/\b(?:cache|cached|invalidate|invalidated|generation|inFlight|inflight|WeakMap|LRU|ttl|TTL|MAX_\w+|new Map|new Set)\b/,
 ttl:/\b(?:ttlMs|ttl|timeoutMs|cacheMs|expiresAt|staleAt|expiresAtMs|untilMs|Date\.now\(\)|Date\.now|performance\.now\(\))\b/i,
 fanout:/Promise\.(?:all|allSettled)\s*\(|\bfetch\s*\(|\bPromise\.race\(|runWithConcurrencyLimit|pLimit\(|\bRequester\b/,
 timer:/\b(?:setTimeout|setInterval|clearInterval|clearTimeout|\.unref|requestAnimationFrame|cancelAnimationFrame|sleep|queueMicrotask|thread::sleep|pollIntervalMs)\b/,
 listener:/\b(?:addEventListener|removeEventListener|removeAllListeners|removeListener|\.on|\.off|\.once|subscribe|unsubscribe|observe|unobserve|disconnect|watch|unwatch|dispose|AbortController|MessageChannel|BroadcastChannel|WebSocket)\s*\(/,
 browser:/\b(?:pointermove|wheel|scroll|ResizeObserver|MutationObserver|IntersectionObserver|getSelection|getBoundingClientRect|getComputedStyle|offsetWidth|offsetHeight|elementFromPoint|scrollHeight|offsetTop|clientHeight|clientWidth|dataset\.\w+)\b/,
 media:/<img\b|\bnew Image\(|createObjectURL\(|revokeObjectURL\(|\bloading=["']lazy|fetchPriority|\.decode\(\)/,
 scope:/\b(?:sessionStorage|localStorage|visibilitychange|beforeunload|pagehide|pageshow|online|offline|visibilityState|did-fail-load|render-process-gone|child-process-gone|second-instance|will-quit|before-quit|unresponsive)\b/,
 ipc:/\b(?:NamedPipe|namedPipe|ipcMain|ipcRenderer|postMessage|socket|drain|backpressure|connectTimeout|reconnect|replay|cursor|responseGates|pendingRequests|stdout|stderr|stdin|writeQueue|setEncoding)\b/,
};
const total={},groups={},ext={},queue=[],focus={};
let lines=0,source=0,other=0,tests=0,skipped=0;
for(const file of files) {
 let e=extname(file).toLowerCase();ext[e]=(ext[e]||0)+1;
 if(!/\.(?:[cm]?[tj]sx?|rs|cpp|cc|c|h|m|mm|swift|go|rb|ps1|bat|sh|cmd|cs|kt|java|py|css|vue|svelte|html|gradle|kts)$/i.test(file)){other++;continue}
 if(/(?:^|\/)(?:__tests__?|test|tests|fixtures|examples|spec|benchmark|benches|snapshots|node_modules|\.next|\.yarn|third_party|vendor|dist|target)(?:\/|$)|\.(?:test|spec)\.|\.d\.ts$/i.test(file)){tests++;continue}
 if(!lstatSync(file).isFile()){skipped++;continue}
 const rows=readFileSync(file,'utf8').split(/\r?\n/);
 source++;lines+=rows.length;
 const key=file.startsWith("apps/web-ui/packages/")?file.split('/').slice(0,5).join('/'):file.split('/').slice(0,2).join('/');
 const group=groups[key]??={files:0,lines:0};group.files++;group.lines+=rows.length;
 let record={};
 const hits={};
 for(let n=0;n<rows.length;n++){
   const l=rows[n].trim();if(!l||/^(\*|\/\/|\/\*|# )/.test(l))continue;
   for(const [category,re] of Object.entries(rules)){
     if(re.test(l)){(hits[category]??=[]).push(n+1);total[category]=(total[category]||0)+1;group[category]=(group[category]||0)+1}
   }
   if(/(?:taskkill|explorer\.exe|TerminateProcess|WM_CLOSE|RestartManager|Stop-Process|SuspendThread|Shell_TrayWnd|process\.kill|child-process-gone|render-process-gone|\.kill\(\x22SIGKILL|\.kill\(\x27SIGKILL)/i.test(l))console.log("OS_HIT",file,n+1,l.slice(0,145));
 }
 for(const [k,v] of Object.entries(hits))record[k]=v.length;
 const listeners=rows.filter(l=>/addEventListener\(|\.subscribe\(|\.watch\(/.test(l)).length;
 const cancels=rows.filter(l=>/removeEventListener\(|\.unsubscribe\(|\.close\(|\.abort\(|\.dispose\(/.test(l)).length;
 const intervals=rows.filter(l=>/setInterval\(/.test(l)).length;
 const cleared=rows.filter(l=>/clearInterval\(/.test(l)).length;
 const screens=rows.filter(l=>/getBoundingClientRect\(|offsetWidth|offsetHeight|elementFromPoint|scrollHeight|client(?:Width|Height)|getComputedStyle\(/.test(l)).length;
 const motion=rows.filter(l=>/pointermove|wheel|scroll\b|ResizeObserver/.test(l)).length;
 const img=rows.filter(l=>/<img\b|new Image\(/.test(l)).length;
 const lazy=rows.filter(l=>/loading=["']lazy|IntersectionObserver/.test(l)).length;
 const map=rows.filter((_l,i)=>/Promise\.(?:all|allSettled)\(/.test(_l)&&rows.slice(i,i+4).join('\n').includes('.map(')).length;
 const sets=rows.filter(l=>/new (?:Map|Set)\b/.test(l)).length;
 const deletes=rows.filter(l=>/\.(?:delete|clear)\(/.test(l)).length;
 const score={periodic:Math.max(intervals-cleared,0),observer:Math.max(0,listeners-cancels),web:motion?Math.min(motion,screens):0,unbounded:map,images:Math.max(0,img-lazy),retention:Math.max(0,sets-deletes),process:record.process||0,durability:record.durability||0,history:record.history||0,io:record.io||0,parse:record.serialization||0,windows:record.windows||0,ipc:record.ipc||0};
 for(const [label,n] of Object.entries(score))if(n>0)(focus[label]??=[]).push([file,n]);
 if(Object.keys(record).length)queue.push([file,Object.fromEntries(Object.entries(hits).map(([k,v])=>[k,v]))]);
}
console.log("SURVEY",JSON.stringify({tracked:files.length,source,lines,tests,other,skipped,totals:total}));
for(const [k,v] of Object.entries(focus))console.log('FOCUS',k,JSON.stringify(v.sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,35)));
for(const [k,v] of Object.entries(groups))console.log('AREA',k,JSON.stringify(v));
for(const [k,v] of queue)console.log("HITS",k,JSON.stringify(v));
