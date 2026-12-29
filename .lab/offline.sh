#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
e=packages/renderer-extension
echo 'Windows isolated synthetic matrix'
vtest "$h/lab-routing.test.ts" "$h/desktop-request-queue.test.ts"
node .lab/check-state.mjs
node .lab/variants.mjs gstores ownall own
for f in apps/web-ui/packages/client/ui-codexhost/src/client/desktop-surfaces/stores.ts packages/host-runtime/test/official-runtime-owner.test.ts packages/host-runtime/src/codex-runtime/official-runtime-owner.ts; do git hash-object "$f"; done
node node_modules/typescript/bin/tsc -b packages/host-runtime
e=packages/renderer-extension
node --input-type=module -e 'import {buildDesktopSurfaces} from "./packages/renderer-extension/scripts/build-desktop-surfaces.mjs"; await buildDesktopSurfaces(process.cwd()+"/packages/renderer-extension");'
head -n 65 "$e/test/desktop-surfaces-lifecycle.test.ts" > "$e/test/lab-trace.test.ts"
cat .lab/trace-groups.ts >> "$e/test/lab-trace.test.ts"

vtest "$e/test/lab-trace.test.ts" "$e/test/desktop-surfaces-lifecycle.test.ts"
vtest "$h/lab-state.test.ts" "$h/official-runtime-owner.test.ts" "$h/app-server-host.lightweight-delegation-reads.test.ts"
