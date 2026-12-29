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
w=packages/web-server; h=packages/host-runtime/test; p=packages/web-server/src/project-notes.ts; t=packages/web-server/test/project-notes.test.ts; q=packages/host-runtime/test/app-server-host.external-queue.test.ts
fmt(){ node node_modules/prettier/bin/prettier.cjs "$@"; }
vtest(){ node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=default "$@"; }
node .lab/refine-checks.mjs r88q r88t
fmt --write "$t" "$q"
node .lab/check-paging.mjs
node .lab/notes-cases.mjs
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime packages/web-server
for stage in original fixed withdrawn restored; do
  case "$stage" in
    fixed|restored) node .lab/refine-checks.mjs r88n; fmt --write "$p";;
    withdrawn) git restore --worktree -- "$p"; git diff --exit-code -- "$p";;
  esac
  export ARM="$stage"; echo "STAGE $stage"
  if [[ "$stage" == fixed ]]; then echo BLOBS88; git hash-object "$p" "$t" "$q"; git diff -U1 -- "$p" "$t" "$q"; echo ENDDIFF88; fi
  if [[ "$stage" == original || "$stage" == withdrawn ]]; then
    if (cd "$w"; node --import tsx --test test/project-notes.test.ts) > "$HOME/red.txt" 2>&1; then echo "no red"; exit 1; fi
    grep -E 'continues past|# fail ' "$HOME/red.txt" || { tail -50 "$HOME/red.txt"; exit 1; }
    grep -q '# fail 1' "$HOME/red.txt"
  else (cd "$w"; node --import tsx --test test/project-notes.test.ts); fi
  (cd "$w"; node --import tsx --test test/lab-page.test.ts)
done
node node_modules/typescript/bin/tsc -b packages/web-server
node node_modules/eslint/bin/eslint.js "$p"
git diff --check -- "$p" "$t" "$q"; fmt --check "$p" "$t" "$q"
node tools/check-file-size.mjs
(cd "$w"; node --import tsx --test --test-concurrency=1 test/project-notes.test.ts test/lab-*.test.ts test/ch-groups.test.ts test/workspace-pinned-projects.test.ts test/workspace-project-sections.test.ts test/ch-projectless.test.ts)
cp .lab/check-queue-write.ts "$h/lab-queue-write.test.ts"
vtest "$h/lab-queue-write.test.ts"
vtest "$q" "$h"/external-thread-queue*.test.ts "$h/app-server-host.queue-admission.test.ts" "$h/app-server-host.command-steering.test.ts" "$h/app-server-host.thread-commands.test.ts" "$h/external-turn-steering.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts"
echo REVIEW_RECHECK
