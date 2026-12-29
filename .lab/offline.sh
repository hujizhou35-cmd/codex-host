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
s=packages/host-runtime/src/thread-handoff.ts
t=packages/host-runtime/test/thread-handoff.test.ts
d=docs/architecture/cross-harness-handoff.md
cp "$lab/mixed-history.mjs" .lab/
test "$(git hash-object "$s")" = "c9efa8ba62331749624b4f991a28b9066ccf39e8"
test "$(git hash-object "$t")" = "611f7166c3b11cae155b81b465bcf4f792a2beca"
node "$lab/status-history.mjs" nHandTest nHandDoc
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/status-history.mjs" nHandSrc;;
    withdrawn) node "$lab/status-history.mjs" -nHandSrc;;
  esac
  echo "STAGE $stage $(git hash-object "$s")"
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  node .lab/mixed-history.mjs "$stage"
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if vtest "$t" -t 'treats only status' >"$HOME/red.txt" 2>&1; then exit 1; fi
    grep -Fq 'Turns: 4 completed' "$HOME/red.txt" || { tail -38 "$HOME/red.txt"; exit 1; }
    grep -Eq '1 failed' "$HOME/red.txt"
    echo 'Verified incorrect completion count in mixed history'
  else
    vtest "$t"
  fi
done
node node_modules/prettier/bin/prettier.cjs --write "$s" "$t"
git hash-object "$s" "$t" "$d"
git diff -U1 -- "$s" "$t"
node node_modules/eslint/bin/eslint.js "$s"
