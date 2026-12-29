// Collect visibility transitions with the existing Desktop-shaped fixture and real Renderer entry points.
import { readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { JSDOM } from "jsdom";
import { strict as assert } from 'node:assert';
import { tailwindEsbuildPlugin } from '../packages/renderer-extension/scripts/tailwind-esbuild-plugin.mjs';
process.on("uncaughtException",e=>{ console.error("RENDER_FAIL",String(e?.stack??e).slice(0,1400));process.exit(1);});
const arm=process.argv[2];
const root=resolve('packages/renderer-extension');
const file=readFileSync(root+'/test/renderer-native-fit-wrapper.test.ts','utf8').replaceAll('\r\n','\n');
const start=file.indexOf('function attachPermissionFiber('),end=file.indexOf('beforeEach(() =>');
if(start<0||end<start)throw Error('fixture changed');
const helper=file.slice(start,end).replaceAll("vi.fn()","(() => {})").replace('  const control = mountComposerAgentControl(',`
  if((options as any).startingHidden){
    for (const b of [nativePermissionButton,nativeModelButton]){
      b.hidden=true;b.setAttribute("aria-hidden","true");
    }
  }
  const control = mountComposerAgentControl(`);
const entry=`
import { mountComposerAgentControl,renderComposerAgentControl,reconcileComposerNativeControls,disposeComposerAgentControl } from './src/renderer-composer-dom.ts';
`+helper+`
function open(startingHidden,context,voice,nested) {
  let x=mountFitComposer({startingHidden,withContextUsage:context,withVoiceButton:voice,nestedSendWrapper:nested} as any);
  const buttons=[x.nativePermissionButton,x.nativeModelButton];
  const host=(hidden,aria=hidden?"true":null)=>{
    for(const b of buttons){
      b.hidden=hidden;
      if(aria===null)b.removeAttribute("aria-hidden");
      else b.setAttribute("aria-hidden",aria);
    }
  };
  const reconcile=(away=false)=>reconcileComposerNativeControls(x.control,away,away);
  const render=(away=false)=>renderComposerAgentControl(x.control,{agent:away?"claude-code":"codex",phase:"ready"},"ready",false);
  const read=()=>buttons.map(b=>[b.hidden,b.getAttribute('aria-hidden')]);
  return {x,buttons,host,reconcile,render,read,dispose:()=>disposeComposerAgentControl(x.control)};
}
window.launchFixture=open;
`;
const out=await build({absWorkingDir:root,stdin:{contents:entry,resolveDir:root,loader:'ts',sourcefile:'visibility-lab.ts'},bundle:true,format:'iife',target:'es2024',platform:'browser',write:false,minify:true,loader:{'.png':'dataurl','.svg':'dataurl','.css':'text'},plugins:[tailwindEsbuildPlugin()]});
const code=out.outputFiles[0].text;
writeFileSync('.lab/composer-'+arm+'.js',code);
const dom=new JSDOM("<!DOCTYPE html><html lang='en'><body></body></html>",{url:"https://example.invalid/",runScripts:"outside-only",pretendToBeVisual:true});
const w=dom.window;
w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.structuredClone=structuredClone;
w.ResizeObserver=class {observe(){} unobserve(){} disconnect(){}};
w.eval(code);
const good=(v,hidden,aria=hidden?'true':null)=>v.every(([h,a])=>h===hidden&&a===aria);
const measure={};
for(const path of ['native-show','native-hide','return-show','return-hidden','dispose-visible','later-aria','external','unchanged']){
  let wrong=0,failedButtons=0;let example;
  for(let i=0;i<10;i++){
    const hidden=['native-show','return-show','dispose-visible'].includes(path);
    const all=Array.from({length:3+i%3},(_,n)=>w.launchFixture(hidden,n%2===0,i%2===1,n%3===0));
    let failed=false;
    for(let j=0;j<all.length;j++){
      const f=all[(i+j)%all.length];
      let expectHidden=false,expectAria=null;
      f.render(false);
      if(path==='native-show'){f.host(false);f.reconcile();}
      if(path==='native-hide'){f.host(true);f.reconcile();expectHidden=true;expectAria='true';}
      if(path==='return-show'){f.render(true);f.render(false);f.host(false);f.reconcile();}
      if(path==='return-hidden'){f.host(true);f.render(true);f.render(false);expectHidden=true;expectAria='true';}
      if(path==='dispose-visible'){f.host(false);f.dispose();}
      if(path==='later-aria'){f.host(false,'false');f.render(true);f.render(false);expectAria='false';}
      if(path==='external'){f.render(true);f.reconcile(true);expectHidden=true;expectAria='true';}
      if(path==='unchanged'){f.render(true);f.render(false);f.reconcile();}
      const read=f.read();if(!good(read,expectHidden,expectAria)){failed=true;failedButtons+=read.filter(b=>!good([b],expectHidden,expectAria)).length;example??=read;}
      if(path!=='dispose-visible')f.dispose();
      f.x.composer.remove();
    }
    wrong+=Number(failed);
  }
  console.log('VISIBILITY',arm,path,JSON.stringify({rounds:10,wrong,failedButtons,example}));measure[path]=wrong;
}
dom.window.close();
for(const [path,count] of Object.entries(measure)){
  const preserved=['unchanged','external'].includes(path);
  if(arm!=='inspect')assert.equal(count,preserved||['fixed','restored'].includes(arm)?0:10,path);
}
