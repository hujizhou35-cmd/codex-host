#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

export NO_COLOR=1
p=packages/mapping-store/src/mapping-store.ts
t=packages/mapping-store/test/group-rooms.test.ts
b=tools/file-size-baseline.json
cp .lab/group-fsync.ts "$h/lab-group-fsync.test.ts"
node .lab/disk-writes.mjs msGroupTest
echo "Raw test"
git hash-object "$t"
if ! node node_modules/prettier/bin/prettier.cjs --check "$t"; then
  node node_modules/prettier/bin/prettier.cjs "$t" | diff -u "$t" - || true
  node node_modules/prettier/bin/prettier.cjs --write "$t"
fi
echo "Formatted test"
git hash-object "$t"
build_store() {
  node node_modules/typescript/bin/tsc -b packages/mapping-store packages/host-runtime
}
red() {
  test "$(git hash-object "$p")" = "5fc3295ba70ad74b70bdde02254ab27ec64352fa"
  if grep -q DELEGATION_WRITES packages/mapping-store/dist/mapping-store.js; then echo "Unexpected build";exit 1;fi
  if vtest "$t" -t "completes a delegation while a group memory write is pending" >"$HOME/red-case.txt" 2>&1; then echo 'expected queue dependency';exit 1;fi
  tail -34 "$HOME/red-case.txt"
  grep -Fq 'running' "$HOME/red-case.txt"
  grep -Fq 'completed' "$HOME/red-case.txt"
  if vtest "$h/lab-group-fsync.test.ts" >"$HOME/red.txt" 2>&1; then echo "Expected blocked group";exit 1;fi
  grep -F 'POST ' "$HOME/red.txt"
  tail -12 "$HOME/red.txt"
  grep -Fq '2 failed | 4 passed' "$HOME/red.txt"
  test "$(grep -c 'release 0,0,0,0,0,0,0,0,0,0' "$HOME/red.txt")" = 2
  test "$(grep -c 'release 5,5,5,5,5,5,5,5,5,5' "$HOME/red.txt")" = 4
}
echo "STORE original"
red
echo "STORE patched"
node .lab/disk-writes.mjs mapStore baselines
cp .lab/drain.ts packages/mapping-store/test/lab-drain.test.ts
git hash-object "$p" "$t" "$b"
if ! node node_modules/prettier/bin/prettier.cjs --check "$p" "$t" "$b"; then
  for path in "$p" "$t" "$b"; do node node_modules/prettier/bin/prettier.cjs "$path" | diff -u "$path" - | head -80 || true; done
  exit 1
fi
build_store
grep -q DELEGATION_WRITES packages/mapping-store/dist/mapping-store.js
node node_modules/eslint/bin/eslint.js "$p"
# Inspect and report upstream size violations separately from this change.
if ! node tools/check-file-size.mjs --update >"$HOME/size.txt" 2>&1; then
  cat "$HOME/size.txt"
  grep -Fq 'packages/web-server/src/ch-sessions.ts: 5282 lines exceeds baselined limit of 5277 lines (+5)' "$HOME/size.txt"
  test "$(grep -Fc 'lines exceeds' "$HOME/size.txt")" = 1
  grep -Fq 'Updated tools/file-size-baseline.json' "$HOME/size.txt"
fi
node -p 'require("./tools/file-size-baseline.json").files["packages/mapping-store/src/mapping-store.ts"]'
test "$(node -p 'require("./tools/file-size-baseline.json").files["packages/mapping-store/src/mapping-store.ts"]')" = 3058
node -e 'const fs=require("node:fs"); const path="tools/file-size-baseline.json"; const src=require("child_process").execFileSync("git",["show","HEAD:"+path],{encoding:"utf8"}); fs.writeFileSync(path,src.replace("mapping-store.ts\": 3071", "mapping-store.ts\": 3058"));'
test "$(git hash-object "$b")" = "91294768f59377449de6793ca4437c806e122a29"
vtest "$t" "$h/lab-group-fsync.test.ts" -t "after a terminal|completes a delegation"
echo "STORE rollback only the functional change"
node .lab/disk-writes.mjs -mapStore
build_store
red
echo "STORE restored, storage and Host regressions"
node .lab/disk-writes.mjs mapStore
build_store
git hash-object "$p" "$t" "$b"
grep -q DELEGATION_WRITES packages/mapping-store/dist/mapping-store.js
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=2 --reporter=default packages/mapping-store/test "$h/lab-group-fsync.test.ts" "$h/app-server-host.delegation-steering.test.ts" "$h/app-server-host.headless-delegation.test.ts" "$h/app-server-host.thread-tree.test.ts" "$h/desktop-request-queue.test.ts"
