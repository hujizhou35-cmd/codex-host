#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$(mktemp -d)"
cp .lab/*.{mjs,ts,sh,tsx,css} "$lab/"
cd "$(cat .lab/snapshot-dir)"

mkdir -p .lab

test -z "$(ip route show default)"

h=packages/host-runtime/test
w=packages/web-server
u=apps/web-ui/packages/client/ui-codexhost/src/client
node "$lab/integrate-main.mjs" z84ch xq12 xt12 z84ct z84cd x81wh x81wt zs7Main zs7Session s8remote s9groups zs6UIndex s7api zs7en zs7zh zs9wd
cp "$lab/project-notes.ts" "$w/src/"
cp "$lab/project-notes.test.ts" "$w/test/"
cp "$lab/project-notes.tsx" "$lab/ProjectNotesDialog.tsx" "$lab/ProjectNotesDialog.module.css" "$u/"
files=(packages/host-runtime/src/app-server-host.ts packages/host-runtime/src/external-thread-queue.ts packages/host-runtime/test/app-server-host.external-queue.test.ts packages/host-runtime/test/app-server-host.queue-admission.test.ts docs/architecture/external-thread-queue.md packages/web-server/src/ch-harness-catalog.ts packages/web-server/test/ch-harness-catalog.test.ts packages/web-server/src/main.ts packages/web-server/src/ch-sessions.ts packages/web-server/src/remote-sessions.ts packages/web-server/src/groups.ts packages/web-server/src/project-notes.ts packages/web-server/test/project-notes.test.ts apps/web-ui/packages/client/ui-codexhost/src/client/index.ts apps/web-ui/packages/client/ui-codexhost/src/client/api.ts apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json docs/product/standalone-web.md apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css)
git add -N -- packages/web-server/src/project-notes.ts packages/web-server/test/project-notes.test.ts apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css
node node_modules/prettier/bin/prettier.cjs --write "${files[@]}"
git diff --check
git diff --stat
echo BLOBS84
git hash-object "${files[@]}"
git diff -U1 -- "${files[@]}"
echo ENDDIFF84
test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "58c6c77359bf92fc16171984475872cf2e8568c9" || { echo "Blob mismatch xq12"; exit 1; }
test "$(git hash-object packages/host-runtime/test/app-server-host.external-queue.test.ts)" = "4b326e1f94e20a323b5a1f4d377ef8b6e441aef0" || { echo "Blob mismatch xt12"; exit 1; }
test "$(git hash-object packages/host-runtime/test/app-server-host.queue-admission.test.ts)" = "19686ccbe7d849b45a6b2054acc75d11b9f50ff1" || { echo "Blob mismatch z84ct"; exit 1; }
test "$(git hash-object packages/web-server/src/ch-harness-catalog.ts)" = "7eeab3115f937d0c8fa374c3738b7167f9bc6490" || { echo "Blob mismatch x81wh"; exit 1; }
test "$(git hash-object packages/web-server/test/ch-harness-catalog.test.ts)" = "6d732b0eb35a708414cbb1cc499ef6a9fecfa853" || { echo "Blob mismatch x81wt"; exit 1; }
test "$(git hash-object packages/web-server/src/main.ts)" = "0652e6e6f743acc9ff7d1fb96301ecdcf349ada7" || { echo "Blob mismatch zs7Main"; exit 1; }
test "$(git hash-object packages/web-server/src/ch-sessions.ts)" = "09d851a2f77c6cfbcce3c9080e07140f616f8ac0" || { echo "Blob mismatch zs7Session"; exit 1; }
test "$(git hash-object packages/web-server/src/remote-sessions.ts)" = "4a6084d0ff4e8848d01fd7782a26455260de7e37" || { echo "Blob mismatch s8remote"; exit 1; }
test "$(git hash-object packages/web-server/src/groups.ts)" = "a8675ed6b47a69d485cf85486e2bcba479a9e3a7" || { echo "Blob mismatch s9groups"; exit 1; }
test "$(git hash-object packages/web-server/src/project-notes.ts)" = "3aa44f9b4b30945cfda4359bcf749a0624f04a41" || { echo "Blob mismatch pnotes"; exit 1; }
test "$(git hash-object packages/web-server/test/project-notes.test.ts)" = "726d11815137a6c437e81faccd825430cc854608" || { echo "Blob mismatch pnotestest"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/index.ts)" = "928e3f89f971a494d9d7faeccdd282ff18841216" || { echo "Blob mismatch zs6UIndex"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/api.ts)" = "487029e765d55069dc12b1ee7f542b00bc09cc51" || { echo "Blob mismatch s7api"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json)" = "90c62bae5c47bf707dc319fd0cd6b335c9d915fd" || { echo "Blob mismatch zs7en"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json)" = "dd997f8423e403be606a5ffce9aa7326f2a06bf6" || { echo "Blob mismatch zs7zh"; exit 1; }
test "$(git hash-object docs/product/standalone-web.md)" = "7ce69e29851125508a02d8bd5be8b444ef7d193b" || { echo "Blob mismatch zs9wd"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx)" = "8403a03a18993173acfcebd0449daceb449cc52b" || { echo "Blob mismatch pentry"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx)" = "8256d81f79a3d661249ddc59613f287eeeee5fda" || { echo "Blob mismatch pdialog"; exit 1; }
test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css)" = "d28b9396314a1bfd35dbf6b2b1c20bb2c5f27d36" || { echo "Blob mismatch pcss"; exit 1; }
echo MATCH_84
node tools/check-file-size.mjs
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime packages/web-server
vtest(){ node node_modules/vitest/vitest.mjs run --config tests/vitest.config.js --maxWorkers=1 --reporter=default "$@"; }
vtest "$h"/external-thread-queue*.test.ts "$h/app-server-host.external-queue.test.ts" "$h/app-server-host.queue-admission.test.ts" "$h/app-server-host.command-steering.test.ts" "$h/app-server-host.thread-commands.test.ts" "$h/external-turn-steering.test.ts" "$h/update-recovery-runner.test.ts" "$h/update-recovery-manifest.test.ts" "$h/app-server-host.roles.test.ts" "$h/role-store.test.ts" "$h/role-catalog.test.ts" "$h/harness-probe-cache.test.ts" "$h/availability-cache.test.ts"
echo HOST_REGRESSION_OK
node .lab/busy-matrix.mjs restored 10 busy-defer-update busy-unknown-update busy-ok-update
node .lab/idle-matrix.mjs restored 10 manual-ok-update manual-reject-update manual-io-update manual-defer-update manual-unknown-update
echo RECOVERY_OK
cp "$lab/check-queue-write.ts" "$h/lab-queue-write.test.ts"
cp "$lab/role-waits.ts" "$h/lab-role-waits.test.ts"
export ARM=restored
vtest "$h/lab-queue-write.test.ts" "$h/lab-role-waits.test.ts"
echo MUTATIONS_OK
node "$lab/notes-cases.mjs"
mkdir -p "$w/.lab"
cp "$lab/catalog-latest.mjs" "$lab/catalog-race.mjs" "$w/.lab/"
cd "$w"
node --import tsx .lab/catalog-latest.mjs restored
node --import tsx .lab/catalog-race.mjs restored
node --import tsx --test --test-concurrency=1 test/ch-harness-catalog.test.ts test/ch-catalog-updates.test.ts test/model-catalog-refresh.test.ts test/project-notes.test.ts test/lab-*.test.ts test/ch-groups.test.ts test/workspace-pinned-projects.test.ts test/workspace-project-sections.test.ts test/ch-projectless.test.ts
echo WEB_REGRESSION_OK
for iteration in {1..10}; do
 echo QUEUE_WEB "$iteration"
 node --import tsx --test --test-concurrency=1 test/ch-queue-edit.test.ts
done
node --import tsx --test --test-concurrency=1 test/peer-host-manager.test.ts
echo WEB_QUEUE_OK
cd ../..
npm run build:web:ui
echo ALL_COMPATIBLE
