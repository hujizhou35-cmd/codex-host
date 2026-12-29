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
p=packages/host-runtime/test
node node_modules/typescript/bin/tsc -b packages/mapping-store packages/harness-discovery packages/harness-adapter packages/protocol-core
node .lab/handback-extra.mjs
files=("$p/thread-handoff-return.test.ts" "$p/thread-handoff-return-recovery.test.ts" "$p/lab-handback-isolated.test.ts")
git hash-object "${files[@]}"
for pass in {1..10};do
 echo "HANDBACK_PASS $pass"
 node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "${files[@]}"
done
