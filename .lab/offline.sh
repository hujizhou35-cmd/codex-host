#!/usr/bin/env bash
set -euo pipefail
ip -o link show
test "$(awk -F: 'NR>2 {gsub(/ /,"",$1);print $1}' /proc/self/net/dev)" = lo
test -z "$(ip route show default)"
export HOME="$PWD/.lab/isolated-user"
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
export LAB_BIN=$(find "$PWD/.lab/vendor/package" -type f -name codex -print -quit)
test -n "$LAB_BIN"
chmod u+x "$LAB_BIN"
"$LAB_BIN" --version
cp .lab/server-probe.ts "$h/lab-server.test.ts"

p=packages/mapping-store/src/mapping-store.ts
build_store(){
 node node_modules/typescript/bin/tsc -b packages/mapping-store packages/host-runtime
 git hash-object "$p"
}
blocked(){
  if vtest "$h/lab-server.test.ts" >"$HOME/blocked.txt" 2>&1; then echo 'expected unrelated section wait';exit 1;fi
  sed -i -E 's/\x1b\[[0-9;]*m//g' "$HOME/blocked.txt"
  grep -F "HYBRID " "$HOME/blocked.txt" | sort | uniq -c || true
  tail -30 "$HOME/blocked.txt"
  test "$(grep -Fc "HYBRID host source=5 client=0 status=running" "$HOME/blocked.txt")" = 10
  test "$(grep -Fc "HYBRID ordinary source=5 client=5" "$HOME/blocked.txt")" = 10
  test "$(grep -Fc "HYBRID direct source=5 client=5" "$HOME/blocked.txt")" = 10
  grep -Fq '10 failed | 20 passed' "$HOME/blocked.txt"
}
ok(){
  if ! vtest "$h/lab-server.test.ts" >"$HOME/free.txt" 2>&1; then tail -55 "$HOME/free.txt";exit 1;fi
  grep -F "HYBRID " "$HOME/free.txt" | sort | uniq -c
  tail -7 "$HOME/free.txt"
  test "$(grep -Fc "HYBRID host source=5 client=5 status=completed" "$HOME/free.txt")" = 10
  grep -Fq '30 passed' "$HOME/free.txt"
}
echo "HYBRID original"
blocked
echo "HYBRID fixed"
node .lab/split-writes.mjs mapStore
build_store
ok
echo "HYBRID withdrawn"
node .lab/split-writes.mjs -mapStore
build_store
blocked
echo "HYBRID restored"
node .lab/split-writes.mjs mapStore
build_store
ok
