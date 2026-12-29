import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const paths=execFileSync('git',['ls-files','-z'],{encoding:'utf8',maxBuffer:16<<20}).split('\0').filter(Boolean);
const packages=new Map();
const focus=/\b(?:explorer(?:\.exe)?|taskkill(?:\.exe)?|TerminateProcess|Stop-Process|WM_CLOSE|WM_QUIT|ShowWindow|takeSteered|acceptSteered|preventAutomaticStart|blockedItemIds|externalQueue\.restore|externalQueue\.clear)\b/i;
for(const path of paths){
  if(!/\.(?:[cm]?[tj]sx?|rs|kt|swift|ps1|bat|md|proto|html|sh|toml|go|py)$/.test(path)||path.includes('node_modules/'))continue;
  const dir=path.slice(0,path.lastIndexOf('/')+1);
  if(!packages.has(dir))packages.set(dir,[]);
  packages.get(dir).push(path.slice(dir.length));
  if(!/^(?:apps|packages|crates|scripts|plugins)\//.test(path)||/\.test\.|\/test[s]?\/|\.md$|\/fixture/.test(path))continue;
  const src=readFileSync(path,'utf8');
  if(src.length>1600000)continue;
  if(focus.test(src))src.split('\n').forEach((l,i)=>{if(focus.test(l))console.log('REF',path+':'+(i+1),l.trim().slice(0,155))});
}
console.log('TRACKED',paths.length,'dirs',packages.size);
for(const [dir,files] of packages) {
  for(let i=0;i<files.length;i+=12)console.log('FILES',JSON.stringify([dir,files.slice(i,i+12)]))
}
