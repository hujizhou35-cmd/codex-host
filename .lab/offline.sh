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
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
sha256sum .lab/packer-perf.mjs .lab/bench-support.mjs

p=packages/host-runtime/src/thread-handoff.ts
t=packages/host-runtime/test/thread-handoff.test.ts
fmt(){ node node_modules/prettier/bin/prettier.cjs "$@"; }
node .lab/tail-change.mjs swTt
fmt --write "$t"
for stage in original fixed withdrawn restored; do
  echo STAGE "$stage"
  case "$stage" in
    fixed|restored) node .lab/tail-change.mjs swT; fmt --write "$p";;
    withdrawn) git restore --worktree -- "$p"; git diff --exit-code -- "$p";;
  esac
  git hash-object "$p" "$t"
  if [[ "$stage" == fixed ]]; then echo BLOBS92; git hash-object "$p" "$t"; git diff -U1 -- "$p" "$t"; echo ENDDIFF92; fi
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  node --expose-gc .lab/packer-perf.mjs "$stage"
done
git diff --check
fmt --check "$p" "$t"
node node_modules/eslint/bin/eslint.js "$p"
node tools/check-file-size.mjs
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=default "$t" packages/host-runtime/test/*handoff*.test.ts
echo TAIL_CHECKED
