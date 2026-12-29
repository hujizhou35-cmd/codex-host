// Static illustration only. Use the actual dialog, tokens and locale. No account, RPC, browser events or client data.
import {build} from "esbuild";
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const src=resolve("apps/web-ui/packages/client/ui-codexhost/src/client");
const raw=readFileSync(join(src,"ProjectNotesDialog.tsx"),"utf-8");
const root=resolve(".lab/demo");
mkdirSync(root,{recursive:true});
const pages=[["light",880,720,"browse"],["dark",880,720,"review"],["phone",390,780,"browse"],["night",390,780,"review"],["edit",880,720,"edit"]];
const notes=[{id:"a",text:"Keep the reference dataset unchanged. Run comparisons in a separate folder.",kind:"decision",savedAt:Date.UTC(2026,11,9,11)},{id:"b",text:"The first five trials completed. Next, compare all five response times.",kind:"summary",savedAt:Date.UTC(2026,11,8,13)}];
const label="Data review · 7f942ceb";
const draft={id:"c",kind:"decision",text:"Keep the reference dataset unchanged. Run comparisons in a separate folder."};
for(const mode of ["browse","review","edit"]){
 let code=raw.replace(/useState<ProjectNotesPage>\(\)/,'useState<ProjectNotesPage>('+JSON.stringify({items:notes})+')')
    .replace(/useState<View>\("browse"\)/,'useState<View>("'+mode+'")')
    .replace(/useState<Saved>\([\s\S]*?\);/,'useState<Saved>('+JSON.stringify(draft)+');');
 if(!code.includes('useState<View>("'+mode+'")')||!code.includes('useState<ProjectNotesPage>({'))throw Error("Cannot seed illustration");
 const theme=resolve("apps/web-ui/packages/client/ui-theme/src/styles");
 const styles=["base","design-platform","focus","gradient-shadow-text","scrollbar"].map(k=>'import '+JSON.stringify(join(theme,k+".css"))+';').join("\n");
 code+= '\n'+styles+'\nimport {createRoot} from "react-dom/client";\nimport en from "./locales/en.json";\nconst translate=(key,attrs)=>en[key]?.replace("{title}",attrs?.title??"");\ncreateRoot(document.getElementById("root")).render(<ProjectNotesDialog t={translate} title="Field study" choices={[{value:"current",label:'+JSON.stringify(label)+'},{value:"other",label:"Experiment log · 0af4b712"}]} target={{threadId:"current",workspaceId:"codex-project:synthetic"}} closeNotes={()=>{}} />);';
 const options={
  stdin:{contents:code,loader:"tsx",resolveDir:src,sourcefile:'ProjectNotesDialog.tsx'},
  outfile:join(root,mode+".js"),bundle:true,platform:"browser",jsx:"automatic",minify:true,legalComments:"none",
  define:{"process.env.NODE_ENV":'"production"',"process.versions.node":'"0.0.0"',"process.execArgv":"[]","process.env.CORDIS_SHARED":"undefined"},
  plugins:[{name:"primitives",setup(b){
    b.onResolve({filter:/^@deepseek-ai\/dsh-client-ui-primitives$/},()=>({path:'atoms',namespace:'illustration'}));
    b.onLoad({filter:/.*/,namespace:'illustration'},()=>({resolveDir:resolve('apps/web-ui/packages/client/ui-primitives/src'),contents:['Button','SelectField','Modal','Textarea'].map(n=>'export { '+n+' } from "./'+n+'.tsx";').join("\n")}));
    b.onLoad({filter:/\.module\.css$/},({path})=>({contents:readFileSync(path,'utf8'),loader:"local-css"}));
  }}],
  loader:{".woff2":"file",".woff":"file",".svg":"file",".png":"file",".ttf":"file",".wasm":"file"}};
 await build(options);
}
for(const [tag,width,height,mode] of pages){
 const dark=tag==="dark"||tag==="night";
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="'+mode+'.css"><body '+(dark?'data-ds-dark-theme':'')+' style="background:var(--dsw-alias-bg-base);font:var(--dsw-font-s-14);color:var(--dsw-alias-label-primary)"><div id="root"></div><script>window.onerror=(m)=>document.body.textContent=m;</script><script src="'+mode+'.js"></script><script>setTimeout(()=>document.getAnimations().forEach(a=>{if(a.effect.getTiming().iterations===1) a.finish()}),550)</script></body></html>';
 const file=join(root,tag+'.html');writeFileSync(file,html);
 const out=join(root,tag+'.png');
 const args=['--headless=new','--run-all-compositor-stages-before-draw','--hide-scrollbars','--no-first-run','--no-default-browser-check','--user-data-dir='+mkdtempSync(join(tmpdir(),'synthetic-profile-')),'--window-size='+width+','+height,'--screenshot='+out,'--virtual-time-budget=1800',pathToFileURL(file).href];
 const p=spawnSync('google-chrome',args,{timeout:30000,encoding:'utf8'});
 if(p.status!==0)throw Error('Screenshot unavailable '+p.status+' '+p.stderr.slice(0,720));
 const png=readFileSync(out),b64=png.toString('base64');
 console.log('PNG',tag,png.length,b64.length,execFileSync('git',['hash-object',out],{encoding:'utf8'}).trim());
 for(let i=0;i<b64.length;i+=3000)console.log('DEMO',tag,i,b64.slice(i,i+3000));
}