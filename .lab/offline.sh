#!/usr/bin/env bash
set -euo pipefail
export NO_COLOR=1
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
p=packages/host-runtime/src/codex-runtime/official-runtime-owner.ts
t=packages/host-runtime/test/official-runtime-owner.test.ts
node .lab/check-state.mjs
node .lab/variants.mjs ownall
red_case() {
  test "$(git hash-object "$p")" = "18870d4eee0f9d09b130a01d81e53a2e9e1a5505"
  if vtest "$t" -t 'does not complete a live Turn before a lightweight idle' >"$HOME/red-case.txt" 2>&1; then echo 'expected the targeted case to fail'; exit 1; fi
  grep -F 'AssertionError' "$HOME/red-case.txt"
  grep -F 'includeTurns' "$HOME/red-case.txt" || tail -30 "$HOME/red-case.txt"
  if vtest "$h/lab-state.test.ts" >"$HOME/red.txt" 2>&1; then echo 'expected omitted read to fail'; exit 1; fi
  sed -i -E 's/\x1b\[[0-9;]*m//g' "$HOME/red.txt"
  tail -10 "$HOME/red.txt"
  grep -F 'STATE ' "$HOME/red.txt"
  grep -Fq 'notLoaded omitted { cleared: 10, completed: 10, blocked: 0 }' "$HOME/red.txt"
  grep -Fq 'idle omitted { cleared: 10, completed: 10, blocked: 0 }' "$HOME/red.txt"
  grep -Fq '2 failed | 5 passed' "$HOME/red.txt"
}
echo "OWNER original + regression"
red_case
echo "OWNER patched"
node .lab/variants.mjs own
git hash-object "$p" "$t"
node node_modules/prettier/bin/prettier.cjs --check "$p" "$t"
node node_modules/typescript/bin/tsc -b packages/host-runtime
vtest "$h/lab-state.test.ts" "$t" -t 'does not complete a live Turn before a lightweight idle|state (idle|notLoaded)|two reads with no prior'
echo "OWNER remove only source change"
node .lab/variants.mjs -own
red_case
echo "OWNER restore + owner, client and lightweight read regressions"
node .lab/variants.mjs own
git hash-object "$p" "$t"
vtest "$h/lab-state.test.ts" "$t" "$h/app-server-host.lightweight-delegation-reads.test.ts" "$h/lab-routing.test.ts" --silent=false
