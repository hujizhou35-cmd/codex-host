import {readFileSync,writeFileSync} from "node:fs";
const p="crates/launcher/src/host_service.rs";
const source=readFileSync(p,"utf8").replaceAll("\r\n","\n");
const entry='pub(super) fn publish_status(file: &Path, message: &str) -> Result<(), Box<dyn Error>> {';
if(source.split(entry).length!==2)throw Error("publication function changed");
const hook=String.raw`
    #[cfg(all(test,target_os="windows"))]
    if std::env::var("SYNTHETIC_WRITER").as_deref()==Ok("surface") {
        let root=file.parent().unwrap();
        std::fs::write(root.join("publishing"),"ready")?;
        let start=std::time::Instant::now();
        while !root.join("release").exists() {
            if start.elapsed()>std::time::Duration::from_secs(4) {panic!("fixture timeout")}
            std::thread::sleep(std::time::Duration::from_millis(3));
        }
    }`;
const check=String.raw`
#[cfg(all(test,target_os="windows"))]
#[test]
fn synthetic_surface_writer(){
    let role=std::env::var("SYNTHETIC_WRITER").unwrap();
    let data=crate::startup_record::data_directory().unwrap();
    let mut args=vec!["set".into(),"--surface".into(),"native-shell".into()];
    if role=="explicit" {
        args.extend(["--preserve-running-codex".into(),"true".into()]);
    }
    std::fs::write(data.join(&role),"entered").unwrap();
    crate::launch_preferences::run(&args).unwrap();
    std::fs::write(data.join(format!("{}-ok",role)),"ok").unwrap();
}`;
writeFileSync(p,source.replace(entry,()=>entry+hook)+check);
