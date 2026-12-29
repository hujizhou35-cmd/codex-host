import {readFileSync,writeFileSync} from "node:fs";
const base="crates/platform/src/";
const read=f=>readFileSync(f,"utf8").replaceAll("\r\n","\n");
let proc=read(base+"windows_process.rs");
for(const [name,repl] of [["process_entries","lab_unused_entries"],["process_image_path","lab_self_image"],["process_has_exited","lab_unused_exit"]]){
 const f="pub fn "+name+"(";
 if(proc.split(f).length!==2)throw Error(f);
 proc=proc.replace(f,"pub fn "+repl+"(");
}
writeFileSync(base+"windows_process.rs",proc+"\n"+read(".lab/owned-win.rs"));
let desk=read(base+"windows_desktop.rs");
for(let k of ["packaged","stock"]){
 const i=desk.indexOf("pub fn activate_"+k+"_desktop(");
 const a=desk.indexOf("    let _apartment",i),b=desk.indexOf("activation manager\", error))?;",a);
 const start=desk.indexOf("\n",b);
 const c=desk.indexOf("    let activation_process_id = unsafe {",start);
 const d=desk.indexOf("\n",desk.indexOf("error))?;",c));
 if(i<0||a<i||b<a||c<start||d<c||!desk.slice(c,d).includes("ActivateApplication"))throw Error("controlled COM substitute "+k);
 desk=desk.slice(0,a)+(k==="packaged"?"    let mut package_environment = LabPackage;\n":"")+desk.slice(start,c)+"    let activation_process_id = super::windows_process::lab_activated();"+desk.slice(d);
}
for(const count of ["15","5"])desk=desk.replace("Duration::from_secs("+count+"),","Duration::from_millis(2),");
if(desk.includes("manager.ActivateApplication(")||!desk.includes("supervise_desktop("))throw Error("unexpected activation path");
desk+='\nstruct LabPackage; impl LabPackage { fn disable(&mut self)-> Result<(), PlatformError>{Ok(())} fn disarm(&mut self){} }\n'+read(".lab/owned-activation.rs");
writeFileSync(base+"windows_desktop.rs",desk);
writeFileSync(base+"process.rs",read(base+"process.rs")+"\n"+read(".lab/owned-walk.rs"));
