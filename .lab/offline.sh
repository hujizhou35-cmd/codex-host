#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
(echo 'import {FileExternalThreadQueueStore} from "../src/external-thread-queue-store.js";'; sed '/const host = new AppServerHost({/a\    queuePersistence: new FileExternalThreadQueueStore(mappingStoreDirectory),' "$h/app-server-host-fixture.ts") >"$h/lab-host-fixture.ts"
cp .lab/restart.ts "$h/lab-restart.test.ts"

node .lab/queue-change.mjs persist equeue
p=packages/host-runtime/src/external-thread-queue.ts
t=packages/host-runtime/test/external-thread-queue-persistence.test.ts
git hash-object "$p" "$t"
test "$(git hash-object "$p")" = cf83c2816beb3f3542387b3f8e7cdecdc35e40bf
test "$(git hash-object "$t")" = 84136875a2af62b9fda56f6c085c4e665be62793
node node_modules/typescript/bin/tsc -b packages/host-runtime
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=default "$h/lab-restart.test.ts" "$t" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" -t '^(?!.*rejects symlink directories)'
e=packages/renderer-extension/test
node .lab/observations.mjs
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=default "$e/renderer-binding-probe-host-catalog.test.ts" -t 'lab:|discards a model refresh|keeps stock Codex usable|reconciliation|invalidates and refreshes'
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=default "$h/availability-cache.test.ts" "$h/shared-thread-bridge-list.test.ts" "$h/app-server-host.lightweight-delegation-reads.test.ts"
