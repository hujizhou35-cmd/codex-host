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
test -z "$(ip route show default)"
node "$lab/index.mjs"
cp "$lab/interrupt.mjs" "$lab/crash-matrix.mjs" .lab/
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
node .lab/crash-matrix.mjs before 10
