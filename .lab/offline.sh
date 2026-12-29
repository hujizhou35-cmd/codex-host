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

p=packages/host-runtime/src/external-thread-queue.ts
t=packages/host-runtime/test/external-thread-queue-persistence.test.ts
node .lab/queue-change.mjs persist
red() {
  test "$(git hash-object "$h/external-thread-queue.test.ts")" = "cfa539ff36bcd8d6e1ce496c9cb0352bd04d9e82"
  test "$(git hash-object "$p")" = "5a164da37963edddcd1ab306176784d22ba7ef27"
  if vtest "$h/lab-restart.test.ts" "$t" >"$HOME/red-queue.txt" 2>&1; then echo 'wanted pending replay failures'; exit 1; fi
  sed -i -E 's/\x1b\[[0-9;]*m//g' "$HOME/red-queue.txt"
  grep -E 'PROBE |QUEUE |HOST replay |EVICT |AssertionError|^ FAIL|^ *Tests |also failed|Error:' "$HOME/red-queue.txt" | head -65
  tail -26 "$HOME/red-queue.txt"
  ! grep -Fq ENOTEMPTY "$HOME/red-queue.txt" || exit 1
  grep -Fq "QUEUE steady { duplicate: 0, acceptedConflict: 0 }" "$HOME/red-queue.txt"
  grep -Fq "QUEUE restart { duplicate: 10, acceptedConflict: 10 }" "$HOME/red-queue.txt"
  grep -Fq "QUEUE interrupted delivery { duplicate: 10, acceptedConflict: 10 }" "$HOME/red-queue.txt"
  grep -Fq "16 failed | 4 passed" "$HOME/red-queue.txt"
  grep -Fq "FAIL  $t" "$HOME/red-queue.txt"
  test "$(grep -Fc 'HOST replay before/after 1 2 stable receipt false' "$HOME/red-queue.txt")" = 10
}
echo "RESTART before"
red
echo "RESTART patched"
node .lab/queue-change.mjs equeue
git hash-object "$p" "$t"
if ! node node_modules/prettier/bin/prettier.cjs --check "$p" "$t"; then
  node node_modules/prettier/bin/prettier.cjs "$p" | diff -u "$p" - || true
  exit 1
fi
node node_modules/typescript/bin/tsc -b packages/host-runtime
node node_modules/eslint/bin/eslint.js "$p"
vtest "$h/lab-restart.test.ts" "$t" "$h/external-thread-queue.test.ts"
echo "RESTART source change removed"
node .lab/queue-change.mjs -equeue
red
echo "RESTART restored and related checks"
node .lab/queue-change.mjs equeue
git hash-object "$p" "$t"
vtest "$h/lab-restart.test.ts" "$t" "$h/external-thread-queue.test.ts" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts"
