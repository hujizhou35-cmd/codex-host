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
test "$(awk -F: 'NR>2 {gsub(/ /,"",$1);print $1}' /proc/self/net/dev)" = lo
export LAB_BIN=$(find "$PWD/.lab/vendor/package" -type f -name codex -print -quit)
test -n "$LAB_BIN"
chmod u+x "$LAB_BIN"
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
git rev-parse FETCH_HEAD
sha256sum .lab/{bench-support,official-client,official-input,official-timing}.mjs
node .lab/official-timing.mjs 10
