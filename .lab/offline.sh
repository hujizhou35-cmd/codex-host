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
q=packages/host-runtime/src/external-thread-queue.ts
t=packages/host-runtime/test/external-thread-queue.test.ts
p=packages/web-server/test/background-service.test.ts
echo "Without and with PR 3419, test the original Web background listener"
run_web() {
  (cd packages/web-server && node --import tsx --test --test-name-pattern='^background HTTP publishes' "test/$1.test.ts")
}
control() {
  for j in {1..10}; do
    run_web background-service >"$HOME/w.txt" 2>&1 || { tail -42 "$HOME/w.txt"; exit 1; }
    grep -Eq '^ok [[:digit:]]+ - background HTTP publishes' "$HOME/w.txt"
  done
  echo "BACKGROUND stable $1 10/10"
}
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime packages/web-server
control upstream
node "$lab/merge-queue.mjs" equeue eqbase
test "$(git hash-object "$q")" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371"
test "$(git hash-object "$t")" = "72ca29421e1ce2183747f395ae67ba923aa4fa99"
node node_modules/typescript/bin/tsc -b packages/host-runtime
control with-3419
node "$lab/merge-queue.mjs" -equeue -eqbase
node node_modules/typescript/bin/tsc -b packages/host-runtime
git diff --exit-code -- "$q" "$t"
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/port-change.mjs" bg;;
    withdrawn) node "$lab/port-change.mjs" -bg;;
  esac
  echo "STAGE $stage $(git hash-object "$p")"
  (cd packages/web-server && node "$lab/competitor.mjs")
  for j in {1..10}; do
    if run_web lab-competitor >"$HOME/race.txt" 2>&1; then
      [[ "$stage" == fixed || "$stage" == restored ]] || exit 1
      grep -Eq '^ok [[:digit:]]+ - background HTTP publishes' "$HOME/race.txt"
    else
      [[ "$stage" == upstream || "$stage" == withdrawn ]] || { tail -36 "$HOME/race.txt"; exit 1; }
      grep -Eq 'Web port [[:digit:]]+ is in use; use --port' "$HOME/race.txt" || { tail -36 "$HOME/race.txt"; exit 1; }
    fi
  done
  echo "BACKGROUND contention $stage $(grep -E '(^ok |Web port [[:digit:]]+ is in use)' "$HOME/race.txt" |head -1) 10/10"
done
node node_modules/prettier/bin/prettier.cjs --check "$p"
node node_modules/eslint/bin/eslint.js "$p"
(cd packages/web-server && node --import tsx --test test/background-service.test.ts test/listen-port.test.ts)
