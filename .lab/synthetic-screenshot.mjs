// Synthetic native host and original extension controls. No Desktop profile or RPC service.
import {writeFileSync,readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const html=`<!doctype html><html lang=en><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1"><style>
:root{--bg:#f0f2f5;--paper:#fff;--ink:#19202d;--hint:#526172;--line:#d4dae0;--btn:#f4f6f9;--accent:#0b6859;color-scheme:light}
:root.dark{--bg:#15181c;--paper:#252a30;--ink:#ecf0f6;--hint:#b7c1cb;--line:#48505c;--btn:#30363f;--accent:#71daca;color-scheme:dark}
body{margin:0;padding:26px 30px;background:var(--bg);color:var(--ink);font-family:Arial,sans-serif}
header{font-size:13px;font-weight:600;letter-spacing:.5px;color:var(--hint)}
h1{font-size:24px;letter-spacing:-.7px;margin:9px 0 18px}
section{margin-top:20px}
h2{font-size:14px;font-weight:600;margin:0 0 8px;display:flex;gap:10px} h2 b{color:var(--accent)}
.card{background:var(--paper);border:1px solid var(--line);border-radius:17px;padding:18px 16px 12px;min-height:74px}
.prompt{color:var(--hint);font-size:15px;margin:0 0 18px}
[data-codex-composer-root]>div{align-items:center;gap:8px;min-height:32px}
[data-codex-composer-root] span[style*="relative"]{align-items:center;min-height:32px}
[data-codex-composer-root] span[style*="hidden"]{font:14px Arial;padding:0 16px}
button[data-composer-navigation-target],button[aria-label=Send],.plus{color:var(--ink);background:var(--btn);border:0;border-radius:20px;font:14px Arial;padding:6px 12px;white-space:nowrap}
button[aria-label=Send]{color:var(--paper);background:var(--ink);font-weight:bold}
[data-codex-composer-root] button[data-composer-navigation-target]{width:100%}
[data-codex-composer-root] .plus{font-size:18px;padding:3px 10px}
.trailing{margin-left:auto;gap:6px;align-items:center}
footer{margin:14px 0 0;color:var(--hint);font-size:12px}
</style>
<body><script>if(location.search.includes('dark'))document.documentElement.classList.add('dark')</script>
<header>CODEXHOST RENDERER &nbsp; / &nbsp; SYNTHETIC DESKTOP FIXTURE</header><h1>Switch back to native Codex</h1>
<script>
function show(label,arm){
 let s=document.createElement('section');s.innerHTML='<h2><b>'+label+'</b> '+arm+'</h2><div class="card"><p class="prompt">Ask anything</p></div>';document.body.append(s);
 const fixture=window.launchFixture(true,false,false,true),x=fixture.x;
 x.nativePermissionButton.textContent=x.permissionFit.sizer.textContent;
 x.nativeModelButton.textContent=x.modelFit.sizer.textContent;
 x.leadingContents.firstElementChild.classList.add('plus');x.sendButton.textContent='↑';x.trailingActions.classList.add('trailing');
 s.querySelector('.card').append(x.composer);
 fixture.render(false);fixture.render(true);fixture.render(false);
 fixture.host(false);fixture.reconcile();
}
</script>
<script src="composer-upstream.js"></script><script>show("Before","Original renderer")</script>
<script src="composer-restored.js"></script><script>show("After","Updated renderer")</script>
<footer>Same native controls, shown by the host after switching. Synthetic data, no account or model connected.</footer>
</body></html>`;
const root=resolve('.lab');
writeFileSync(join(root,'demo.html'),html);
for(let theme of ['light','dark']){
 const out=join(root,'native-'+theme+'.png');
 const args=['--headless=new','--hide-scrollbars','--no-first-run','--no-default-browser-check','--user-data-dir='+mkdtempSync(join(tmpdir(),'synthetic-profile-')),'--window-size=840,478','--screenshot='+out,'--virtual-time-budget=1200',pathToFileURL(join(root,'demo.html')).href+'?'+theme];
 const p=spawnSync('google-chrome',args,{timeout:30000,encoding:'utf8'});
 if(p.status!==0)throw Error('Screenshot unavailable '+p.status+' '+p.stderr.slice(0,720));
 const raw=readFileSync(out),b64=raw.toString('base64');
 console.log('PNG',theme,raw.length,b64.length,execFileSync('git',['hash-object',out],{encoding:'utf8'}).trim());
 for(let i=0;i<b64.length;i+=3000)console.log('DEMO',theme,i,b64.slice(i,i+3000));
}
