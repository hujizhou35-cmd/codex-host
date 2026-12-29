import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "rlmain": [
    "crates/launcher/src/main.rs",
    [
      [
        "                let data =\n                    startup_record::data_directory().ok_or(\"User data directory is unavailable\")?;\n                launch_preferences::check_desktop_restart(&data)?;",
        "                let data = startup_record::data_directory();\n                launch_preferences::check_desktop_restart(data.as_deref())?;"
      ]
    ]
  ],
  "rlpref": [
    "crates/launcher/src/launch_preferences.rs",
    [
      [
        "        set(\"false\");\n        check_desktop_restart(&data).unwrap();",
        "        set(\"false\");\n        check_desktop_restart(Some(&data)).unwrap();\n        fs::remove_dir_all(data).unwrap();\n    }\n\n    #[cfg(target_os = \"windows\")]\n    #[test]\n    fn concurrent_surface_saves_preserve_an_explicit_protection_choice() {\n        let data = std::env::temp_dir().join(format!(\"codexhost-writers-{}\", std::process::id()));\n        let start = std::sync::Barrier::new(4);\n        std::thread::scope(|scope| {\n            for i in 0..4 {\n                let (data, start) = (&data, &start);\n                scope.spawn(move || {\n                    let mut prefs = Preferences::new(Surface::NativeShell, true);\n                    if i == 1 {\n                        prefs.preserve_running_codex = Some(true);\n                    }\n                    start.wait();\n                    prefs.save(data).unwrap();\n                });\n            }\n        });\n        assert_eq!(Preferences::read(&data).unwrap().unwrap().preserve_running_codex, Some(true));\n        assert_eq!(fs::read_dir(&data).unwrap().count(), 1);"
      ],
      [
        "        assert!(\n            check_desktop_restart(&data)\n                .unwrap_err()\n                .is::<crate::UnmanagedDesktopConflict>()\n        );\n        fs::write(data.join(FILE), b\"{\").unwrap();\n        assert!(check_desktop_restart(&data).is_err());",
        "        assert!(\n            check_desktop_restart(Some(&data))\n                .unwrap_err()\n                .is::<crate::UnmanagedDesktopConflict>()\n        );\n        fs::write(data.join(FILE), b\"{\").unwrap();\n        assert!(check_desktop_restart(Some(&data)).is_err());"
      ],
      [
        "        };\n        check_desktop_restart(&data).unwrap();",
        "        };\n        assert!(check_desktop_restart(None).unwrap_err().to_string().contains(\"CODEXHOST_DATA_DIR\"));\n        check_desktop_restart(Some(&data)).unwrap();"
      ],
      [
        "#[cfg(target_os = \"windows\")]\npub(super) fn check_desktop_restart(data: &Path) -> Result<(), Box<dyn Error>> {",
        "#[cfg(target_os = \"windows\")]\npub(super) fn check_desktop_restart(data: Option<&Path>) -> Result<(), Box<dyn Error>> {\n    let data = data.ok_or(\n        \"Cannot verify launch preferences. Set CODEXHOST_DATA_DIR to an absolute path and retry.\",\n    )?;"
      ],
      [
        "        }\n        fs::create_dir_all(data)?;\n        host_service::publish_status(&data.join(FILE), &serde_json::to_string(&next)?)",
        "        }\n        host_service::publish_status(&data.join(FILE), &serde_json::to_string(&next)?)\n    }\n}\n\n// Hold a stable sidecar across the read, merge and atomic replacement. Locking the\n// preferences file itself would only protect the previous file after replacement.\n#[cfg(target_os = \"windows\")]\nfn lock_writer(data: &Path) -> std::io::Result<fs::File> {\n    use std::os::windows::fs::OpenOptionsExt;\n    use std::time::{Duration, Instant};\n\n    const FILE_FLAG_DELETE_ON_CLOSE: u32 = 0x0400_0000;\n    let path = data.join(\"launch-preferences-v1.lock\");\n    let start = Instant::now();\n    loop {\n        match fs::OpenOptions::new()\n            .write(true)\n            .create_new(true)\n            .share_mode(0)\n            .custom_flags(FILE_FLAG_DELETE_ON_CLOSE)\n            .open(&path)\n        {\n            Err(error)\n                if (matches!(error.kind(), ErrorKind::AlreadyExists | ErrorKind::PermissionDenied)\n                    || error.raw_os_error() == Some(32))\n                    && start.elapsed() < Duration::from_secs(2) =>\n            {\n                std::thread::sleep(Duration::from_millis(10));\n            }\n            result => return result,\n        }"
      ],
      [
        "    pub fn save(&self, data: &Path) -> Result<(), Box<dyn Error>> {",
        "    pub fn save(&self, data: &Path) -> Result<(), Box<dyn Error>> {\n        fs::create_dir_all(data)?;\n        #[cfg(target_os = \"windows\")]\n        let _writer = lock_writer(data)?;"
      ]
    ]
  ],
  "rlconsole": [
    "docs/operations/codexhost-console.md",
    [
      [
        "请先修复偏好文件。此选项",
        "请先修复偏好文件。如果无法从 `CODEXHOST_DATA_DIR` 或 `USERPROFILE` 定位数据目录，启动器无法确认是否应保留独立窗口，也会中止冲突处理。请将 `CODEXHOST_DATA_DIR` 指向原来的绝对路径再试。此选项"
      ]
    ]
  ]
};
for(const choice of process.argv.slice(2)){
  const reset=choice.startsWith("-");
  const k=reset?choice.slice(1):choice;
  const [path,ops]=changes[k];
  const base=execFileSync("git",["show",":"+path],{encoding:"utf8"}).replaceAll("\r\n","\n");
  let s=base;
  for(const [a,b] of ops){
    if(s.split(a).length!==2)throw Error("Unmatched precondition "+k);
    s=s.replace(a,()=>b);
  }
  if(readFileSync(path,"utf8").replaceAll("\r\n","\n")!==(reset?s:base))throw Error("Checkout is unexpected "+path);
  writeFileSync(path,reset?base:s);
}
