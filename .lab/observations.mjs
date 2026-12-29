import {readFileSync as read,writeFileSync as write} from 'node:fs';
const host="packages/host-runtime/test/", renderer="packages/renderer-extension/test/";
const htest=(name)=>host+name+".test.ts", rtest=(name)=>renderer+name+".test.ts";
const script=read(rtest("renderer-binding-probe-host-catalog"),"utf8");
const a=script.indexOf('  it("discards a model refresh that finishes after switching Harnesses"');
const b=script.indexOf('    testState.selectAgent?.("pi");',a);
if(a<0||b<a)throw Error("Renderer fixture changed");
write(rtest("renderer-binding-probe-host-catalog"),script.slice(0,a)+
  script.slice(a,b).replace('discards a model refresh that finishes after switching Harnesses','lab: rebinds native controls when an external refresh arrives late')+
'    const {reconcileComposerNativeControls} = await import("../src/renderer-composer-dom.js");\n'+
'    const controls = vi.mocked(reconcileComposerNativeControls);\n'+
'    const rebind=()=>{testState.notifyMutations?.([{type:"attributes",target:testState.editor,addedNodes:[],removedNodes:[]} as unknown as MutationRecord]); for(const callback of testState.animationFrames.splice(0))callback(performance.now());return controls.mock.calls.at(-1)?.slice(1,3)};\n'+
'    expect(rebind()).toEqual([true,true]);\n'+
'    testState.selectAgent?.("codex");\n'+
'    await vi.waitFor(()=>expect(rebind()).toEqual([false,false]));\n'+
'    pending.resolve(readyInspection("stale-claude-model"));\n'+
'    await pending.promise; await Promise.resolve();\n'+
'    expect(rebind()).toEqual([false,false]);\n'+
'    console.log("NATIVE returned to Codex after delayed model refresh");\n  });\n'+script.slice(a));
const av=read(htest("availability-cache"),"utf8");
const old='const adapters = [0, 1].map';
if(!av.includes(old))throw Error("Cache fixture changed");
write(htest("availability-cache"),av.replace(old,'const adapters = [0, 1, 2, 3, 4].map')
  .replace('expect(inspects.reduce((total, spy) => total + spy.mock.calls.length, 0)).toBe(1);',
 'console.log("PASSIVE",connections.length,"connections, actual inspections",inspects.reduce((total,spy)=>total+spy.mock.calls.length,0));\n      $&')
 .replace('now = AVAILABILITY_REVALIDATION_COOLDOWN_MS - 1;\n      await expect(check()).resolves.toMatchObject({ result: failure(10) });',
 'now = AVAILABILITY_REVALIDATION_COOLDOWN_MS - 1;\n      for(let n=0;n<25;n++)await expect(check()).resolves.toMatchObject({ result: failure(10) });\n      console.log("PASSIVE fresh 25 requests, inspections",inspect.mock.calls.length);'));
const sh=read(htest("shared-thread-bridge-list"),"utf8");
write(htest("shared-thread-bridge-list"),sh+
'\nit("lab: shares the walk of 450 rows among five readers",async()=>{\n'+
' const shared=fakePeer(450);const bridge=bridgeFor(shared.peer);await bridge.list(query);shared.notify({method:"thread/started",params:{}});shared.listCalls.length=0;\n'+
' const rows=await Promise.all([0,1,2,3,4].map(i=>bridge.list({...query,cursor:"page-"+i})));\n'+
' console.log("CATALOG rows per consumer",rows.map(r=>r.length),"requests",shared.listCalls.length);\n'+
' for (const result of rows) {expect(result).toHaveLength(450);expect(result[0]?.id).toBe("shared-0");expect(result.at(-1)?.id).toBe("shared-449");}expect(shared.listCalls).toHaveLength(3);bridge.close();\n});\n');
