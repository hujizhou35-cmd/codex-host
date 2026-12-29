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

test "$RUNNER_OS" = Windows
m=crates/launcher/src/main.rs; p=crates/launcher/src/launch_preferences.rs; d=docs/operations/codexhost-console.md; h=crates/launcher/src/host_service.rs
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/preference-lock.mjs" rlmain rlpref rlconsole
      rustfmt --edition 2024 --config skip_children=true "$p" "$m";;
    withdrawn) git restore --worktree -- "$p" "$m" "$d"; git diff --exit-code -- "$p" "$m" "$d" "$h";;
  esac
  echo "STAGE $stage"
  git hash-object "$m" "$p" "$d"
  cp "$m" "$lab/main-saved.rs"
  cp "$h" "$lab/service-saved.rs"
  node "$lab/guard-matrix.mjs"
  node "$lab/writer-hook.mjs"
  rust_tests
  "$bin" lab_conflict::independent_desktop_matrix --nocapture --test-threads=1
  node "$lab/writer-race.mjs" "$stage"
  cp "$lab/main-saved.rs" "$m"
  cp "$lab/service-saved.rs" "$h"
done
echo BLOBS58
git hash-object "$m" "$p" "$d"
git diff -U1 -- "$m" "$p" "$d"
git diff --exit-code -- "$h"
rustfmt --check --edition 2024 --config skip_children=true "$p" "$m"
rust_tests
"$bin" launch_preferences:: cli_help:: default_desktop_routes_follow_preferences_and_available_entrypoints classifies_only_the_three_startup_states recorded_launcher_requires_an_inspectable_matching_executable windows_launch_attempt_state_preserves_store_identity_and_bounds_fallbacks windows_direct_is_opt_in_and_cannot_choose_a_portable_installation --test-threads=1
cargo clippy --locked --offline --package codexhost-launcher --all-targets -- -D warnings

node tools/check-file-size.mjs
git diff --check
