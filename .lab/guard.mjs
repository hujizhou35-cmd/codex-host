import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "lmain": [
    "crates/launcher/src/main.rs",
    [
      [
        "            StartupState::Attach => {",
        "            StartupState::Attach => {\n                let data =\n                    startup_record::data_directory().ok_or(\"User data directory is unavailable\")?;\n                launch_preferences::check_desktop_restart(&data)?;"
      ],
      [
        "  codexhost launch-prefs get --json\n  codexhost launch-prefs set --surface <native-shell|codex-desktop> [--onboarding-completed true|false]",
        "  codexhost launch-prefs get --json\n  codexhost launch-prefs set --surface <native-shell|codex-desktop> [--onboarding-completed true|false] [--preserve-running-codex true|false]"
      ]
    ]
  ],
  "lhelp": [
    "crates/launcher/src/cli_help.rs",
    [
      [
        "             [--onboarding-completed true|false]\",",
        "             [--onboarding-completed true|false] [--preserve-running-codex true|false]\\n\\\n             --preserve-running-codex is Windows-only. When enabled, quit an independent Codex Desktop manually before launching.\","
      ]
    ]
  ],
  "lpref": [
    "crates/launcher/src/launch_preferences.rs",
    [
      [
        "            &[\"set\", \"--surface\"],",
        "            &[\"set\", \"--surface\"],\n            &[\n                \"set\",\n                \"--surface\",\n                \"native-shell\",\n                \"--preserve-running-codex\",\n                \"1\",\n            ],"
      ],
      [
        "    #[test]\n    fn cli_accepts_only_valid_options_and_defaults_to_completed_onboarding() {",
        "    #[cfg(target_os = \"windows\")]\n    #[test]\n    fn preserve_running_codex_survives_surface_changes_until_disabled() {\n        let data = std::env::temp_dir().join(format!(\"codexhost-protect-{}\", std::process::id()));\n        let set = |value: &str| {\n            let Action::Set(prefs) = parse(&[\n                \"set\".into(),\n                \"--surface\".into(),\n                \"codex-desktop\".into(),\n                \"--preserve-running-codex\".into(),\n                value.into(),\n            ])\n            .unwrap() else {\n                panic!(\"expected launch preferences\");\n            };\n            prefs.save(&data).unwrap();\n        };\n        check_desktop_restart(&data).unwrap();\n        set(\"true\");\n        Preferences::new(Surface::NativeShell, false)\n            .save(&data)\n            .unwrap();\n        let current = Preferences::read(&data).unwrap();\n        assert_eq!(status(current, true, true)[\"preserveRunningCodex\"], true);\n        assert!(\n            check_desktop_restart(&data)\n                .unwrap_err()\n                .is::<crate::UnmanagedDesktopConflict>()\n        );\n        fs::write(data.join(FILE), b\"{\").unwrap();\n        assert!(check_desktop_restart(&data).is_err());\n        assert!(\n            Preferences::new(Surface::NativeShell, true)\n                .save(&data)\n                .is_err()\n        );\n        assert_eq!(fs::read(data.join(FILE)).unwrap(), b\"{\");\n        set(\"false\");\n        check_desktop_restart(&data).unwrap();\n        fs::remove_dir_all(data).unwrap();\n    }\n\n    #[test]\n    fn cli_accepts_only_valid_options_and_defaults_to_completed_onboarding() {"
      ],
      [
        "            }\n            _ => return Err(format!(\"Unknown or repeated launch-prefs option: {flag}\").into()),\n        }\n    }\n    Ok(Action::Set(Preferences::new(\n        surface.ok_or(\"--surface is required\")?,\n        onboarding_completed.unwrap_or(true),\n    )))",
        "            }\n            \"--preserve-running-codex\" if preserve_running_codex.is_none() => {\n                if !cfg!(target_os = \"windows\") {\n                    return Err(\"--preserve-running-codex is supported on Windows only\".into());\n                }\n                preserve_running_codex = Some(\n                    value\n                        .parse::<bool>()\n                        .map_err(|_| \"--preserve-running-codex must be true or false\")?,\n                );\n            }\n            _ => return Err(format!(\"Unknown or repeated launch-prefs option: {flag}\").into()),\n        }\n    }\n    let mut preferences = Preferences::new(\n        surface.ok_or(\"--surface is required\")?,\n        onboarding_completed.unwrap_or(true),\n    );\n    preferences.preserve_running_codex = preserve_running_codex;\n    Ok(Action::Set(preferences))"
      ],
      [
        "    let mut onboarding_completed = None;",
        "    let mut onboarding_completed = None;\n    let mut preserve_running_codex = None;"
      ],
      [
        "        \"desktopShellAvailable\": desktop_shell_available,\n    })",
        "        \"desktopShellAvailable\": desktop_shell_available,\n    });\n    if let Some(preserve) = preferences.and_then(|prefs| prefs.preserve_running_codex) {\n        result[\"preserveRunningCodex\"] = json!(preserve);\n    }\n    result"
      ],
      [
        ") -> Value {\n    json!({",
        ") -> Value {\n    let mut result = json!({"
      ],
      [
        "    pub fn save(&self, data: &Path) -> Result<(), Box<dyn Error>> {\n        fs::create_dir_all(data)?;\n        host_service::publish_status(&data.join(FILE), &serde_json::to_string(self)?)\n    }",
        "    pub fn save(&self, data: &Path) -> Result<(), Box<dyn Error>> {\n        let mut next = *self;\n        // The onboarding and tray clients only update the surface.\n        if cfg!(target_os = \"windows\") && next.preserve_running_codex.is_none() {\n            next.preserve_running_codex =\n                Self::read(data)?.and_then(|current| current.preserve_running_codex);\n        }\n        fs::create_dir_all(data)?;\n        host_service::publish_status(&data.join(FILE), &serde_json::to_string(&next)?)\n    }\n}\n\n/// Managed windows have already been activated before reaching this conflict.\n#[cfg(target_os = \"windows\")]\npub(super) fn check_desktop_restart(data: &Path) -> Result<(), Box<dyn Error>> {\n    if Preferences::read(data)?.is_some_and(|prefs| prefs.preserve_running_codex == Some(true)) {\n        return Err(Box::new(crate::UnmanagedDesktopConflict));\n    }\n    Ok(())"
      ],
      [
        "            onboarding_completed,",
        "            onboarding_completed,\n            preserve_running_codex: None,"
      ],
      [
        "    pub onboarding_completed: bool,",
        "    pub onboarding_completed: bool,\n    #[serde(default, skip_serializing_if = \"Option::is_none\")]\n    preserve_running_codex: Option<bool>,"
      ]
    ]
  ],
  "lconsole": [
    "docs/operations/codexhost-console.md",
    [
      [
        "- `codexhost launch-prefs get --json` 与 `codexhost launch-prefs set --surface <native-shell|codex-desktop> [--onboarding-completed true|false]` 读取或保存桌面默认启动方式（`$CODEXHOST_DATA_DIR/launch-preferences-v1.json`，`0600`）。",
        "- `codexhost launch-prefs get --json` 与 `codexhost launch-prefs set --surface <native-shell|codex-desktop> [--onboarding-completed true|false]` 读取或保存桌面默认启动方式（`$CODEXHOST_DATA_DIR/launch-preferences-v1.json`，`0600`）。\n- Windows 上可在设置默认桌面时加 `--preserve-running-codex true`。例如 `codexhost launch-prefs set --surface codex-desktop --preserve-running-codex true` 会把默认入口设为 Codex Desktop，并保护独立启动的官方窗口。若希望默认进入原生桌面壳，请将 `codex-desktop` 换成 `native-shell`。之后只修改默认入口会保留该设置。可用 `launch-prefs get --json` 查看 `preserveRunningCodex`，显式传 `false` 关闭。未设置时沿用原来的启动行为。\n- 保护开启时，快捷方式、托盘及 `codexhost launch` 仍优先唤回已受管的窗口。发现当前安装有独立 Codex Desktop 正在运行时，启动器会返回冲突，保留该窗口。请保存工作并自行退出官方窗口后重试。如果现有偏好文件无法读取或格式错误，Windows 启动器也会中止这次冲突处理。请先修复偏好文件。此选项不启用两个窗口并行运行，也不改变显式停止或更新命令的范围。"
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
