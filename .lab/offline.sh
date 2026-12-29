#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
vtest() { node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=verbose "$@"; }
h=packages/host-runtime/test
e=packages/renderer-extension
p=apps/web-ui/packages/client/ui-codexhost/src/client/desktop-surfaces/stores.ts
build_groups() {
  node --input-type=module -e 'import {buildDesktopSurfaces} from "./packages/renderer-extension/scripts/build-desktop-surfaces.mjs"; await buildDesktopSurfaces(process.cwd()+"/packages/renderer-extension");'
}

head -n 65 "$e/test/desktop-surfaces-lifecycle.test.ts" > "$e/test/lab-trace.test.ts"
cat .lab/trace-groups.ts >> "$e/test/lab-trace.test.ts"
node .lab/variants.mjs gstores
echo 'GROUP patched'
git hash-object "$p"
node node_modules/prettier/bin/prettier.cjs --check "$p"
build_groups
vtest "$e/test/lab-trace.test.ts"
echo 'GROUP restore the original callback only'
node .lab/variants.mjs -gstores
test "$(git hash-object "$p")" = "9c353f752d15ba9132b35976d2672d7e3d505ca5"
build_groups
if vtest "$e/test/lab-trace.test.ts" >"$HOME/red.txt" 2>&1; then echo 'Unexpectedly passed after reverting'; exit 1; fi
grep -F 'DESKTOP real mounted callback counts and peak nested depth' "$HOME/red.txt"
grep -Fq '[6,6,6,6]' "$HOME/red.txt"
grep -Fq 'AssertionError' "$HOME/red.txt"
echo 'GROUP restored patch and related regressions'
node .lab/variants.mjs gstores
git hash-object "$p"
build_groups
vtest "$e/test/lab-trace.test.ts" "$e/test/desktop-surfaces-lifecycle.test.ts"
