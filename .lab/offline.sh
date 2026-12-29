#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
test -z "$(ip route show default)"
test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "5a164da37963edddcd1ab306176784d22ba7ef27"
node .lab/interruption-matrix.mjs base 10
node .lab/queue-change.mjs persist equeue
test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6"
node node_modules/typescript/bin/tsc -b packages/host-runtime
node .lab/interruption-matrix.mjs updated 10
vtest "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts" "$h/app-server-host.external-queue.test.ts" "$h/external-thread-queue.test.ts" "$h/external-thread-queue-persistence.test.ts"
