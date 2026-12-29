import {readFileSync,writeFileSync} from "node:fs";
const p="crates/launcher/src/main.rs",src=readFileSync(p,"utf8").replaceAll("\r\n","\n");
const tag="            StartupState::Attach => {\n",end="\n            }\n            StartupState::CleanLaunch =>";
if(src.split(tag).length!==2||!src.includes(end))throw Error("changed dispatch");
const body=src.split(tag)[1].split(end)[0].replace("startup_record::data_directory()", "Some(data.to_owned())");
if(body.includes('std::')||body.includes('super::')||body.includes('crate::')||body.includes('startup_record::')||body.split('force_stop_external_desktop(').length!==3)throw Error("unrecognized dispatch");
const probe=String.raw`
#[cfg(all(test, target_os="windows"))]
mod lab_conflict {
    use crate::{launch_preferences, runtime_instance::{classify_startup,StartupObservation,StartupState}};
    use std::{cell::Cell,error::Error,fs,path::Path,time::Duration};
    enum RunningDesktopChoice { Restart, Retry, Cancel }
    fn exercise(data:&Path, interactive:bool, choice:u8, has_descriptor:bool, removed:&Cell<usize>, stopped:&Cell<usize>, prompted:&Cell<usize>) -> Result<(), Box<dyn Error>> {
        let installation=();
        let descriptor=has_descriptor.then_some(());
        let descriptor_path=();
        let force_stop_external_desktop = |_:&(),_:Duration| -> Result<(),Box<dyn Error>> {stopped.set(stopped.get()+1);Ok(())};
        let remove_matching_descriptor = |_:&(),_:&()| removed.set(removed.get()+1);
        let prompt_running_desktop = || {
            prompted.set(prompted.get()+1);
            match choice {0=>RunningDesktopChoice::Restart,1=>RunningDesktopChoice::Retry,_=>RunningDesktopChoice::Cancel}
        };
        for _ in 0..1 {
            __BODY__
        }
        Ok(())
    }
    #[test]
    fn independent_desktop_matrix(){
        let root=std::env::temp_dir().join(format!("synthetic-launch-{}",std::process::id()));
        fs::create_dir(&root).unwrap();
        let path=root.join("launch-preferences-v1.json");
        let supported=__SUPPORT__;
        let mut total=0;
        for _ in 0..10 {
            for mode in ["missing","old","keep","restart","bad"] {
                if mode=="missing" {
                    if path.exists(){fs::remove_file(&path).unwrap();}
                } else if mode=="bad" {fs::write(&path,b"{").unwrap();}
                else {
                    let mut json=serde_json::json!({"version":1,"defaultDesktopSurface":"codex-desktop","onboardingCompleted":true});
                    if mode!="old" { json["preserveRunningCodex"]=serde_json::json!(mode=="keep"); }
                    fs::write(&path,serde_json::to_vec(&json).unwrap()).unwrap();
                }
                let original=fs::read(&path).ok();
                for (interactive, choice) in [(true,0),(true,1),(true,2),(false,0)] {
                    for desc in [true,false] {
                        for endpoint in [true,false] {
                            assert_eq!(classify_startup(StartupObservation{desktop_running:true,descriptor_present:desc,control_endpoint_ready:endpoint}),StartupState::Attach);
                            let removed=Cell::new(0); let stopped=Cell::new(0); let prompted=Cell::new(0);
                            let result=exercise(&root,interactive,choice,desc,&removed,&stopped,&prompted);
                            let protected=supported && matches!(mode,"keep"|"bad");
                            assert_eq!(result.is_err(),protected);
                            assert_eq!(prompted.get(),usize::from(!protected&&interactive));
                            assert_eq!(stopped.get(),usize::from(!protected&&choice==0));
                            assert_eq!(removed.get(),usize::from(!protected&&!interactive&&desc));
                            assert_eq!(fs::read(&path).ok(),original);
                            total+=1;
                        }
                    }
                }
            }
        }
        println!("WINDOWS_CONFLICT guarded={supported} checks={total} synthetic OS only");
        fs::remove_dir_all(root).unwrap();
    }
}
`;
writeFileSync(p,src+probe.replace("__BODY__",()=>body).replace("__SUPPORT__",String(body.includes('check_desktop_restart'))));
