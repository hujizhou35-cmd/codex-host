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

test "$RUNNER_OS" = Windows
cp "$lab/check-queue-write.ts" packages/host-runtime/test/lab-queue-write.test.ts
p=packages/host-runtime/src/app-server-host.ts; q=packages/host-runtime/src/external-thread-queue.ts; t=packages/host-runtime/test/app-server-host.external-queue.test.ts; d=docs/architecture/external-thread-queue.md
node "$lab/refusal.mjs" xt12
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

fmt() { node node_modules/prettier/bin/prettier.cjs "$@"; }
fmt --write "$t"
for stage in upstream fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node "$lab/refusal.mjs" xh12 xq12; fmt --write "$p" "$q";;
    withdrawn) git restore --worktree -- "$p" "$q"; git diff --exit-code -- "$p" "$q";;
  esac
  echo "STAGE $stage"
  git hash-object "$p" "$q" "$t"
  if [[ "$stage" == fixed ]]; then echo BLOBS83Q; git hash-object "$p" "$q" "$t"; git diff -U1 -- "$p" "$q" "$t"; echo ENDDIFF83Q; fi
  node node_modules/typescript/bin/tsc -b packages/host-runtime
  if [[ "$stage" == upstream || "$stage" == withdrawn ]]; then
    if vtest "$t" -t "protects a queued start|waits for the refusal" > "$HOME/red.txt" 2>&1; then echo "no red"; exit 1; fi
    tail -38 "$HOME/red.txt"
    grep -Eq '2 failed' "$HOME/red.txt" || exit 1
  else
    vtest "$t" -t "protects a queued start|waits for the refusal"
  fi
  export ARM="$stage"
  vtest "$h/lab-queue-write.test.ts"
done
git diff --check
fmt --check "$p" "$q" "$t"
node node_modules/eslint/bin/eslint.js "$p" "$q"
node tools/check-file-size.mjs
vtest "$t" "$h"/external-thread-queue*.test.ts "$h/app-server-host.queue-admission.test.ts" "$h/app-server-host.command-steering.test.ts" "$h/app-server-host.thread-commands.test.ts" "$h/external-turn-steering.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"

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
  if [[ "$stage" == fixed ]]; then echo BLOBS83M; git hash-object "$p" "$t"; git diff -U1 -- "$p" "$t"; echo ENDDIFF83M; fi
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
