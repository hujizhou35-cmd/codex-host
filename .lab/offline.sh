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
failed(){
  echo "BOUNDS $1"
  git hash-object "$p" "$t" "$s"
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  if vtest "$h/lab-restart.test.ts" "$s" "$t" >"$HOME/limits-red.txt" 2>&1; then echo "Missing queue failure"; exit 1; fi
  sed -i -E 's/\x1b\[[0-9;]*m//g' "$HOME/limits-red.txt"
  grep -E 'AssertionError| FAIL |^ +Tests |^QUEUE |^HOST replay before' "$HOME/limits-red.txt" | tail -20
  grep -q "FAIL  .*external-thread-queue.test.ts.*rejects an ambiguous client identity" "$HOME/limits-red.txt"
  node .lab/capacity.mjs "$1" | tee "$HOME/bounds.txt"
  grep -Fq 'persisted 257 {"duplicated":10,"advanced":10,"wrongAccepted":10,"rejected":0}' "$HOME/bounds.txt"
  grep -Fq 'later arrivals 256 {"duplicates":10,"wrongAccepted":10}' "$HOME/bounds.txt"
}
passed(){
  echo "BOUNDS $1"
  git hash-object "$p" "$t" "$s"
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  node .lab/capacity.mjs expect-fix
  vtest "$h/lab-restart.test.ts" "$s" "$t"
}
test "$(git hash-object "$p")" = "5a164da37963edddcd1ab306176784d22ba7ef27"
failed original
node .lab/queue-change.mjs equeue
test "$(git hash-object "$p")" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6"
failed bounded
node .lab/queue-change.mjs -equeue
node .lab/recovery-capacity.mjs equeue
if ! node node_modules/prettier/bin/prettier.cjs --check "$p" "$t" "$s"; then
  for f in "$p" "$t" "$s";do node node_modules/prettier/bin/prettier.cjs "$f"|diff -u "$f" -||true;done
  exit 1
fi
node node_modules/eslint/bin/eslint.js "$p"
passed fixed
node .lab/recovery-capacity.mjs -equeue
node .lab/queue-change.mjs equeue
failed reverted
node .lab/queue-change.mjs -equeue
node .lab/recovery-capacity.mjs equeue
passed restored
node .lab/interruption-matrix.mjs updated 10
vtest "$h/lab-restart.test.ts" "$s" "$t" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
