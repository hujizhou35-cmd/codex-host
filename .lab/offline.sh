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
node .lab/disk-writes.mjs mapStore baselines msGroupTest
echo "CHECK mapped write order"
git hash-object "$mp" "$mt" "$mb"
test "$(git hash-object "$mp")" = "9cf7d2105dd37d7e30faa2ecce745f0b63ee0908"
test "$(git hash-object "$mt")" = "4adf620fe8dad1e1a0c0527a3099cfcc38f646e0"
test "$(git hash-object "$mb")" = "91294768f59377449de6793ca4437c806e122a29"
node node_modules/typescript/bin/tsc -b packages/mapping-store packages/host-runtime
vtest "$h/lab-group-fsync.test.ts" "$m/lab-drain.test.ts" "$mt"
vtest "$m/index.test.ts" -t 'serializes competing Native Session commits|serializes concurrent setDelegationStatus'
