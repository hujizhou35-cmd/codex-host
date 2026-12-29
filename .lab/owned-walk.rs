#[cfg(all(test,target_os="windows"))]
mod isolated_walk {
 use super::*;
 use crate::{DesktopIdentity,windows_process as lab};
 use std::time::Instant;
 #[test]
 fn process_lookup(){
  let tag=std::env::var("ARM").unwrap();
  for (n,kind) in [(0,"empty"),(12,"empty"),(60,"one"),(200,"empty"),(300,"normal"),(500,"one"),(1000,"normal"),(240,"renamed"),(240,"unicode"),(140,"same")]{
   let path=lab::lab_load(n,kind,true);
   let application=DesktopInstallation{
    identity:DesktopIdentity::WindowsPackage{package_name:"synthetic".into(),package_family_name:"synthetic".into(),appx_activation:None},
    version:"1".into(),build:"0".into(),asar_integrity:String::new(),install_root:"D:\\lab".into(),
    desktop_launcher:path.clone(),desktop_executable:path.clone(),packaged_codex_cli:"D:\\lab\\stock.exe".into(),executable_codex_cli:"D:\\lab\\stock.exe".into()
   };
   let ordinary=matches!(kind,"normal"|"same");
   for route in ["packaged","roots","installation","installationRoots","store"] {
    let expected=if kind=="empty"{vec![]}
      else if matches!(route,"roots"|"store"){if kind=="one"{vec![]}else{vec![12]}}
      else if kind=="one"{vec![10]}
      else if route=="packaged" {if ordinary{vec![10,12,14]}else{vec![10,12]}}
      else if route=="installationRoots" {if ordinary{vec![10,14]}else{vec![10]}}
      else if ordinary{vec![10,11,14]}else{vec![10,11]};
    let mut times=vec![];
    let mut counts=None;
    for i in 0..32 {
     let t=Instant::now();
     let actual=match route {
        "packaged"=>packaged_desktop_root_process_ids(&path),
        "roots"=>desktop_root_process_ids(),
        "installation"=>desktop_process_ids_for_installation(&application),
        "installationRoots"=>desktop_root_process_ids_for_installation(&application),
        "store"=>desktop_process_ids(),
        _=>unreachable!()
     }.unwrap();
     let ns=t.elapsed().as_nanos();
     assert_eq!(actual,expected,"route {route} for {kind}");
     let current=lab::lab_count();
     if let Some(c)=counts {assert_eq!(current,c);}
     counts=Some(current);
     if i>=2 {times.push(ns);}
    }
    let (reads,lists)=counts.unwrap();
    println!("WALK {tag} {n} {kind} {route} paths={reads} snapshots={lists} roots={:?} ns={:?}",expected,times);
   }
  }
 }
}
