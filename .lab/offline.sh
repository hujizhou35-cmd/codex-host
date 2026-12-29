#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
e=packages/renderer-extension/test
export NO_COLOR=1
(echo 'import {FileExternalThreadQueueStore} from "../src/external-thread-queue-store.js";'; sed '/const host = new AppServerHost({/a\    queuePersistence: new FileExternalThreadQueueStore(mappingStoreDirectory),' "$h/app-server-host-fixture.ts") >"$h/lab-host-fixture.ts"
cp .lab/restart.ts "$h/lab-restart.test.ts"

node .lab/observations.mjs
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
run_cases controls "$e/renderer-binding-probe.test.ts" "$e/renderer-agent-picker.test.ts" "$e/renderer-native-fit-wrapper.test.ts" "$e/agent-selection-state.test.ts" "$e/draft-selection-order.test.ts"
run_cases late-model "$e/renderer-binding-probe-host-catalog.test.ts" -t 'lab:|discards a model refresh|keeps stock Codex usable|reconciliation|invalidates and refreshes'
run_cases restart "$h/update-recovery-runner.test.ts" "$h/external-thread-queue-persistence.test.ts" "$h/lab-restart.test.ts"
run_cases native "$h/native-thread-idle-release.test.ts" -t 'prunes stale pending text'
run_cases availability "$h/availability-cache.test.ts"
run_cases reads "$h/shared-thread-bridge-list.test.ts" "$h/app-server-host.lightweight-delegation-reads.test.ts"
exit "$bad"
