import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "swProcess": [
    "crates/platform/src/process.rs",
    [
      [
        "#[cfg(target_os = \"windows\")]\npub fn desktop_process_ids() -> Result<Vec<u32>, PlatformError> {\n    let mut matches = Vec::new();\n    for process in windows_process::process_entries()? {\n        let Ok(path) = windows_process::process_image_path(process.id) else {\n            continue;\n        };\n        if is_windows_store_desktop_path(&windows_executable_key(&path)) {\n            matches.push(process.id);\n        }\n    }\n    Ok(matches)\n}",
        "#[cfg(target_os = \"windows\")]\nfn matching_desktop_ids(\n    expected: &str,\n    roots_only: bool,\n    matches: impl Fn(&str, u32) -> bool,\n) -> Result<Vec<u32>, PlatformError> {\n    // Use the same snapshot for the candidate PIDs and their parent links.\n    let entries = windows_process::process_entries()?;\n    let name = expected.rsplit('\\\\').next().unwrap_or_default();\n    let ids: Vec<_> = entries\n        .iter()\n        .filter(|p| store::desktop_candidate(&p.executable_name(), name))\n        .filter(|p| {\n            windows_process::process_image_path(p.id)\n                .is_ok_and(|path| matches(&windows_executable_key(&path), p.id))\n        })\n        .map(|p| p.id)\n        .collect();\n    if !roots_only {\n        return Ok(ids);\n    }\n    Ok(entries\n        .iter()\n        .filter(|p| ids.contains(&p.id) && !ids.contains(&p.parent_id))\n        .map(|p| p.id)\n        .collect())\n}\n\n#[cfg(target_os = \"windows\")]\npub fn desktop_process_ids() -> Result<Vec<u32>, PlatformError> {\n    matching_desktop_ids(\"\", false, |key, _| is_windows_store_desktop_path(key))\n}"
      ],
      [
        "#[cfg(target_os = \"windows\")]\npub(crate) fn packaged_desktop_root_process_ids(\n    desktop_executable: &Path,\n) -> Result<Vec<u32>, PlatformError> {\n    let expected = windows_executable_key(desktop_executable);\n    let entries = windows_process::process_entries()?;\n    let desktop_ids = entries\n        .iter()\n        .filter(|process| {\n            windows_process::process_image_path(process.id).is_ok_and(|path| {\n                matches_packaged_desktop_key(&windows_executable_key(&path), &expected)\n            })\n        })\n        .map(|process| process.id)\n        .collect::<Vec<_>>();\n    Ok(entries\n        .into_iter()\n        .filter(|process| {\n            desktop_ids.contains(&process.id) && !desktop_ids.contains(&process.parent_id)\n        })\n        .map(|process| process.id)\n        .collect())\n}\n\n#[cfg(target_os = \"windows\")]\npub fn desktop_root_process_ids() -> Result<Vec<u32>, PlatformError> {\n    let entries = windows_process::process_entries()?;\n    let desktop_ids = desktop_process_ids()?;\n    Ok(entries\n        .into_iter()\n        .filter(|process| {\n            desktop_ids.contains(&process.id) && !desktop_ids.contains(&process.parent_id)\n        })\n        .map(|process| process.id)\n        .collect())\n}\n\n#[cfg(target_os = \"windows\")]\npub fn desktop_process_ids_for_installation(\n    installation: &DesktopInstallation,\n) -> Result<Vec<u32>, PlatformError> {\n    let expected = windows_executable_key(&installation.desktop_executable);\n    Ok(windows_process::process_entries()?\n        .into_iter()\n        .filter(|process| {\n            windows_process::process_image_path(process.id)\n                .is_ok_and(|path| windows_executable_key(&path) == expected)\n                && !windows_process::process_has_exited(process.id)\n        })\n        .map(|process| process.id)\n        .collect())\n}",
        "#[cfg(target_os = \"windows\")]\npub(crate) fn packaged_desktop_root_process_ids(\n    desktop_executable: &Path,\n) -> Result<Vec<u32>, PlatformError> {\n    let expected = windows_executable_key(desktop_executable);\n    matching_desktop_ids(&expected, true, |key, _| matches_packaged_desktop_key(key, &expected))\n}\n\n#[cfg(target_os = \"windows\")]\npub fn desktop_root_process_ids() -> Result<Vec<u32>, PlatformError> {\n    matching_desktop_ids(\"\", true, |key, _| is_windows_store_desktop_path(key))\n}\n\n#[cfg(target_os = \"windows\")]\nfn installation_ids(\n    installation: &DesktopInstallation,\n    roots_only: bool,\n) -> Result<Vec<u32>, PlatformError> {\n    let expected = windows_executable_key(&installation.desktop_executable);\n    matching_desktop_ids(&expected, roots_only, |key, pid| {\n        key == expected && !windows_process::process_has_exited(pid)\n    })\n}\n\n#[cfg(target_os = \"windows\")]\npub fn desktop_process_ids_for_installation(\n    installation: &DesktopInstallation,\n) -> Result<Vec<u32>, PlatformError> {\n    installation_ids(installation, false)\n}"
      ],
      [
        "#[cfg(target_os = \"windows\")]\npub fn desktop_root_process_ids_for_installation(\n    installation: &DesktopInstallation,\n) -> Result<Vec<u32>, PlatformError> {\n    let entries = windows_process::process_entries()?;\n    let desktop_ids = desktop_process_ids_for_installation(installation)?;\n    Ok(entries\n        .into_iter()\n        .filter(|process| {\n            desktop_ids.contains(&process.id) && !desktop_ids.contains(&process.parent_id)\n        })\n        .map(|process| process.id)\n        .collect())\n}",
        "#[cfg(target_os = \"windows\")]\npub fn desktop_root_process_ids_for_installation(\n    installation: &DesktopInstallation,\n) -> Result<Vec<u32>, PlatformError> {\n    installation_ids(installation, true)\n}"
      ]
    ]
  ],
  "swStore": [
    "crates/platform/src/process_store_desktop.rs",
    [
      [
        "//! Classification of Windows process-path probe failures for a running Store desktop.",
        "//! Candidate selection and Windows process-path probe failures for Store desktops."
      ],
      [
        "#[cfg(test)]\nmod tests {",
        "/// The snapshot name is a cheap negative filter only. Keep ambiguous\n/// names for the full image-path check, including possible 8.3 aliases.\npub(crate) fn desktop_candidate(name: &str, expected: &str) -> bool {\n    name.is_empty()\n        || name.len() >= 259\n        || !name.is_ascii()\n        || name.contains(['~', '/', '\\\\'])\n        || name.eq_ignore_ascii_case(\"ChatGPT.exe\")\n        || name.eq_ignore_ascii_case(expected)\n}\n\n#[cfg(test)]\nmod tests {"
      ],
      [
        "    #[test]\n    fn classifies_store",
        "\n    #[test]\n    fn keeps_store_and_installation_candidates_until_the_path_check() {\n        for name in [\"chatGPT.EXE\", \"Research.EXE\", \"客户.exe\", \"RESEAR~1.EXE\", \"\"] {\n            assert!(super::desktop_candidate(name, \"research.exe\"));\n        }\n        assert!(super::desktop_candidate(&\"x\".repeat(259), \"research.exe\"));\n        assert!(!super::desktop_candidate(\"unrelated.exe\", \"research.exe\"));\n        assert!(!super::desktop_candidate(\"ChatGPT.exe.bak\", \"\"));\n    }\n\n    #[test]\n    fn classifies_store"
      ]
    ]
  ],
  "swDesk": [
    "crates/platform/src/windows_desktop.rs",
    [
      [
        "    fn reads_exit_status_from_a_supervised_process() {",
        "    fn activation_does_not_take_ownership_of_a_preexisting_process() {\n        let mut child = Command::new(\"cmd.exe\")\n            .args([\"/d\", \"/q\"])\n            .stdin(std::process::Stdio::piped())\n            .stdout(std::process::Stdio::null())\n            .spawn()\n            .expect(\"start activation fixture\");\n        let pid = child.id();\n        let managed = super::ActivatedProcessGuard::new(pid, &[pid], true);\n        let stock = super::ActivatedProcessGuard::new(pid, &[pid], false);\n        let accepted = stock.is_ok();\n        drop(stock);\n        let alive = child.try_wait().expect(\"check fixture\").is_none();\n        drop(child.stdin.take());\n        child.wait().expect(\"reap activation fixture\");\n        assert!(matches!(managed, Err(super::PlatformError::Invalid(_))));\n        assert!(accepted && alive);\n    }\n\n    #[test]\n    fn reads_exit_status_from_a_supervised_process() {"
      ],
      [
        "    .map_err(|error| windows_error(\"cannot activate stock Codex Desktop\", error))?;\n    let desktop = ActivatedProcessGuard::new(supervise_desktop(activation_process_id)?);",
        "    .map_err(|error| windows_error(\"cannot activate stock Codex Desktop\", error))?;\n    let desktop = ActivatedProcessGuard::new(activation_process_id, &previous, false)?;"
      ],
      [
        "    .map_err(|error| windows_error(\"cannot initialize AppX activation manager\", error))?;",
        "    .map_err(|error| windows_error(\"cannot initialize AppX activation manager\", error))?;\n    let previous = before_activation()?;"
      ],
      [
        "    .map_err(|error| activation_error(\"cannot activate Codex Desktop AppX package\", error))?;\n    let desktop = ActivatedProcessGuard::new(supervise_desktop(activation_process_id)?);",
        "    .map_err(|error| activation_error(\"cannot activate Codex Desktop AppX package\", error))?;\n    let desktop = ActivatedProcessGuard::new(activation_process_id, &previous, true)?;"
      ],
      [
        "    .map_err(|error| activation_error(\"cannot initialize AppX activation manager\", error))?;",
        "    .map_err(|error| activation_error(\"cannot initialize AppX activation manager\", error))?;\n    let previous = before_activation()?;"
      ],
      [
        "        let Some(process) = &mut self.process else {",
        "        if !self.terminate_on_error {\n            return;\n        }\n        let Some(process) = &mut self.process else {"
      ],
      [
        "\nstruct ActivatedProcessGuard {\n    process: Option<WindowsDesktopProcess>,\n}\n\nimpl ActivatedProcessGuard {\n    fn new(process: WindowsDesktopProcess) -> Self {\n        Self {\n            process: Some(process),\n        }",
        "\nfn before_activation() -> Result<Vec<u32>, PlatformError> {\n    Ok(super::windows_process::process_entries()?\n        .into_iter()\n        .map(|entry| entry.id)\n        .collect())\n}\n\nstruct ActivatedProcessGuard {\n    process: Option<WindowsDesktopProcess>,\n    terminate_on_error: bool,\n}\n\nimpl ActivatedProcessGuard {\n    fn new(process_id: u32, previous: &[u32], managed: bool) -> Result<Self, PlatformError> {\n        // ActivateApplication can point at an existing instance. It cannot\n        // inherit the managed environment and is never ours to tear down.\n        let existing = previous.contains(&process_id);\n        if existing && managed {\n            return Err(PlatformError::Invalid(\n                \"AppX activated an existing Codex Desktop. Quit it before starting codexhost.\"\n                    .into(),\n            ));\n        }\n        Ok(Self {\n            process: Some(supervise_desktop(process_id)?),\n            terminate_on_error: !existing,\n        })"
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
