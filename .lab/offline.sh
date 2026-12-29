#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$PWD/.lab"
cd "$(cat .lab/snapshot-dir)"
node scripts/apply-dependency-patches.mjs
# Apply the verified queue pair to the index of this disposable archive only.
sed 's/"HEAD:"+path/":"+path/' "$lab/recovery-capacity.mjs" > "$HOME/combine.mjs"
node "$HOME/combine.mjs" equeue persist eqbase
test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371"
echo "Verified c222e84b2e9f327e9ca10d900e9d7022d06a5371 packages/host-runtime/src/external-thread-queue.ts"
test "$(git hash-object packages/host-runtime/test/external-thread-queue.test.ts)" = "72ca29421e1ce2183747f395ae67ba923aa4fa99"
echo "Verified 72ca29421e1ce2183747f395ae67ba923aa4fa99 packages/host-runtime/test/external-thread-queue.test.ts"
test "$(git hash-object packages/host-runtime/test/external-thread-queue-persistence.test.ts)" = "84136875a2af62b9fda56f6c085c4e665be62793"
echo "Verified 84136875a2af62b9fda56f6c085c4e665be62793 packages/host-runtime/test/external-thread-queue-persistence.test.ts"
node tools/check-file-size.mjs
node node_modules/eslint/bin/eslint.js packages/mapping-store/src/mapping-store.ts packages/host-runtime/src/external-thread-queue.ts
node node_modules/prettier/bin/prettier.cjs --check packages/mapping-store/src/mapping-store.ts packages/mapping-store/test/group-rooms.test.ts tools/file-size-baseline.json
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test

e=packages/renderer-extension
node "$lab/check-state.mjs"
node --input-type=module -e 'import {buildDesktopSurfaces} from "./packages/renderer-extension/scripts/build-desktop-surfaces.mjs"; await buildDesktopSurfaces(process.cwd()+"/packages/renderer-extension");'
head -n 65 "$e/test/desktop-surfaces-lifecycle.test.ts" > "$e/test/lab-trace.test.ts"
cat "$lab/trace-groups.ts" >> "$e/test/lab-trace.test.ts"
(echo 'import {FileExternalThreadQueueStore} from "../src/external-thread-queue-store.js";'; sed '/const host = new AppServerHost({/a\    queuePersistence: new FileExternalThreadQueueStore(mappingStoreDirectory),' "$h/app-server-host-fixture.ts") >"$h/lab-host-fixture.ts"
cp "$lab/restart-capacity.ts" "$h/lab-restart.test.ts"
cp "$lab/group-fsync.ts" "$h/lab-group-fsync.test.ts"
cp "$lab/drain.ts" packages/mapping-store/test/lab-drain.test.ts
cp "$lab/version-routing.ts" "$h/lab-routing.test.ts"
cp "$lab/late-replies.ts" "$h/lab-late-replies.test.ts"
node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=2 --reporter=default packages/mapping-store/test "$h/lab-group-fsync.test.ts" "$h/lab-routing.test.ts" "$h/lab-late-replies.test.ts" "$h/app-server-host.delegation-steering.test.ts" "$h/app-server-host.headless-delegation.test.ts" "$h/app-server-host.thread-tree.test.ts" "$h/desktop-request-queue.test.ts" "$h/official-runtime-owner.test.ts" "$h/official-runtime-scope.test.ts" "$h/lab-state.test.ts" "$h/app-server-host.lightweight-delegation-reads.test.ts" "$h/lab-restart.test.ts" "$h/external-thread-queue-persistence.test.ts" "$h/external-thread-queue.test.ts" "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts" "$e/test/lab-trace.test.ts" "$e/test/desktop-surfaces-lifecycle.test.ts"
