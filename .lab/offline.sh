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
p=packages/web-server/src/ch-harness-catalog.ts; t=packages/web-server/test/ch-harness-catalog.test.ts
web=packages/web-server
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
mkdir -p "$web/.lab"
cp "$lab/catalog-latest.mjs" "$lab/catalog-race.mjs" "$web/.lab/"
node "$lab/catalog-snapshot.mjs" x81wt
fmt(){ node node_modules/prettier/bin/prettier.cjs "$@"; }
fmt --write "$t"
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/catalog-snapshot.mjs" x81wh; fmt --write "$p";;
    withdrawn) git restore --worktree -- "$p"; git diff --exit-code -- "$p";;
  esac
  echo "STAGE $stage"
  git hash-object "$p" "$t"
  if [[ "$stage" == fixed ]]; then echo BLOBS81; git hash-object "$p" "$t"; git diff -U1 -- "$p" "$t"; echo ENDDIFF81; fi
  cd "$web"
  testone(){ node --import tsx --test --test-name-pattern="already resolved replacement" --test-concurrency=1 test/ch-harness-catalog.test.ts; }
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if testone > "$HOME/red.txt" 2>&1; then echo "no red"; exit 1; fi
    head -35 "$HOME/red.txt"
    grep 'not ok .*already resolved replacement' "$HOME/red.txt"
    grep '# fail 1' "$HOME/red.txt"
  else
    testone
  fi
  node --import tsx .lab/catalog-latest.mjs "$stage"
  cd ../..
done
git diff --check
fmt --check "$p" "$t"
node node_modules/eslint/bin/eslint.js "$p"
node node_modules/typescript/bin/tsc -b packages/web-server
node tools/check-file-size.mjs
cd "$web"
node --import tsx .lab/catalog-race.mjs restored
node --import tsx --test --test-concurrency=1 test/ch-harness-catalog.test.ts test/ch-catalog-updates.test.ts test/model-catalog-refresh.test.ts
