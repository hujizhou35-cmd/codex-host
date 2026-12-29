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
cp .lab/restart-capacity.ts "$h/lab-restart.test.ts"

p=packages/host-runtime/src/external-thread-queue.ts
t="$h/external-thread-queue.test.ts"
s="$h/external-thread-queue-persistence.test.ts"
node .lab/recovery-capacity.mjs persist eqbase
node .lab/recovery-capacity.mjs equeue
git hash-object "$p" "$t" "$s"
node node_modules/typescript/bin/tsc -b packages/host-runtime
node .lab/capacity.mjs expect-fix
vtest "$h/lab-restart.test.ts" "$s" "$t" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" -t '^(?!.*rejects symlink directories)'
