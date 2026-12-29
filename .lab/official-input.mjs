// Deterministic, local JSONL files. No network client or model turn.
import path from "node:path";
import {mkdirSync,writeFileSync,statSync} from "node:fs";
import {createHash} from "node:crypto";
export const ids=Array.from({length:5},(_,i)=>"019421e9-0a00-7000-8000-00000000000"+(i+1));
export const turns=[3,15,48,64,120];
export const mark=(id,t)=>"fixture-"+id.slice(-2)+"-marker-"+String(t).padStart(4,"0")+"-end";
export function seed(root){
  const dir=path.join(root,"sessions","2025","01","05");
  mkdirSync(dir,{recursive:true});
  for(const subdir of ["scratch","host-data","local","roam"])mkdirSync(path.join(root,subdir),{recursive:true});
  writeFileSync(path.join(root,"config.toml"),'model_provider = "offline"\ncheck_for_update_on_startup = false\n[model_providers.offline]\nname = "Offline"\nbase_url = "http://127.0.0.1:1/v1"\nwire_api = "responses"\n[analytics]\nenabled = false\n');
  const counts=[],digest=createHash("sha256");
  for(const [j,id] of ids.entries()){
    const at="2025-01-05T12:00:00Z",cwd=path.join(root,"project"+j);
    mkdirSync(cwd,{recursive:true});
    const rows=[{timestamp:at,type:"session_meta",payload:{id,session_id:id,timestamp:at,source:"cli",originator:"codex",cwd,cli_version:"0.180.0",model_provider:"offline"}}];
    for(let t=1;t<=turns[j];t++){
      const timestamp=new Date(Date.parse(at)+t*1000).toISOString(),text=mark(id,t)+"\n"+("snippet-"+t+" 研究🔬\n    handle(row);\n").repeat([1,12,40,90,176][j]);
      digest.update(text);
      if(t===1)rows.push({timestamp,type:"response_item",payload:{type:"message",role:"user",content:[{type:"input_text",text}]}});
      rows.push({timestamp,type:"event_msg",payload:{type:"user_message",message:text,text_elements:[],local_images:[]}});
    }
    const file=path.join(dir,"rollout-2025-01-05T12-00-00-"+id+".jsonl");
    writeFileSync(file,rows.map(r=>JSON.stringify(r)).join("\n")+"\n");
    counts.push(statSync(file).size);
  }
  return {turns,bytes:counts,textSHA256:digest.digest("hex")};
}
