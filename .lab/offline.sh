#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
bad=0
vtest "$h/lab-routing.test.ts" "$h/desktop-request-queue.test.ts" || bad=1
(
set -e
e=packages/renderer-extension
node --input-type=module -e 'import {buildDesktopSurfaces} from "./packages/renderer-extension/scripts/build-desktop-surfaces.mjs"; await buildDesktopSurfaces(process.cwd()+"/packages/renderer-extension");'
head -n 65 "$e/test/desktop-surfaces-lifecycle.test.ts" > "$e/test/lab-trace.test.ts"
cat .lab/trace-groups.ts >> "$e/test/lab-trace.test.ts"

vtest "$e/test/lab-trace.test.ts"
) || bad=1
node .lab/check-state.mjs
vtest "$h/lab-state.test.ts" || bad=1
exit "$bad"
