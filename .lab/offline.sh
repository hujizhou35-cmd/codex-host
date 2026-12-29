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

test "$RUNNER_OS" = Windows
cp "$lab/queued-replay.mjs" "$lab/replay-matrix.mjs" .lab/
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

node .lab/replay-matrix.mjs steer-revision 10 manual-unknown-update auto-unknown-update now-unknown-update manual-defer-update manual-ok-update manual-reject-update manual-unknown-manual manual-unknown-plain manual-unknown-stale busy-unknown-update busy-defer-update manual-io-update
