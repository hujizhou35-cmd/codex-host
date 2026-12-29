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
cp "$lab/retained.mjs" "$lab/availability-load.mjs" "$lab/native-visibility.mjs" .lab/
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

node node_modules/typescript/bin/tsc -b packages/renderer-extension
e=packages/renderer-extension/test
bad=0
measure() {
  local key="$1"
  shift
  echo "::group::$key"
  local status=0
  "$@" || status=$?
  echo "SCENARIO $key $status"
  echo '::endgroup::'
  if [[ "$status" != 0 ]]; then bad=1; fi
}
measure render node .lab/native-visibility.mjs inspect
measure availability node .lab/availability-load.mjs
measure lists node --expose-gc .lab/retained.mjs inspect 10
measure renderer vtest "$e/renderer-binding-probe.test.ts" "$e/renderer-binding-probe-host-catalog.test.ts" "$e/renderer-native-fit-wrapper.test.ts" "$e/agent-selection-state.test.ts"
measure catalog vtest "$h/availability-cache.test.ts" "$h/shared-thread-bridge-list.test.ts" "$h/thread-list-aggregator.test.ts" "$h/external-thread-list.test.ts"
measure web-service vtest apps/web-ui/packages/client/ui-model-selection/test/catalog.test.ts
echo "Runner Chrome and fonts for isolated screenshot feasibility"
command -v google-chrome && google-chrome --version
fc-list :lang=zh family | head -4 || true
exit "$bad"
