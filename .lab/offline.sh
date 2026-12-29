#!/usr/bin/env bash
set -euo pipefail
ip -o link show
test "$(awk -F: 'NR>2 {gsub(/ /,"",$1);print $1}' /proc/self/net/dev)" = lo
test -z "$(ip route show default)"
export HOME="$PWD/.lab/isolated-user"
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
export LAB_BIN=$(find "$PWD/.lab/vendor/package" -type f -name codex -print -quit)
test -n "$LAB_BIN"
chmod u+x "$LAB_BIN"
"$LAB_BIN" --version
lab="$PWD/.lab"
cd "$(cat .lab/legacy-dir)"
node scripts/apply-dependency-patches.mjs
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
cp "$lab/server-probe.ts" "$h/lab-server.test.ts"
cp "$lab/version-routing.ts" "$h/lab-routing.test.ts"
cp "$lab/late-replies.ts" "$h/lab-late-replies.test.ts"
vtest "$h/lab-routing.test.ts" "$h/lab-server.test.ts" "$h/lab-late-replies.test.ts"
