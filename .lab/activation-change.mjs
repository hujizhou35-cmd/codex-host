import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "swDesk": [
    "crates/platform/src/windows_desktop.rs",
    [
      [
        "struct ActivatedProcessGuard {\n    process: Option<WindowsDesktopProcess>,\n}\n\nimpl ActivatedProcessGuard {\n    fn new(process: WindowsDesktopProcess) -> Self {\n        Self {\n            process: Some(process),\n        }\n    }",
        "fn before_activation() -> Result<Vec<u32>, PlatformError> {\n    Ok(super::windows_process::process_entries()?\n        .into_iter()\n        .map(|entry| entry.id)\n        .collect())\n}\n\nstruct ActivatedProcessGuard {\n    process: Option<WindowsDesktopProcess>,\n    terminate_on_error: bool,\n}\n\nimpl ActivatedProcessGuard {\n    fn new(process_id: u32, previous: &[u32], managed: bool) -> Result<Self, PlatformError> {\n        // ActivateApplication can point at an existing instance. It cannot\n        // inherit the managed environment and is never ours to tear down.\n        let existing = previous.contains(&process_id);\n        if existing && managed {\n            return Err(PlatformError::Invalid(\n                \"AppX activated an existing Codex Desktop. Quit it before starting codexhost.\".into(),\n            ));\n        }\n        Ok(Self {\n            process: Some(supervise_desktop(process_id)?),\n            terminate_on_error: !existing,\n        })\n    }"
      ],
      [
        "    fn drop(&mut self) {\n        let Some(process) = &mut self.process else {",
        "    fn drop(&mut self) {\n        if !self.terminate_on_error {\n            return;\n        }\n        let Some(process) = &mut self.process else {"
      ],
      [
        "    .map_err(|error| activation_error(\"cannot initialize AppX activation manager\", error))?;\n    let activation_process_id = unsafe {",
        "    .map_err(|error| activation_error(\"cannot initialize AppX activation manager\", error))?;\n    let previous = before_activation()?;\n    let activation_process_id = unsafe {"
      ],
      [
        "    .map_err(|error| windows_error(\"cannot initialize AppX activation manager\", error))?;\n    let activation_process_id = unsafe {",
        "    .map_err(|error| windows_error(\"cannot initialize AppX activation manager\", error))?;\n    let previous = before_activation()?;\n    let activation_process_id = unsafe {"
      ],
      [
        "    .map_err(|error| activation_error(\"cannot activate Codex Desktop AppX package\", error))?;\n    let desktop = ActivatedProcessGuard::new(supervise_desktop(activation_process_id)?);",
        "    .map_err(|error| activation_error(\"cannot activate Codex Desktop AppX package\", error))?;\n    let desktop = ActivatedProcessGuard::new(activation_process_id, &previous, true)?;"
      ],
      [
        "    .map_err(|error| windows_error(\"cannot activate stock Codex Desktop\", error))?;\n    let desktop = ActivatedProcessGuard::new(supervise_desktop(activation_process_id)?);",
        "    .map_err(|error| windows_error(\"cannot activate stock Codex Desktop\", error))?;\n    let desktop = ActivatedProcessGuard::new(activation_process_id, &previous, false)?;"
      ],
      [
        "    #[test]\n    fn reads_exit_status_from_a_supervised_process()",
        "    #[test]\n    fn activation_does_not_take_ownership_of_a_preexisting_process() {\n        let mut child = Command::new(\"cmd.exe\")\n            .args([\"/d\", \"/q\"])\n            .stdin(std::process::Stdio::piped())\n            .stdout(std::process::Stdio::null())\n            .spawn()\n            .expect(\"start activation fixture\");\n        let pid = child.id();\n        let managed = super::ActivatedProcessGuard::new(pid, &[pid], true);\n        let stock = super::ActivatedProcessGuard::new(pid, &[pid], false);\n        let accepted = stock.is_ok();\n        drop(stock);\n        let alive = child.try_wait().expect(\"check fixture\").is_none();\n        drop(child.stdin.take());\n        child.wait().expect(\"reap activation fixture\");\n        assert!(matches!(managed, Err(super::PlatformError::Invalid(_))));\n        assert!(accepted && alive);\n    }\n\n    #[test]\n    fn reads_exit_status_from_a_supervised_process()"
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
