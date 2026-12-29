// Bounded diagnostic on the real desktop package. No DOM component assertions.
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
it("traces repeated desktop group requests", () => {
  runInThisContext(readFileSync("packages/renderer-extension/dist/desktop-surfaces.js","utf8"),{filename:"desktop-surfaces.js"});
  const rt=window.__codexhostDesktopSurfacesV1!;
  if(!rt?.mount) throw Error("missing built runtime");
  const mount=rt.mount;
  let trace:string[]=[];
  let depth=0, peak=0, current:any;
  const rooms:string[]=[];
  rt.mount=function(kind,root,adapter,options){
    const actual=mount.call(rt,kind,root,adapter,options);
    const select=actual.openRoom;
    current=adapter;
    if(!select)throw Error("missing real handle");
    actual.openRoom=function(room:string){
      trace.push(room);
      peak=Math.max(peak,++depth);
      try{
        if(depth===6)return;
        return select.call(actual,room);
      }finally{depth--;}
    };
    return actual;
  };
  const records=[];
  for(let round=0;round<10;round++){
    const {nativeThread}=setupCodexDesktopDom();
    const client={
      sendDesktopSurfaceRequest:async (method:string,params:any)=>{
        if(params?.roomId) rooms.push(params.roomId);
        return {rooms:[],items:[],roles:[],room:null,messages:[],hasMore:false};
      },
      subscribeGroupsChanged:()=>()=>{},listHarnessPlugins:async()=>({plugins:[]})
    };
    const life=installDesktopSurfacesLifecycle(window,{
      getClient:()=>client as any,getLocale:()=>"en-US",getWorkspaceRoots:()=>["/synthetic"],
      openThread:async()=>{},openRoleDraft:async()=>{}
    });
    try{
      trace=[];peak=0;rooms.length=0;
      expect(life.activeKind).toBeNull();
      expect(life.open("groups","room-A")).toBe(true);
      expect(trace).toEqual([]);
      current.onOpenGroup("room-A");
      const first=trace.length;
      current.onOpenGroup("room-B");
      const second=trace.length-first;
      const before=trace.length;
      current.onOpenGroup("room-B");
      const third=trace.length-before;
      expect(life.activeKind).toBe("groups");
      expect(rooms).toEqual(expect.arrayContaining(["room-A","room-B"]));
      life.close();
      expect(life.activeKind).toBeNull();
      expect(nativeThread.isConnected).toBe(true);
      expect(life.open("groups","room-A")).toBe(true);
      life.close();
      records.push([first,second,third,peak]);
    }finally{life.dispose();}
  }
  console.log("DESKTOP real mounted callback counts and peak nested depth",JSON.stringify(records));
  expect(records).toEqual(Array.from({length:10},()=>[1,1,1,1]));
},30000);
