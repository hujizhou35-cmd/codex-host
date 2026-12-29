// No service, all options are local synthetic records.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ModelSelect} from './apps/web-ui/packages/client/ui-model-selection/src/client/ModelSelect.tsx';
const mount=document.getElementById('panel'),root=createRoot(mount);
const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const label=i=>'Choice '+String(i).padStart(3,'0'),value=i=>'sample-'+String(i).padStart(3,'0');
const trigger=()=>mount.querySelector('button[aria-haspopup="menu"]');
const rows=()=>Array.from(document.querySelectorAll('button[role="menuitemradio"][title][id*="-model-"]'));
const focus=()=>document.querySelector('input[role="searchbox"]');
const showing=e=>{
 if(!e||!e.isConnected||!e.getClientRects().length)return false;
 const r=e.getBoundingClientRect(),s=getComputedStyle(e);
 return r.height>0&&r.width>0&&r.top<innerHeight&&r.bottom>0&&r.left<innerWidth&&r.right>0&&s.visibility==='visible'&&s.display!=='none';
};
let state,selected=[],loads=0,edits=0,ready=false;
const subs=new Set(),directory={subscribe(fn){subs.add(fn);return()=>subs.delete(fn)},getSnapshot:()=>state};
const select=async record=>{
 selected.push([record.provider,record.model]);state={...state,current:record};
 for(const f of Array.from(subs))f();
 return {ok:true};
};
const translate=(key,params)=>params?.model??key;
const render=locked=>flushSync(()=>root.render(<ModelSelect locked={locked} available={true} directory={directory} load={()=>{loads++;return Promise.resolve()}} select={select} t={translate}/>));
const delay=async(label,limit,test,start)=>{
 let consecutive=0;
 for(let count=1;count<=limit;count++){
   await next();
   consecutive=test()?consecutive+1:0;
   if(consecutive===2)return {ms:performance.now()-start,count};
 }
 throw Error(label)
};
let openedAt,typedAt,chosenAt;
window.inspectScene=async({n,rank})=>{
 if(ready)throw Error('MOUNT');
 const models=Array.from({length:n},(_,i)=>({id:value(i+1),name:label(i+1)}));
 state={status:'ready',current:null,routable:null,boundHarnessId:null,isBlank:true,pending:null,error:null,
   groups:[{id:'pi',name:'Synthetic',models}],harnesses:[],failures:[],notInstalled:[],preferencesAvailable:false};
 const begin=performance.now();render(true);
 const t=trigger();if(!t?.disabled)throw Error('LOCK');
 t.click();await next();await next();
 if(t.getAttribute('aria-expanded')!=='false'||rows().length||selected.length)throw Error('LOCK');
 render(false);
 const unlocked=await delay('UNLOCK',60,()=>!trigger()?.disabled&&showing(trigger()),begin);
 ready=true;
 const start=ev=>{
   if(ev.target.closest('button[aria-haspopup="menu"]'))openedAt=performance.now();
   if(ev.target.closest('button[role="menuitemradio"]'))chosenAt=performance.now();
 };
 document.addEventListener('click',start,true);
 document.addEventListener('input',()=>{typedAt=performance.now();edits++},true);
 window.expanded=async()=>{
   const open=await delay('MENU',90,()=>trigger()?.getAttribute('aria-expanded')==='true'&&showing(focus())&&rows().length===n&&showing(rows()[0]),openedAt);
   const choices=rows().map(t=>t.title);
   if(!choices.every((v,i)=>v===label(i+1)))throw Error('ORDER');
   return {open,count:choices.length,searchFocused:document.activeElement===focus(),nodes:document.getElementsByTagName('*').length};
 };
 window.filtered=()=>delay('FILTER',90,()=>{let a=rows();return a.length===1&&a[0].title===label(rank)&&showing(a[0])},typedAt);
 window.chosen=async()=>{
   const choose=await delay('APPLY',90,()=>trigger()?.title===label(rank)&&trigger().getAttribute('aria-expanded')==='false'&&showing(trigger()),chosenAt);
   if(loads||!edits||selected.length!==1||selected[0][0]!=='pi'||selected[0][1]!==value(rank)||document.getElementById('scratch').value!=='untouched')throw Error('MISMATCH');
   const clean=await delay('DISMISS',90,()=>!focus()&&!rows().length,chosenAt);
   return {choose,clean,loads,edits,calls:selected.length,restored:document.activeElement===trigger(),title:trigger().title};
 };
 return {unlocked,query:label(rank),source:performance.timeOrigin}
};
window.endScene=async()=>{
 root.unmount();await next();await next();
 return !mount.childElementCount&&!focus()&&!rows().length&&subs.size===0;
};