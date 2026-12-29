#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$PWD/.lab"
cd "$(cat .lab/snapshot-dir)"
node scripts/apply-dependency-patches.mjs
mkdir -p .lab
p=packages/host-runtime/src/external-thread-queue.ts
s=packages/host-runtime/src/external-thread-queue-store.ts
e=packages/host-runtime/src/external-turn-steering.ts
a=packages/host-runtime/src/app-server-host.ts
t=packages/host-runtime/test/external-thread-queue-persistence.test.ts
d=docs/architecture/external-thread-queue.md
src=("$p" "$s" "$e" "$a")
all=("${src[@]}" "$t" "$d")
qtest=packages/host-runtime/test/external-thread-queue.test.ts
test "$(git hash-object "$p")" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6"
node "$lab/merge-queue.mjs" equeue eqbase
test "$(git hash-object "$p")" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371"
test "$(git hash-object "$qtest")" = "72ca29421e1ce2183747f395ae67ba923aa4fa99"
git add "$p" "$qtest"
cp "$lab/interrupt.mjs" "$lab/crash-matrix.mjs" .lab/
node "$lab/durable.mjs" s1qa s1qs s1st nApp s1p s1doc
node node_modules/prettier/bin/prettier.cjs --write "${src[@]}" "$t"
git diff --stat
git hash-object "${all[@]}"
git diff -U1 -- "${src[@]}" "$t"
node tools/check-file-size.mjs
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
node .lab/crash-matrix.mjs after 2
vtest "$t" "$qtest" "$h/app-server-host.external-queue.test.ts" "$h/external-turn-steering.test.ts" "$h/app-server-host.queue-admission.test.ts"
node node_modules/eslint/bin/eslint.js "${src[@]}"
