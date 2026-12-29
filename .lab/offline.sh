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
w=packages/web-server
node "$lab/notes-wire.mjs" zs7Main zs7Session s8remote s9groups
cp "$lab/project-notes.ts" "$w/src/"
cp "$lab/project-notes.test.ts" "$w/test/"
files=(packages/web-server/src/main.ts packages/web-server/src/ch-sessions.ts packages/web-server/src/remote-sessions.ts packages/web-server/src/groups.ts packages/web-server/src/project-notes.ts packages/web-server/test/project-notes.test.ts)
node "$lab/notes-cases.mjs"
git add -N -- "$w/src/project-notes.ts" "$w/test/project-notes.test.ts"
node node_modules/prettier/bin/prettier.cjs --write "${files[@]}"
echo BLOBS78
git hash-object "${files[@]}"
git diff --no-color -U1 -- "${files[@]}"
echo ENDDIFF78
git diff --check
bad=0
step() {
  local name="$1"; shift
  echo "::group::$name"
  local status=0
  "$@" || status=$?
  echo "STEP $name $status"
  echo "::endgroup::"
  if [[ "$status" != 0 ]]; then bad=1; fi
}
step build node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime packages/web-server
step lint node node_modules/eslint/bin/eslint.js "$w/src/project-notes.ts" "$w/src/main.ts" "$w/src/ch-sessions.ts" "$w/src/remote-sessions.ts" "$w/src/groups.ts"
step size node tools/check-file-size.mjs
step fmt node node_modules/prettier/bin/prettier.cjs --check "${files[@]}"
cd "$w"
step notes node --import tsx --test --test-concurrency=1 test/project-notes.test.ts
step synthetic node --import tsx --test --test-concurrency=1 test/lab-notes.test.ts
step membership node --import tsx --test --test-concurrency=1 test/workspace-pinned-projects.test.ts test/workspace-project-sections.test.ts test/ch-projectless.test.ts 
step http node --import tsx --test --test-concurrency=1 test/lab-http-notes.test.ts
step group node --import tsx --test --test-concurrency=1 test/ch-groups.test.ts
step sqlite node --import tsx --test --test-concurrency=1 test/lab-note-files.test.ts
cd ../..
if [[ "$bad" -ne 0 ]]; then echo "NOTES_CHECKS_FAILED"; fi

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
  if [[ "$stage" == fixed ]]; then echo BLOBS78R; git hash-object "$p" "$t"; git diff -U1 -- "$p" "$t"; echo ENDDIFF78R; fi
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

exit "$bad"
