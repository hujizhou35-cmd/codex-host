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
paths=(crates/launcher/src/main.rs crates/launcher/src/cli_help.rs crates/launcher/src/launch_preferences.rs docs/operations/codexhost-console.md)
for phase in baseline changed withdrawn restored; do
  case "$phase" in
    changed|restored) node "$lab/guard.mjs" lmain lhelp lpref lconsole;;
    withdrawn) node "$lab/guard.mjs" -lmain -lhelp -lpref -lconsole;;
  esac
  echo "PHASE $phase"
  if [[ "$phase" == changed || "$phase" == restored ]]; then
    test "$(git hash-object crates/launcher/src/main.rs)" = "06c098469abb7c924acde37ebbf2843a90ab7b01" && echo "MATCH 06c098469abb7c924acde37ebbf2843a90ab7b01 crates/launcher/src/main.rs" || { git hash-object crates/launcher/src/main.rs; exit 1; }
test "$(git hash-object crates/launcher/src/cli_help.rs)" = "4f7008171569c226a2869edb1491cf53c4aa8387" && echo "MATCH 4f7008171569c226a2869edb1491cf53c4aa8387 crates/launcher/src/cli_help.rs" || { git hash-object crates/launcher/src/cli_help.rs; exit 1; }
test "$(git hash-object crates/launcher/src/launch_preferences.rs)" = "a5ff3b7ae83395d928aaec10866cda2271b0406b" && echo "MATCH a5ff3b7ae83395d928aaec10866cda2271b0406b crates/launcher/src/launch_preferences.rs" || { git hash-object crates/launcher/src/launch_preferences.rs; exit 1; }
test "$(git hash-object docs/operations/codexhost-console.md)" = "9b7fa902e7dbc8a926851bc4c9c18182c53d39c4" && echo "MATCH 9b7fa902e7dbc8a926851bc4c9c18182c53d39c4 docs/operations/codexhost-console.md" || { git hash-object docs/operations/codexhost-console.md; exit 1; }
  else
    git diff --exit-code -- "${paths[@]}"
  fi
  cp "${paths[0]}" "$lab/frozen.rs"
  node "$lab/guard-matrix.mjs"
  rust_tests
  "$bin" lab_conflict::independent_desktop_matrix --nocapture --test-threads=1
  cp "$lab/frozen.rs" "${paths[0]}"
done
rustfmt --check --edition 2024 --config skip_children=true "${paths[@]:0:3}"
git hash-object "${paths[@]}"
rust_tests
"$bin" launch_preferences:: cli_help:: default_desktop_routes_follow_preferences_and_available_entrypoints classifies_only_the_three_startup_states recorded_launcher_requires_an_inspectable_matching_executable windows_launch_attempt_state_preserves_store_identity_and_bounds_fallbacks windows_direct_is_opt_in_and_cannot_choose_a_portable_installation --test-threads=1
cargo clippy --locked --offline --package codexhost-launcher --bin codexhost -- -D warnings

node tools/check-file-size.mjs

git diff --check
echo "Reverting the launcher candidate in this disposable tree before independent Host checks"
node "$lab/guard.mjs" -lmain -lhelp -lpref -lconsole
git diff --exit-code -- "${paths[@]}"
p=packages/host-runtime/src/external-thread-queue.ts
s=packages/host-runtime/src/external-thread-queue-store.ts
e=packages/host-runtime/src/external-turn-steering.ts
a=packages/host-runtime/src/app-server-host.ts
t=packages/host-runtime/test/external-thread-queue-persistence.test.ts
d=docs/architecture/external-thread-queue.md
src=("$p" "$s" "$e" "$a")
steer=packages/host-runtime/test/external-turn-steering.test.ts
all=("${src[@]}" "$t" "$d" "$steer")
qtest=packages/host-runtime/test/external-thread-queue.test.ts
cp "$lab/delivery.mjs" .lab/interrupt.mjs



vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
node "$lab/durable.mjs" s1qa s1qs s1st nApp s1p s1doc qsteer
node node_modules/prettier/bin/prettier.cjs --write "$steer"
echo "WIN_QUEUED"
git hash-object "${all[@]}"
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
node .lab/delivery-matrix.mjs after 10
node .lab/reservation-edges.mjs
vtest "$t" "$qtest" "$h/app-server-host.external-queue.test.ts" "$h/external-turn-steering.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
