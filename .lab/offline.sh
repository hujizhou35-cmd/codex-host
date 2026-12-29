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
h=packages/host-runtime/test
test "$(git hash-object "$h/codex-auth.test.ts")" = "82b6d99faa11095282f43a4238090844a63e8067"
sed '/^interface FakeLoginProcess/,$d' "$h/codex-auth.test.ts" > "$h/lab-accounts.test.ts"
cat "$lab/accounts.ts" >> "$h/lab-accounts.test.ts"
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
vtest "$h/lab-accounts.test.ts"
vtest "$h/codex-auth.test.ts" -t 'auto-adopts live|rejects mutations|refuses live|refreshes file-backed|reports authChanged only|isolates stale in-flight'
git diff --exit-code
