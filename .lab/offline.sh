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
cp "$lab/command-replay.mjs" .lab/queued-replay.mjs
cp "$lab/idle-matrix.mjs" .lab/
p=packages/host-runtime/src/app-server-host.ts; q=packages/host-runtime/src/external-thread-queue.ts; t=packages/host-runtime/test/app-server-host.external-queue.test.ts; d=docs/architecture/external-thread-queue.md
node "$lab/idle-merged.mjs" iqtest iqdoc
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

fmt() { node node_modules/prettier/bin/prettier.cjs "$@"; }
fmt --write "$t"
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/idle-merged.mjs" iqhost iqqa; fmt --write "$p" "$q";;
    withdrawn) git restore --worktree -- "$p" "$q"; git diff --exit-code -- "$p" "$q";;
  esac
  echo "STAGE $stage"
  git hash-object "$p" "$q" "$t" "$d"
  if [[ "$stage" == fixed ]]; then echo BLOBS69; git hash-object "$p" "$q" "$t" "$d"; git diff -U1 -- "$p" "$q" "$t" "$d"; fi
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if vtest "$t" -t "protects a queued start" > "$HOME/red.txt" 2>&1; then echo "no red"; exit 1; fi
    tail -38 "$HOME/red.txt"
    grep -Eq '3 failed' "$HOME/red.txt" || exit 1
  else
    vtest "$t" -t "protects a queued start"
  fi
  node .lab/idle-matrix.mjs "$stage" 10 manual-ok-update manual-reject-update manual-io-update command-unknown-update
done
git diff --check
fmt --check "$p" "$q" "$t"
node node_modules/eslint/bin/eslint.js "$p" "$q"
node tools/check-file-size.mjs
vtest "$t" "$h"/external-thread-queue*.test.ts "$h/app-server-host.queue-admission.test.ts" "$h/app-server-host.command-steering.test.ts" "$h/app-server-host.thread-commands.test.ts" "$h/external-turn-steering.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
