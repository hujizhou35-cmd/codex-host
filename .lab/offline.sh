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
  cargo test --locked --offline --package codexhost-platform --lib --no-run --message-format=json-render-diagnostics > "$lab/compiled.jsonl"
  bin=$(node --input-type=module -e 'import fs from "node:fs";const outputs=fs.readFileSync(0,"utf8").trim().split(/\r?\n/).map(JSON.parse).filter(x=>x.reason==="compiler-artifact"&&x.profile?.test&&x.target.name==="codexhost_platform"&&x.executable); if(outputs.length!==1)throw Error("Expected one platform test executable");console.log(outputs[0].executable)' < "$lab/compiled.jsonl")
  if [[ "$RUNNER_OS" == Windows ]]; then
    export LAB_TEST_EXE="$bin"
    pwsh -NoProfile -Command '$ErrorActionPreference="Stop"; $f=Get-Item -LiteralPath $env:LAB_TEST_EXE; if ($f.Name -notmatch "^codexhost_platform-[0-9a-f]+\.exe$" -or $f.Directory.Name -ne "deps") {throw "Unexpected test path"}; New-NetFirewallRule -DisplayName "No test network" -Direction Outbound -Action Block -Program $f.FullName -Profile Any | Out-Null'
    bin=$(cygpath -u "$bin")
  fi
  "$bin" --list > "$lab/platform-tests.txt"
}
test "$RUNNER_OS" = Windows
export CARGO_PROFILE_TEST_OPT_LEVEL=2 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_BUILD_JOBS=4
sha256sum Cargo.lock .lab/{owned-*.rs,isolated-platform.mjs}
measured(){
 cp .lab/guard-options.rs .lab/owned-activation.rs
 node .lab/isolated-platform.mjs
 rust_tests
 grep 'isolated_activation::disposable_child: test' "$lab/platform-tests.txt"
 grep 'isolated_walk::process_lookup: test' "$lab/platform-tests.txt"
 "$bin" --exact windows_desktop::isolated_activation::failure_cleanup --nocapture --test-threads=1

}

p=crates/platform/src/windows_desktop.rs
q=crates/platform/src/windows_process.rs
r=crates/platform/src/process.rs
for stage in original fixed withdrawn restored; do
  export ARM="$stage"; echo STAGE "$stage"
  git restore --worktree -- "$p" "$q" "$r"
  git diff --exit-code -- "$p" "$q" "$r"
  case "$stage" in
  fixed|restored)
    node .lab/activation-change.mjs swDesk
    rustfmt --edition 2024 --config skip_children=true "$p"
    ;;
  esac
  git hash-object "$p" "$q" "$r"
  cp "$p" "$lab/verified.rs"
  measured
done
git restore --worktree -- "$q" "$r" .lab/owned-activation.rs
cp "$lab/verified.rs" "$p"
git diff --exit-code -- "$q" "$r"
echo BLOBS91
git hash-object "$p"
git diff -U1 -- "$p"
echo ENDDIFF91
git diff --check -- "$p"
rustfmt --edition 2024 --config skip_children=true --check "$p"
node tools/check-file-size.mjs
rust_tests
"$bin" windows_desktop::tests::activation_does_not_take_ownership windows_desktop::tests::quotes_packaged_activation windows_desktop::tests::rejects_invalid_appx windows_desktop::tests::builds_a_sorted process::windows_tests:: process_store_desktop::tests:: --test-threads=1
cargo clippy --locked --offline --package codexhost-platform --all-targets -- -D warnings
echo ACTIVATION_PASS
