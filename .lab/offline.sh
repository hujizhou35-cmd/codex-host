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
cp "$lab/queued-replay.mjs" "$lab/busy-matrix.mjs" .lab/
p=packages/host-runtime/src/app-server-host.ts; q=packages/host-runtime/src/external-thread-queue.ts; t=packages/host-runtime/test/app-server-host.queue-admission.test.ts
node "$lab/busy-merged.mjs" bq9t3 bq9doc
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

fmt() { node node_modules/prettier/bin/prettier.cjs "$@"; }
d=docs/architecture/external-thread-queue.md
fmt --write "$t"
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/busy-merged.mjs" zbq9host; fmt --write "$p";;
    withdrawn) git restore --worktree -- "$p"; git diff --exit-code -- "$p";;
  esac
  echo "STAGE $stage"
  git hash-object "$p" "$t" "$d"
  if [[ "$stage" == fixed ]]; then echo BLOBS64; git hash-object "$p" "$t" "$d"; git diff -U1 -- "$p" "$t" "$d"; fi
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if vtest "$t" -t "send-now" > "$HOME/red.txt" 2>&1; then echo "no red"; exit 1; fi
    tail -38 "$HOME/red.txt"
    grep -Eq '2 failed' "$HOME/red.txt" || exit 1
  else
    vtest "$t" -t "send-now"
  fi
  node .lab/busy-matrix.mjs "$stage" 10 busy-defer-update busy-unknown-update busy-ok-update
done
git diff --check
fmt --check "$p" "$t"
node node_modules/eslint/bin/eslint.js "$p"
node tools/check-file-size.mjs
vtest "$t" "$h"/external-thread-queue*.test.ts "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.command-steering.test.ts" "$h/app-server-host.thread-commands.test.ts" "$h/external-turn-steering.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
