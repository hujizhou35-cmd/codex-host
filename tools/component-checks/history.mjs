// Public upstream session-log contract. Memory-only fixture, no desktop or gateway.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {SessionLog, DEFAULT_SESSION_WINDOW_MAX_BYTES} from './session-log.mts';
const n=Number(process.argv[2]),rep=Number(process.argv[3]);
assert.ok([500,1500].includes(n)&&Number.isInteger(rep)&&rep>=-1&&rep<12);
assert.ok(process.permission&&!process.permission.has('child')&&!process.permission.has('worker'));
const start=performance.now(), seed=81300+rep;
const header={version:4,id:'check',createdAt:0,isSeeded:false};
let writes=0;
const journal=()=>new SessionLog(header,{readLines:()=>[],readJson:(_p,d)=>d,
  writeLines:()=>{},writeJson:()=>{},appendLine:()=>{writes++}},()=>{});
const book=journal(),counts=[],pageBytes=[];
const hash=records=>createHash('sha256').update(JSON.stringify(records)).digest('hex');
const sizes=z=>Buffer.byteLength(JSON.stringify(z));
function make(i){
 const t=1680000000000+Math.round(i*120*86400000/n);
 const text='reference-'+i+'-'+seed+' '+('z'.repeat(192+(i%13)));
 const body=Array.from({length:n===500?8:52},(_,j)=>hash([seed,i,j])).join('');
 book.append('turn/start',{turn:i},{},t);
 book.append('user/message',{text},{surfaceOp:'append'},t+1);
 book.append('tool/result',{turn:i,output:body},{},t+2);
 book.append('assistant/message',{text:'answer-'+i+'-'+seed},{surfaceOp:'append'},t+3);
 book.append('turn/end',{turn:i},{},t+4);
}
function opening(s,options={}){
 const frames=[];let detach;
 s.follow({id:'reader',closed:false,push:m=>frames.push(structuredClone(m)),onClose:f=>{detach=f},
 end:()=>detach(),fail:()=>detach()},{assistantStream:true,maxMessages:500,...options});
 assert.equal(typeof detach,'function');
 detach();assert.equal(frames.length,1);return frames[0]
}
function read(s,head){
 const blocks=[];
 let now=head,seen=0;
 while(true){
  const rows=now.records;
  assert.ok(rows.length>0 && rows[0].event.type==='turn/start');
  assert.equal(rows.at(-1).event.type,'turn/end');
  assert.ok(sizes(rows)<=DEFAULT_SESSION_WINDOW_MAX_BYTES);
  blocks.push(rows);seen+=rows.length;
  if(!now.hasMore)break;
  assert.ok(blocks.length<100&&seen<=5*(n+1));
  now=structuredClone(s.page(head.cursor,rows[0].event.seq,{maxMessages:500}));
 }
 return blocks.reverse();
}
for(let i=0;i<n;i++)make(i);
assert.equal(writes,n*5);
const begin=performance.now();
const first=opening(book),ready=performance.now();
const blocks=read(book,first);const collect=performance.now();
for(const group of blocks){counts.push(group.length);pageBytes.push(sizes(group))}
const all=blocks.flat().map(x=>x.event);
assert.deepEqual(all,book.events);
assert.equal(all.length,5*n);
for(let i=0;i<all.length;i++)assert.equal(all[i].seq,i);
const old={epoch:first.epoch,cursor:first.cursor};
const quiet=opening(book,{resume:old});
assert.equal(quiet.resumedAfter,old.cursor);assert.equal(quiet.records.length,0);
make(n);
const t=performance.now();
const delta=opening(book,{resume:old}),end=performance.now();
assert.equal(delta.resumedAfter,old.cursor);assert.equal(delta.records.length,5);
const stitched=all.concat(delta.records.map(x=>x.event));
assert.deepEqual(stitched,book.events);
const clear=opening(book,{resume:{...old,epoch:'different-generation'}});
assert.equal(clear.resumedAfter,undefined);
assert.deepEqual(read(book,clear).flat().map(x=>x.event),stitched);
const future=opening(book,{resume:{...old,cursor:book.lastSeq+1}});
assert.equal(future.resumedAfter,undefined);
assert.deepEqual(read(book,future).flat().map(x=>x.event),stitched);
const same=opening(book,{resume:old});
assert.deepEqual(same.records,delta.records);
assert.equal(writes,5*(n+1));
const report={ok:true,n,rep,seed,node:process.version,platform:process.platform,prior:all.length,
 openRecords:first.records.length,counts,pageBytes,firstBytes:sizes(first),noChange:sizes(quiet),deltaBytes:sizes(delta),
 newRecords:delta.records.length,final:writes,initial:hash(all),finalHash:hash(stitched),
 preparationMs:begin-start,openMs:ready-begin,collectMs:collect-ready,resumeMs:end-t,peakKiB:process.resourceUsage().maxRSS};
console.log('HISTORY',JSON.stringify(report));
