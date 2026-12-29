#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$PWD/.lab"
p=packages/host-runtime/src/external-thread-queue.ts
t=packages/host-runtime/test/external-thread-queue.test.ts
s=packages/host-runtime/test/external-thread-queue-persistence.test.ts
node .lab/queue-change.mjs equeue
test "$(git hash-object "$p")" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6"
cp "$p" "$HOME/merged.ts"
cd "$(cat .lab/snapshot-dir)"
node scripts/apply-dependency-patches.mjs
mkdir -p .lab
cp "$lab/capacity.mjs" .lab/
cp "$p" "$HOME/final.ts"
node node_modules/prettier/bin/prettier.cjs --check "$p" "$t"
node node_modules/eslint/bin/eslint.js "$p"
node tools/check-file-size.mjs
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
(echo 'import {FileExternalThreadQueueStore} from "../src/external-thread-queue-store.js";'; sed '/const host = new AppServerHost({/a\    queuePersistence: new FileExternalThreadQueueStore(mappingStoreDirectory),' "$h/app-server-host-fixture.ts") >"$h/lab-host-fixture.ts"
cp "$lab/restart-capacity.ts" "$h/lab-restart.test.ts"

for stage in merged fixed withdrawn restored; do
  echo "STAGE $stage"
  case "$stage" in
    merged|withdrawn)
      cp "$HOME/merged.ts" "$p"
      test "$(git hash-object "$p")" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6"
      node node_modules/typescript/bin/tsc -b packages/host-runtime
      node .lab/capacity.mjs "$stage" |tee "$HOME/replay.txt"
      grep -Fq 'persisted 257 {"duplicated":10,"advanced":10,"wrongAccepted":10,"rejected":0}' "$HOME/replay.txt"
      grep -Fq 'later arrivals 256 {"duplicates":10,"wrongAccepted":10}' "$HOME/replay.txt"
      if vtest "$t" >"$HOME/expect-red" 2>&1; then echo 'missing regression'; exit 1; fi
      tail -32 "$HOME/expect-red"
      grep -q 'rejects an ambiguous client identity after its add receipt expires' "$HOME/expect-red"
      grep -q '1 failed | 10 passed' "$HOME/expect-red"
      ;;
    fixed|restored)
      cp "$HOME/final.ts" "$p"
      test "$(git hash-object "$p")" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371"
      node node_modules/typescript/bin/tsc -b packages/host-runtime
      node .lab/capacity.mjs expect-fix
      vtest "$t" "$s" "$h/lab-restart.test.ts"
      ;;
  esac
done
git diff --exit-code -- "$p" "$t" "$s"
vtest "$h/lab-restart.test.ts" "$s" "$t" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
