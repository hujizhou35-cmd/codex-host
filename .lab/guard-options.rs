#[cfg(test)]
mod isolated_activation {
 use super::*;
 use crate::windows_process as lab;
 use std::process::Stdio;
 #[test]
 fn disposable_child(){
    if std::env::var_os("LAB_WAIT").is_none(){return}
    let mut sink = String::new();
    std::io::stdin().read_line(&mut sink).unwrap();
 }
 #[test]
 fn failure_cleanup(){
   let tag=std::env::var("ARM").unwrap();
   for managed in [false,true] {
    for old in [false,true] {
     for scenario in ["ok","multiple","wrong","empty","error"] {
      let mut lost=0;
      let mut failures=0;
      for _ in 0..10{
        let mut child=std::process::Command::new(std::env::current_exe().unwrap())
         .args(["--exact","windows_desktop::isolated_activation::disposable_child","--test-threads=1"])
         .env("LAB_WAIT","1").stdin(Stdio::piped()).stdout(Stdio::null()).spawn().unwrap();
        let pid=child.id();
        lab::lab_setup(pid,old,scenario);
        let path=Path::new(lab::LAB_EXPECTED);
        let result=if managed {
          activate_packaged_desktop(&WindowsAppxActivationIdentity{package_full_name:"fixture".into(),app_user_model_id:"fixture".into()},path,true,&[],&[])
        }else{activate_stock_desktop("fixture","fixture",path)};
        if result.is_err(){failures+=1}
        drop(result);
        let stopped=child.try_wait().unwrap().is_some();
        if stopped{lost+=1}
        let _=child.stdin.take();
        let status=child.wait().unwrap();
        assert_eq!(stopped,!status.success(),"owned child did not exit cleanly");
      }
      println!("GUARD {} managed={} prior={} {} rejected={} terminated={}",tag,managed,old,scenario,failures,lost);
      let changed=matches!(tag.as_str(),"fixed"|"restored"|"combined");
      assert_eq!(failures,if scenario=="ok"&&!(old&&managed&&changed) {0}else{10});
      assert_eq!(lost,if scenario=="ok" || (old&&matches!(tag.as_str(),"fixed"|"restored"|"combined")) {0}else{10});
     }
    }
   }
 }
}
