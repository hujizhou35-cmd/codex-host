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

test -z "$(ip route show default)"
cp "$lab/retained.mjs" "$lab/native-visibility.mjs" "$lab/cache-edges.mjs" "$lab/synthetic-screenshot.mjs" .lab/
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

e=packages/renderer-extension/test
s=packages/renderer-extension/src/renderer-composer-dom.ts
t=packages/renderer-extension/test/renderer-native-fit-wrapper.test.ts
a=packages/host-runtime/src/shared-thread-bridge.ts
b=packages/host-runtime/test/shared-thread-bridge-list.test.ts
patch() { node "$lab/catalog-picker.mjs" "$@"; }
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
patch s5BridgeTest
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) patch s5Bridge;;
    withdrawn) patch -s5Bridge;;
  esac
  echo "STAGE catalog $stage $(git hash-object "$a")"
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  check "catalog-$stage" node --expose-gc .lab/retained.mjs "$stage" 10
  check "edges-$stage" node --expose-gc .lab/cache-edges.mjs "$stage"
  check "spec-catalog-$stage" probe "$b" "does not revive expired" "$stage" "not to be"
done
check catalog-regression vtest "$b" "$h/thread-list-aggregator.test.ts" "$h/external-thread-list.test.ts"
patch -s5Bridge -s5BridgeTest
git diff --exit-code -- "$a" "$b"
patch rFoldT
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) patch s5Renderer;;
    withdrawn) patch -s5Renderer;;
  esac
  echo "STAGE picker $stage $(git hash-object "$s")"
  check "picker-$stage" node .lab/native-visibility.mjs "$stage"
  check "spec-picker-$stage" probe "$t" "respects Desktop visibility" "$stage" "expected false to be true"
done
check picker-regression vtest "$t" "$e/renderer-binding-probe.test.ts" "$e/renderer-binding-probe-host-catalog.test.ts" "$e/renderer-agent-picker.test.ts" "$e/renderer-model-picker.test.ts" "$e/renderer-permission-mode-picker.test.ts" "$e/draft-selection-order.test.ts" "$e/agent-selection-state.test.ts"
check build-renderer node node_modules/typescript/bin/tsc -b packages/renderer-extension
patch s5Bridge s5BridgeTest
echo 'BLOBS50'
git hash-object "$s" "$t" "$a" "$b"
git diff -U1 -- "$s" "$t" "$a" "$b"
check prettier node node_modules/prettier/bin/prettier.cjs --check "$s" "$t" "$a" "$b"
check lint node node_modules/eslint/bin/eslint.js "$s" "$a"
check size node tools/check-file-size.mjs
check diff git diff --check
check screenshot node .lab/synthetic-screenshot.mjs
exit "$failure"
