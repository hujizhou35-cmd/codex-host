#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$(mktemp -d)"
cp .lab/*.{mjs,ts,sh} "$lab/"
cd "$(cat .lab/snapshot-dir)"

mkdir -p .lab

test "$RUNNER_OS" = Windows
cp "$lab/retained.mjs" "$lab/native-visibility.mjs" "$lab/cache-edges.mjs" "$lab/synthetic-screenshot.mjs" .lab/
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

e=packages/renderer-extension/test
s=packages/renderer-extension/src/renderer-composer-dom.ts
t=packages/renderer-extension/test/renderer-native-fit-wrapper.test.ts
a=packages/host-runtime/src/shared-thread-bridge.ts
b=packages/host-runtime/test/shared-thread-bridge-list.test.ts
apply_candidate() { node "$lab/catalog-picker.mjs" "$@"; }
failure=0
check() {
  local key="$1"
  shift
  echo "::group::$key";local result=0
  "$@" || result=$?
  echo "SCENARIO $key $result"
  echo '::endgroup::'
  if [[ "$result" != 0 ]]; then failure=1; fi
}
probe() {
  local file="$1" pattern="$2" stage="$3" expected="$4"
  local out="$HOME/test-result.log"
  local res=0
  vtest "$file" -t "$pattern" >"$out" 2>&1 || res=$?
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if ! [[ "$res" == 1 ]] || ! grep -Fq "$expected" "$out" || ! grep -Eq '1 failed' "$out"; then tail -35 "$out";return 1;fi
    echo "Observed predicted failure for $file"
  else
    if [[ "$res" != 0 ]]; then tail -40 "$out";return "$res"; fi
    grep -E 'Tests +1 passed' "$out"
  fi
}
apply_candidate s5BridgeTest
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) apply_candidate s5Bridge;;
    withdrawn) apply_candidate -s5Bridge;;
  esac
  echo "STAGE catalog $stage $(git hash-object "$a")"
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  check "catalog-$stage" node --expose-gc .lab/retained.mjs "$stage" 20
  check "edges-$stage" node --expose-gc .lab/cache-edges.mjs "$stage"
  check "spec-catalog-$stage" probe "$b" "does not revive expired" "$stage" "not to be"
done
check catalog-regression vtest "$b" "$h/thread-list-aggregator.test.ts" "$h/external-thread-list.test.ts"
apply_candidate -s5Bridge -s5BridgeTest
git diff --exit-code -- "$a" "$b"
apply_candidate rFoldT
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) apply_candidate s5Renderer;;
    withdrawn) apply_candidate -s5Renderer;;
  esac
  echo "STAGE picker $stage $(git hash-object "$s")"
  check "picker-$stage" node .lab/native-visibility.mjs "$stage"
  check "spec-picker-$stage" probe "$t" "respects Desktop visibility" "$stage" "expected false to be true"
done
check picker-regression vtest "$t" "$e/renderer-binding-probe.test.ts" "$e/renderer-binding-probe-host-catalog.test.ts" "$e/renderer-agent-picker.test.ts" "$e/renderer-model-picker.test.ts" "$e/renderer-permission-mode-picker.test.ts" "$e/draft-selection-order.test.ts" "$e/agent-selection-state.test.ts"
check build-renderer node node_modules/typescript/bin/tsc -b packages/renderer-extension
apply_candidate s5Bridge s5BridgeTest
echo 'BLOBS52'
git hash-object "$s" "$t" "$a" "$b"
git diff -U1 -- "$s" "$t" "$a" "$b"
check prettier node node_modules/prettier/bin/prettier.cjs --check "$s" "$t" "$a" "$b"
check lint node node_modules/eslint/bin/eslint.js "$s" "$a"
check size node tools/check-file-size.mjs
check diff git diff --check
echo 'Hash validation for the Windows candidates'
test "$(git hash-object "packages/renderer-extension/src/renderer-composer-dom.ts")" = "93c4685e310a811513cdc6f3678f003a8d37d19c"
test "$(git hash-object "packages/renderer-extension/test/renderer-native-fit-wrapper.test.ts")" = "ff4ec88102a43064462d4fee358e6696eb8fb305"
test "$(git hash-object "packages/host-runtime/src/shared-thread-bridge.ts")" = "f6ad52ad28d0f55bf2c44db44a04d5a7db4438b6"
test "$(git hash-object "packages/host-runtime/test/shared-thread-bridge-list.test.ts")" = "2d5be39f5bde79339720200fe0357f065ca04ca6"
exit "$failure"
