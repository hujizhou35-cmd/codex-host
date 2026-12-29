#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
m=packages/mapping-store/test
cp .lab/group-fsync.ts "$h/lab-group-fsync.test.ts"
cp .lab/drain.ts "$m/lab-drain.test.ts"
mp=packages/mapping-store/src/mapping-store.ts
mt=packages/mapping-store/test/group-rooms.test.ts
mb=tools/file-size-baseline.json
node .lab/split-writes.mjs mapStore baselines msGroupTest
echo "CHECK mapped write order"
git hash-object "$mp" "$mt" "$mb"
test "$(git hash-object "$mp")" = "9cf7d2105dd37d7e30faa2ecce745f0b63ee0908"
test "$(git hash-object "$mt")" = "6df8bbdbb659e6459ca773fe91ad029c02aee5c0"
test "$(git hash-object "$mb")" = "91294768f59377449de6793ca4437c806e122a29"
node node_modules/typescript/bin/tsc -b packages/mapping-store packages/host-runtime
vtest "$h/lab-group-fsync.test.ts" "$m/lab-drain.test.ts" "$mt"
vtest "$m/index.test.ts" -t 'serializes competing Native Session commits|serializes concurrent setDelegationStatus'
node .lab/split-writes.mjs -mapStore -baselines -msGroupTest
test "$(git hash-object "$mp")" = "5fc3295ba70ad74b70bdde02254ab27ec64352fa"
echo "CHECK queue recovery"
(echo 'import {FileExternalThreadQueueStore} from "../src/external-thread-queue-store.js";'; sed '/const host = new AppServerHost({/a\    queuePersistence: new FileExternalThreadQueueStore(mappingStoreDirectory),' "$h/app-server-host-fixture.ts") >"$h/lab-host-fixture.ts"
cp .lab/restart.ts "$h/lab-restart.test.ts"

node .lab/queue-change.mjs persist equeue
git hash-object packages/host-runtime/src/external-thread-queue.ts packages/host-runtime/test/external-thread-queue-persistence.test.ts packages/host-runtime/test/external-thread-queue.test.ts
test "$(git hash-object "packages/host-runtime/test/external-thread-queue.test.ts")" = "cfa539ff36bcd8d6e1ce496c9cb0352bd04d9e82"
node node_modules/typescript/bin/tsc -b packages/mapping-store packages/host-runtime
if grep -q DELEGATION_WRITES packages/mapping-store/dist/mapping-store.js; then exit 1;fi
vtest "$h/lab-restart.test.ts" "$h/external-thread-queue.test.ts" "$h/external-thread-queue-persistence.test.ts" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" -t '^(?!.*rejects symlink directories)'
