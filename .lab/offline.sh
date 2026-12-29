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
h=packages/host-runtime/test
p=packages/host-runtime/src/app-server-host.ts
t="$h/app-server-host.roles.test.ts"
cp "$lab/role-waits.ts" "$h/lab-role-waits.test.ts"
node "$lab/role-fallback.mjs" prht
fmt(){ node node_modules/prettier/bin/prettier.cjs "$@"; }
vtest(){ node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
fmt --write "$t"
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/role-fallback.mjs" prh; fmt --write "$p";;
    withdrawn) git restore --worktree -- "$p"; git diff --exit-code -- "$p";;
  esac
  echo "STAGE $stage"
  git hash-object "$p" "$t"
  if [[ "$stage" == fixed ]]; then echo BLOBS72; git hash-object "$p" "$t"; git diff -U1 -- "$p" "$t"; echo ENDDIFF72; fi
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if vtest "$t" -t "seeds Roles once" > "$HOME/red.txt" 2>&1; then echo "no red"; exit 1; fi
    tail -30 "$HOME/red.txt"
    grep -Eq '1 failed' "$HOME/red.txt"
  else
    vtest "$t" -t "seeds Roles once"
  fi
  export ARM="$stage"
  vtest "$h/lab-role-waits.test.ts"
done
node node_modules/eslint/bin/eslint.js "$p" "$t"
git diff --check
fmt --check "$p" "$t"
node tools/check-file-size.mjs
vtest "$t" "$h/role-store.test.ts" "$h/role-catalog.test.ts" "$h/harness-probe-cache.test.ts" "$h/availability-cache.test.ts"
