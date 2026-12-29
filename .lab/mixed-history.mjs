import { strict as assert } from 'node:assert';
import { buildThreadHandoffPackage as pack, readThreadHandoffHistoryPage as page } from "../packages/host-runtime/dist/thread-handoff.js";
const arm=process.argv[2],fixed=['fixed','restored'].includes(arm);
let falseTotals=0,falseHeadings=0,fields=0,histories=0,controls=0;
const turn=(num,status='completed',text='')=>({id:'turn-'+num,status, items:[{id:'q-'+num,type:'userMessage',content:[{type:'text',text:'request-'+num}]},{id:'a-'+num,type:'agentMessage',phase:'final',text:'answer-'+num+' '+text}]});
const run=(turns,lastTurnId,index=0)=>pack({sourceThreadId:'src-'+index,sourceHarnessId:index%2?'pi':'codex',targetHarnessId:index%2?'codex':'pi',turns,lastTurnId,cwd:'/synthetic/project-'+index,createdAtMs:42});
for(let i=0;i<10;i++){
 const prior=[turn(1),turn(2,'failed'),turn(3,'interrupted'),turn(4)];
 const all=run(prior,undefined,i);
 assert(all.ok);
 const {contextText:c,metadata:m}=all.value;
 assert.equal(m.boundaryTurnNumber,4); assert.deepEqual(m.includedTurnNumbers,[1,2,3,4]);
 assert(c.includes('answer-2')&&c.includes('answer-3')&&c.includes('answer-4'));
 falseTotals+=Number(c.includes('Turns: 4 completed'));
 falseHeadings+=Number(c.includes('## Recent Completed Turns'));
 fields+=Number(c.includes('### Turn 2 [failed]')&&c.includes('### Turn 3 [interrupted]'));
 if(!i)console.log('PREVIEW_HEADINGS',arm,c.split('\n').filter(s=>/^(##|Turns:)/.test(s)));
 assert.equal(run(prior,'turn-2',i).code,-32602);
 assert.equal(run(prior,'turn-3',i).code,-32602);
 const end=run([...prior,turn(5,'failed'),turn(6,'inProgress')],undefined,i);
 assert(end.ok && !end.value.contextText.includes('answer-5')&&!end.value.contextText.includes('answer-6'));
 assert(!end.value.contextText.includes('Turns: 6 completed'));
 if(fixed)assert(!end.value.contextText.includes('Recent Completed Turns'));
 const ordinary=run(Array.from({length:4},(_,j)=>turn(j+1)),undefined,i);
 assert(ordinary.ok&&ordinary.value.contextText.includes('Turns: 4 completed')&&ordinary.value.contextText.includes('## Recent Completed Turns')); controls++;
 for(const size of [1,5,6,29,120]){
   const source=Array.from({length:size},(_,j)=>turn(j+1,(j+1===size||j%3!==1)?'completed':'interrupted','中文✅'.repeat(j%5===1?1200:2)));
   const result=run(source,undefined,i);assert(result.ok);
   const {contextText,metadata}=result.value;
   assert(Buffer.byteLength(contextText)<=16000&&!contextText.includes('�'));
   assert(metadata.includedTurnNumbers.includes(size));assert.equal(metadata.boundaryTurnNumber,size);
   if(fixed&&size>2)assert(!contextText.includes('Recent Completed Turns'));
   const view=source.map((t,j)=>({turnNumber:j+1,messages:[{id:t.id,role:'user',text:'item-'+(j+1)}]}));
   let next,seen=[];
   do {
     const prev=next;
     const p=await page(metadata,next,async({from,to})=>({turns:view.filter(t=>t.turnNumber>=from&&t.turnNumber<=to)}),async()=>null);
     assert(p.turns.length<=5); seen.push(...p.turns.map(t=>t.turnNumber));next=p.nextBeforeTurn;
     if(prev&&next)assert(next<prev);
   }while(next!==null);
   assert.deepEqual(seen,view.map(t=>t.turnNumber).reverse());histories++;
 }
}
console.log('HANDOFF',arm,JSON.stringify({falseTotals,falseHeadings,fields,controls,histories}));
assert.equal(falseTotals,fixed?0:10);assert.equal(falseHeadings,fixed?0:10);assert.equal(fields,fixed?10:0);

import { readFileSync, writeFileSync } from 'node:fs';
let long=0, marked=0, toc=0;
const unchanged=[];
for(let k=0;k<10;k++){
 for(const [state,label] of [["failed","failed"],["interrupted","interrupted"],["inProgress","inProgress"],["future-status-do-not-echo","unknown"]]){
  for (const n of [1,2,11,17,25]){
   const turns=Array.from({length:26},(_,j)=>turn(j+1,j+1===n?state:'completed','工作✅'.repeat(j===0?1:j%3===0?1700:450)));
   const result=run(turns,undefined,k);
   assert(result.ok); const {metadata:m,contextText:c}=result.value;
   assert.equal(m.preview,c);assert.equal(m.boundaryTurnNumber,26);
   assert(m.includedTurnNumbers.includes(26));
   assert.equal(m.omittedTurns,26-m.includedTurnNumbers.length);
   assert(Buffer.byteLength(c)<=16000&&!c.includes('�'));
   assert(!c.includes('future-status-do-not-echo'));
   assert(!run(turns,'turn-'+n,k).ok);
   if(fixed){
     assert(!c.includes("26 completed")&&!c.includes("Recent Completed Turns"));
     if(m.includedTurnNumbers.includes(n)){
       assert(c.includes(n===1?'(Turn 1) ['+label+']':'### Turn '+n+' ['+label+']'));
       marked++;
     }
     if(c.includes('#'+n+' ['+label+']:'))toc++;
     assert(!c.includes('#'+n+': request-'+n));
   }
   long++;
  }
 }
 for(const size of [1,2,4,20,89]){
   const x=Array.from({length:size},(_,i)=>turn(i+1,'completed','A🚀字'.repeat(i%3===0?1500:13)));
   const report=run(x,undefined,k);assert(report.ok);
   unchanged.push(JSON.stringify(report.value));
   const withFuture=run([...x,turn(size+1,'failed')],'turn-'+size,k);assert(withFuture.ok);
   assert(!withFuture.value.contextText.includes("answer-"+(size+1)+" "));
   unchanged.push(JSON.stringify(withFuture.value));
 }
}
if(arm==='upstream')writeFileSync('.lab/unchanged.json',JSON.stringify(unchanged));
else assert(JSON.stringify(unchanged)===readFileSync('.lab/unchanged.json','utf8'));
console.log('HISTORY_LIMITS',arm,JSON.stringify({long,marked,toc,unchanged:unchanged.length}));
if(fixed)assert(marked>=80);
