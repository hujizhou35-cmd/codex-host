#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree b312f51da7c1771780c75e4df5a77185377fc639"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git b312f51da7c1771780c75e4df5a77185377fc639
  test "$(git rev-parse FETCH_HEAD)" = "b312f51da7c1771780c75e4df5a77185377fc639"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/availability-cache.ts)" = "2b23e272dd22024e1b85f1eff7f92ace74820768" && echo "Verified 2b23e272dd22024e1b85f1eff7f92ace74820768 packages/host-runtime/src/availability-cache.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/shared-thread-bridge.ts)" = "558fbb37f1f851eec932729df3a9187b6174271a" && echo "Verified 558fbb37f1f851eec932729df3a9187b6174271a packages/host-runtime/src/shared-thread-bridge.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/availability-cache.test.ts)" = "7b134da4afdc03c7531ee28aa4aaad2388df0d59" && echo "Verified 7b134da4afdc03c7531ee28aa4aaad2388df0d59 packages/host-runtime/test/availability-cache.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/shared-thread-bridge-list.test.ts)" = "0bb167c57dd610c42c67b6de9159e48f6446dcda" && echo "Verified 0bb167c57dd610c42c67b6de9159e48f6446dcda packages/host-runtime/test/shared-thread-bridge-list.test.ts" || exit 1
    test "$(git hash-object packages/protocol-core/src/thread-management.ts)" = "2b3ffc2a75b7a61a70e2d75cc67cc2adeb686c54" && echo "Verified 2b3ffc2a75b7a61a70e2d75cc67cc2adeb686c54 packages/protocol-core/src/thread-management.ts" || exit 1
    test "$(git hash-object packages/renderer-extension/test/renderer-binding-probe.test.ts)" = "3543382ac948f37afaa5f61c147794b335b9fb02" && echo "Verified 3543382ac948f37afaa5f61c147794b335b9fb02 packages/renderer-extension/test/renderer-binding-probe.test.ts" || exit 1
    test "$(git hash-object packages/renderer-extension/test/renderer-binding-probe-host-catalog.test.ts)" = "0a22b2c1f7af688b8895682e749ae1624b0bb536" && echo "Verified 0a22b2c1f7af688b8895682e749ae1624b0bb536 packages/renderer-extension/test/renderer-binding-probe-host-catalog.test.ts" || exit 1
    test "$(git hash-object packages/renderer-extension/src/renderer-composer-dom.ts)" = "d12758f0cd8b1ba94a56f78ac318fdceff0900bf" && echo "Verified d12758f0cd8b1ba94a56f78ac318fdceff0900bf packages/renderer-extension/src/renderer-composer-dom.ts" || exit 1
    test "$(git hash-object packages/renderer-extension/src/renderer-binding-probe.ts)" = "fb3757c3fc4764729321c18841dd79ca9dfb21ff" && echo "Verified fb3757c3fc4764729321c18841dd79ca9dfb21ff packages/renderer-extension/src/renderer-binding-probe.ts" || exit 1
    test "$(git hash-object packages/renderer-extension/src/renderer-native-fit-wrapper.ts)" = "bb0fdc0267a00fc0f0adf2bed231a0e5759fb3b7" && echo "Verified bb0fdc0267a00fc0f0adf2bed231a0e5759fb3b7 packages/renderer-extension/src/renderer-native-fit-wrapper.ts" || exit 1
    test "$(git hash-object packages/renderer-extension/test/renderer-native-fit-wrapper.test.ts)" = "c89aded2565072e5d25fc1421854c96d742b16a6" && echo "Verified c89aded2565072e5d25fc1421854c96d742b16a6 packages/renderer-extension/test/renderer-native-fit-wrapper.test.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-model-selection/src/client/ModelControls.tsx)" = "a9edc1f468f76af570157b8c2f2eacb94f929e14" && echo "Verified a9edc1f468f76af570157b8c2f2eacb94f929e14 apps/web-ui/packages/client/ui-model-selection/src/client/ModelControls.tsx" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-model-selection/src/client/service.ts)" = "d344d4b9449189dad4ea483f6380de73754fb593" && echo "Verified d344d4b9449189dad4ea483f6380de73754fb593 apps/web-ui/packages/client/ui-model-selection/src/client/service.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-model-selection/src/client/index.ts)" = "fb340838e7bfb51ccbefed9d38c9e545e311d896" && echo "Verified fb340838e7bfb51ccbefed9d38c9e545e311d896 apps/web-ui/packages/client/ui-model-selection/src/client/index.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-model-selection/test/catalog.test.ts)" = "8f193f7853fa13ab6bfbfae3cca3073dba2c5575" && echo "Verified 8f193f7853fa13ab6bfbfae3cca3073dba2c5575 apps/web-ui/packages/client/ui-model-selection/test/catalog.test.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/api/session-controller/src/client/sessions/manager.ts)" = "1a2892e5581f4ff38e3ae24e9a3463e6bc0b6aa4" && echo "Verified 1a2892e5581f4ff38e3ae24e9a3463e6bc0b6aa4 apps/web-ui/packages/api/session-controller/src/client/sessions/manager.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/api/session-controller/src/client/sessions/list-retry.ts)" = "b85e0f2167ec7a3ab2fb08b433286c0460ed152a" && echo "Verified b85e0f2167ec7a3ab2fb08b433286c0460ed152a apps/web-ui/packages/api/session-controller/src/client/sessions/list-retry.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/thread-list-aggregator.ts)" = "bf18f9a180792acd3b9d193cc6c49f74c38fa659" && echo "Verified bf18f9a180792acd3b9d193cc6c49f74c38fa659 packages/host-runtime/src/thread-list-aggregator.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-list.ts)" = "3eba274f5697c24e43393f48a566433966759005" && echo "Verified 3eba274f5697c24e43393f48a566433966759005 packages/host-runtime/src/external-thread-list.ts" || exit 1
if [[ "$RUNNER_OS" == Linux ]]; then
  # No external network (even for child programs) while building or testing.
  exec sudo unshare --net -- bash -c 'set -eu; ip link set lo up; exec setpriv --reuid="$1" --regid="$2" --clear-groups env -i PATH="$3" HOME="$4" TMPDIR="$4" CI=true RUNNER_OS=Linux bash .lab/offline.sh' lab "$(id -u)" "$(id -g)" "$PATH" "$(mktemp -d)"
elif [[ "$RUNNER_OS" == Windows ]]; then
  # Restrict the standalone Node interpreter in the ephemeral VM, never the runner service.
  pwsh -NoProfile -Command '$ErrorActionPreference="Stop"; $p=(Get-Command node.exe).Source; New-NetFirewallRule -DisplayName "Offline JS fixture" -Program $p -Direction Outbound -Action Block -Profile Any | Out-Null; if (Get-NetFirewallProfile | Where-Object {$_.Enabled -ne $true}) { throw "Network isolation unavailable" }'
  unset GITHUB_TOKEN GH_TOKEN NODE_AUTH_TOKEN NPM_TOKEN
  export HOME="$(mktemp -d)"
  export USERPROFILE="$(cygpath -w "$HOME")" HOME="$(cygpath -w "$HOME")"
  exec bash .lab/offline.sh
fi
exit 1
