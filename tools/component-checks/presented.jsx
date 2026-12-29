// Synthetic rows, production virtualizer, browser layout. No product services.
import React,{useRef,useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {useReadOnlyVirtualizer} from './apps/web-ui/packages/client/ui-chat/src/client/chat/use-read-only-virtualizer.ts';
import {moving,begin,end} from './gesture-helper.js';
const host=document.getElementById('panel');host.setAttribute('data-cx-region','app');
const root=createRoot(document.getElementById('panel'));
const cell=()=>new Promise(ok=>requestAnimationFrame(ok));
const visible=(r,v)=>r.bottom>v.top+1&&r.top<v.bottom-1;
let bound=null,serial=0;
function Viewer({name,rows}){
 const listRef=useRef(null),columnRef=useRef(null),topChromeRef=useRef(null);
 const ctl=useReadOnlyVirtualizer({readOnlyId:name,rows,listRef,columnRef,topChromeRef,hasTopChrome:false});
 useLayoutEffect(()=>{bound={name,ctl,list:listRef.current,column:columnRef.current};});
 const items=ctl.virtualizer.getVirtualItems(), head=items[0], tail=items.at(-1);
 const first=Math.max(0,(head?.start??0)-ctl.scrollMargin);
 const last=Math.max(0,ctl.totalSize-((tail?.end??ctl.scrollMargin)-ctl.scrollMargin));
 return <div id="list" ref={listRef} style={{width:740,height:510,overflowY:'auto',position:'relative',overflowAnchor:'none'}}>
   <div ref={columnRef} data-chat-flow="">
    <div data-virtual-spacer="before" style={{height:first}}/>
    {items.map(item=>{
      const r=rows[item.index];
      return <div key={item.key} data-index={item.index} ref={ctl.virtualizer.measureElement} style={{height:r.estimatedSize,background:'rgb(37,119,96)',display:'flex',alignItems:'center'}}>
       <span data-chat-node-key={r.nodeKey} data-chat-anchor-key={r.nodeKey} data-chat-turn={r.turn} data-chat-seq={r.seq}>{r.messageId}</span>
      </div>;
    })}
    <div data-virtual-spacer="after" style={{height:last}}/>
   </div>
 </div>;
}
function dataset(name,n){
 return Array.from({length:n*2},(_,i)=>{
   const key=name+'-node-'+i;
   return {key,kind:'node',nodeKey:key,nodeKind:i%2?'assistant-step':'user',messageId:name+'-text-'+i,seq:i,turn:1+Math.floor(i/2),
    gapBefore:0,isLatestUserInput:i===n*2-2,compactAnswer:false,estimatedSize:42+(i%5)*11};
 });
}
function check(rows,which){
 const {list,column,ctl}=bound;
 if(!ctl.virtualized||!list?.isConnected||list.scrollHeight<=list.clientHeight)return {seen:false,size:0,live:0};
 const clip=list.getBoundingClientRect(),cells=[...column.querySelectorAll(':scope > [data-index]')];
 let hit=false,live=0,before=-1;
 for(const el of cells){
    const i=Number(el.dataset.index),row=rows[i];
    if(!row||i<=before||el.textContent!==row.messageId||el.firstElementChild?.dataset.chatNodeKey!==row.nodeKey)throw Error('ORDER');
    before=i;
    if(visible(el.getBoundingClientRect(),clip)){live++;if(i===which)hit=true}
 }
 if(cells.length>80)throw Error('SIZE');
 return {seen:hit,size:cells.length,live};
}
const signal=k=>document.getElementById('beacon').style.backgroundColor='rgb(77,'+k+',180)';
window.calibration=async after=>{
 const swatch=document.createElement('div');swatch.style.cssText='position:fixed;left:0;top:32px;width:780px;height:510px;z-index:30000';document.body.append(swatch);
 for(const k of after?[251,252]:[253,254]){
   swatch.style.backgroundColor=k%2?'rgb(37,119,96)':'white';signal(k);
   for(let t=0;t<10;t++)await cell();
 }
 signal(0);swatch.remove();await cell();await cell();
};
window.inspectScene=async({n,seed,views,jumps,resize})=>{
 const source=performance.timeOrigin,t=performance.now(),event=[];
 let max=0,gaps=0,all=0,frameCount=0;
 for(let a=0;a<views;a++){
   const name='channel-'+((seed+a)%5),rows=dataset(name,n);
   const ready=performance.now();
   flushSync(()=>root.render(<Viewer key={name} name={name} rows={rows}/>));
   let first,waits=0;
   for(;waits<50;waits++){
      await cell();
      if(!bound||bound.name!==name)continue;
      first=check(rows,0);
      if(first.live)break;
   }
   if(!first?.live||first.size>80)throw Error('FIRST');
   const latency=performance.now()-ready;
   if(bound.ctl.scrollToRowIndex(-1)||bound.ctl.scrollToRowIndex(n*2))throw Error('RANGE');
   const values=[],steps=[],blank=[],gesture=[];
   for(let i=0;i<jumps;i++){
      const target=i%2===0?n*2-1:0;
      const movement=performance.now();
      const release=resize?begin(host):null;
      let emptyDuring=0,done=0;
      for(const width of (resize?[720,650,598,534,626,740]:[740,740,740,740,740,740])){
        bound.list.style.width=width+'px';
        bound.list.style.height=(width===598?426:510)+'px';
        await cell();
        if(moving(host)!==resize)throw Error('MOTION');
        if(!check(rows,0).live)emptyDuring++;
        if(bound.list.offsetWidth!==width)throw Error('WIDTH');
        done++;
      }
      if(resize)end(host,release);await cell();
      if(moving(host))throw Error('SETTLE');
      if(bound.list.clientHeight!==510)throw Error('HEIGHT');
      const motionMs=performance.now()-movement;
      gesture.push({emptyDuring,done,motionMs});
      signal(a*jumps+i+1);const startJump=performance.now();
      if(!bound.ctl.scrollToRowIndex(target,{align:'center'}))throw Error('CALL');
      let stable=0,empty=0,ticks=0;
      for(;ticks<50;ticks++){
         await cell();
         const r=check(rows,target);
         if(!r.live)empty++;
         if(r.size>max)max=r.size;
         stable=r.seen?stable+1:0;
         if(stable===2)break;
      }
      if(stable!==2)throw Error('MISS_'+i);
      if(document.getElementById('scratch').value!=='untouched')throw Error('DRAFT');
      all++;gaps+=empty;frameCount+=ticks+1;
      values.push(Math.round(1000*(performance.now()-startJump))/1000);
      steps.push(ticks+1);blank.push(empty);await cell();await cell();signal(0);await cell();
   }
   event.push({name,latency,initialFrames:waits+1,values,steps,blank,gesture});
 }
 const counter=++serial;
 return {source,counter,n,seed,event,all,max,gaps,frameCount,elapsed:performance.now()-t};
};
window.endScene=()=>{root.unmount();return document.getElementById('panel').childElementCount===0};
