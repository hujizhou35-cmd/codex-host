#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
e=packages/renderer-extension/test
echo "BASE limits"
node .lab/capacity.mjs original
node .lab/queue-change.mjs equeue persist
test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6"
node node_modules/typescript/bin/tsc -b packages/host-runtime
echo "RECOVERY limits"
node .lab/capacity.mjs bounded
node .lab/queue-change.mjs -persist -equeue
node node_modules/typescript/bin/tsc -b packages/host-runtime
echo "SOURCE controls"
node .lab/observations.mjs
node .lab/recheck.mjs
bad=0
run_cases() {
  echo "::group::$1"
  local stage="$1"
  shift
  local result=0
  node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=2 --reporter=default "$@" || result=$?
  echo "STATUS $stage $result"
  echo "::endgroup::"
  if [ "$result" != 0 ]; then bad=1; fi
}
run_cases controls "$e/renderer-binding-probe.test.ts" "$e/renderer-agent-picker.test.ts" "$e/renderer-native-fit-wrapper.test.ts" "$e/agent-selection-state.test.ts" "$e/draft-selection-order.test.ts" "$e/renderer-binding-probe-host-catalog.test.ts"
run_cases availability "$h/availability-cache.test.ts" 
run_cases history "$h/shared-thread-bridge-list.test.ts" "$h/app-server-host.lightweight-delegation-reads.test.ts"
run_cases update "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
exit "$bad"
