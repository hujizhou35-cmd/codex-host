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
b=$(find "$PWD/.lab/vendor/package" -type f -name codex.exe -print -quit)
test -n "$b"
export LAB_BIN=$(cygpath -w "$b")
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
git rev-parse FETCH_HEAD
sha256sum .lab/{bench-support,official-client,official-input,official-timing}.mjs
node .lab/official-timing.mjs 10
