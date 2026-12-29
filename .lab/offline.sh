#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$PWD/.lab"
cd "$(cat .lab/snapshot-dir)"
node scripts/apply-dependency-patches.mjs
node tools/check-file-size.mjs
node node_modules/eslint/bin/eslint.js packages/mapping-store/src/mapping-store.ts
node node_modules/prettier/bin/prettier.cjs --check packages/mapping-store/src/mapping-store.ts packages/mapping-store/test/group-rooms.test.ts tools/file-size-baseline.json
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

cp "$lab/group-fsync.ts" "$h/lab-group-fsync.test.ts"
cp "$lab/drain.ts" packages/mapping-store/test/lab-drain.test.ts
cp "$lab/version-routing.ts" "$h/lab-routing.test.ts"
cp "$lab/late-replies.ts" "$h/lab-late-replies.test.ts"
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=2 --reporter=default packages/mapping-store/test "$h/lab-group-fsync.test.ts" "$h/lab-routing.test.ts" "$h/lab-late-replies.test.ts" "$h/app-server-host.delegation-steering.test.ts" "$h/app-server-host.headless-delegation.test.ts" "$h/app-server-host.thread-tree.test.ts" "$h/desktop-request-queue.test.ts" "$h/official-runtime-owner.test.ts" "$h/official-runtime-scope.test.ts"
