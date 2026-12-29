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
p=packages/host-runtime/src/external-thread-queue.ts
s=packages/host-runtime/src/external-thread-queue-store.ts
e=packages/host-runtime/src/external-turn-steering.ts
a=packages/host-runtime/src/app-server-host.ts
t=packages/host-runtime/test/external-thread-queue-persistence.test.ts
d=docs/architecture/external-thread-queue.md
src=("$p" "$s" "$e" "$a")
steer=packages/host-runtime/test/external-turn-steering.test.ts
all=("${src[@]}" "$t" "$d" "$steer")
qtest=packages/host-runtime/test/external-thread-queue.test.ts
cp "$lab/delivery.mjs" .lab/interrupt.mjs
cp "$lab/delivery-matrix.mjs" "$lab/reservation-edges.mjs" .lab/
node "$lab/durable.mjs" s1p s1doc qsteer
node node_modules/prettier/bin/prettier.cjs --write "$steer"
git diff -U1 -- "$steer"
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/durable.mjs" s1qa s1qs s1st nApp; mode=after;;
    withdrawn) node "$lab/durable.mjs" -s1qa -s1qs -s1st -nApp; mode=before;;
    upstream) mode=before;;
  esac
  echo "STAGE $stage"
  git hash-object "${all[@]}"
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  node .lab/delivery-matrix.mjs "$mode" 10
  if [[ "$mode" == before ]]; then
    git diff --exit-code -- "${src[@]}"
    if vtest "$t" > "$HOME/red.txt" 2>&1; then echo "regression not reproduced"; exit 1; fi
    grep -Fq 'keeps queued steering recoverable' "$HOME/red.txt"
    grep -Eq '1 failed \| 4 passed' "$HOME/red.txt" || { tail -45 "$HOME/red.txt"; exit 1; }
    echo "Red on the reservation restart assertion only"
  else
    vtest "$t" "$qtest" "$steer"
    node .lab/reservation-edges.mjs
  fi
done
node node_modules/prettier/bin/prettier.cjs --check "${src[@]}" "$t" "$steer"
node node_modules/eslint/bin/eslint.js "${src[@]}"
node tools/check-file-size.mjs
vtest "$t" "$qtest" "$h/app-server-host.external-queue.test.ts" "$h/external-turn-steering.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
