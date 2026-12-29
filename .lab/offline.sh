#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$PWD/.lab"
cd "$(cat .lab/snapshot-dir)"
mkdir -p .lab
export PATH="$(cat "$lab/bin-dir"):$PATH" CARGO_NET_OFFLINE=true CARGO_TERM_COLOR=never
if [[ "$RUNNER_OS" == Windows ]]; then
  export CARGO_HOME="$(cygpath -w "$lab/cargo-home")"
  export TEMP="$HOME" TMP="$HOME"
else
  export CARGO_HOME="$lab/cargo-home"
  test -z "$(ip route show default)"
fi
rustc -V
cargo -V
command -v rustc
rust_tests() {
  cargo test --locked --offline --package codexhost-launcher --bin codexhost --no-run --message-format=json-render-diagnostics > "$lab/compiled.jsonl"
  bin=$(node --input-type=module -e 'import fs from "node:fs";const outputs=fs.readFileSync(0,"utf8").trim().split(/\r?\n/).map(JSON.parse).filter(x=>x.reason==="compiler-artifact"&&x.profile?.test&&x.target.name==="codexhost"&&x.executable); if(outputs.length!==1)throw Error("Expected one launcher test executable");console.log(outputs[0].executable)' < "$lab/compiled.jsonl")
  if [[ "$RUNNER_OS" == Windows ]]; then
    export LAB_TEST_EXE="$bin"
    pwsh -NoProfile -Command '$ErrorActionPreference="Stop"; $f=Get-Item -LiteralPath $env:LAB_TEST_EXE; if ($f.Name -notmatch "^codexhost-[0-9a-f]+\.exe$" -or $f.Directory.Name -ne "deps") {throw "Unexpected test path"}; New-NetFirewallRule -DisplayName "No test network" -Direction Outbound -Action Block -Program $f.FullName -Profile Any | Out-Null'
    bin=$(cygpath -u "$bin")
  fi
  "$bin" --list | grep -E '(classif|launch_preferences|running_desktop|running_codex|launcher_is_current|windows_launch_attempt|windows_direct_is|reclassif|pref.*cli|startup_state|unmanaged_desktop|cli_help)' || true
}
node "$lab/guard.mjs" lmain lhelp lpref lconsole
paths=(crates/launcher/src/main.rs crates/launcher/src/cli_help.rs crates/launcher/src/launch_preferences.rs docs/operations/codexhost-console.md)
cp crates/launcher/src/launch_preferences.rs "$lab/preformat.rs"
rustfmt --edition 2024 --config skip_children=true "${paths[@]:0:3}"
git diff --stat
diff -U2 "$lab/preformat.rs" crates/launcher/src/launch_preferences.rs || true
echo CANDIDATE48
git hash-object "${paths[@]}"
rust_tests
"$bin" launch_preferences:: cli_help:: default_desktop_routes_follow_preferences_and_available_entrypoints classifies_only_the_three_startup_states recorded_launcher_requires_an_inspectable_matching_executable windows_launch_attempt_state_preserves_store_identity_and_bounds_fallbacks windows_direct_is_opt_in_and_cannot_choose_a_portable_installation --test-threads=1
cargo clippy --locked --offline --package codexhost-launcher --bin codexhost -- -D warnings

node tools/check-file-size.mjs
