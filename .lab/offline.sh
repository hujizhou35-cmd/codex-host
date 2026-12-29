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

p=crates/launcher/src/host_service_tests.rs
git hash-object Cargo.lock Cargo.toml crates/launcher/Cargo.toml
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/copy-identity.mjs" lht8;;
    withdrawn) node "$lab/copy-identity.mjs" -lht8;;
  esac
  echo "STAGE $stage $(git hash-object "$p")"
  status=0
  cargo clippy --package codexhost-launcher --all-targets --offline --locked -- -D warnings > "$lab/diagnostic.log" 2>&1 || status=$?
  grep -E '(error:|host_service_tests.rs:|Finished |wrong_pid|wrong_start)' "$lab/diagnostic.log" || true
  if [[ "$stage" == upstream || "$stage" == withdrawn ]];then
    git diff --exit-code -- "$p"
    if [[ "$status" != 101 || "$(grep -c 'error: using .*clone.*on type .*ProcessIdentity' "$lab/diagnostic.log")" != 2 ]];then tail -64 "$lab/diagnostic.log";exit 1;fi
  else
    if [[ "$status" != 0 ]];then tail -64 "$lab/diagnostic.log";exit 1;fi
  fi
  rust_tests
  echo "IDENTITY_TESTS $stage"
  for i in {1..10}; do
    "$bin" cleanup_error_is_returned_only_for_the_matching_supervisor_identity --test-threads=1 > "$lab/condition.log" 2>&1 || { tail -35 "$lab/condition.log";exit 1; }
    grep -E 'test result: ok. 1 passed; 0 failed' "$lab/condition.log"
  done
done
rustfmt --edition 2024 --check --config skip_children=true "$p"
git diff --check
git diff -U1 -- "$p"
echo "BLOBS55"
git hash-object "$p"
node tools/check-file-size.mjs
