#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree e1513a60f830c54d20cfabdf92d3207b70043da8"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git e1513a60f830c54d20cfabdf92d3207b70043da8
  test "$(git rev-parse FETCH_HEAD)" = "e1513a60f830c54d20cfabdf92d3207b70043da8"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/ ':(exclude)packages/host-runtime/package.json' ':(exclude)packages/extension-backend/package.json'
  test "$(git rev-parse HEAD:packages/host-runtime/package.json)" = "a615096ed4805b904330d4f03c4ccf11e8a5a303"
  test "$(git rev-parse FETCH_HEAD:packages/host-runtime/package.json)" = "0303d169c6e5692068ff683b7996fc9bc17ff55a"
  test "$(git rev-parse HEAD:packages/extension-backend/package.json)" = "cadd93c3c0796b7f746b55c9eab6c71e972b997a"
  test "$(git rev-parse FETCH_HEAD:packages/extension-backend/package.json)" = "7f3556fcf208665b1ac3cf6f9c2b4b1fca678b5d"
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Reinstall the pinned workspace after both upstream manifests gained the local harness-discovery package"
  npm ci --offline --ignore-scripts --no-fund --no-audit
  node scripts/apply-dependency-patches.mjs
  test -f node_modules/@codexhost/harness-discovery/package.json
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/web-server/src/ch-harness-catalog.ts)" = "56c1dfbfd77a1d34f26ae4e5eb6f62c398b678aa" && echo "Verified 56c1dfbfd77a1d34f26ae4e5eb6f62c398b678aa packages/web-server/src/ch-harness-catalog.ts" || exit 1
    test "$(git hash-object packages/web-server/test/ch-harness-catalog.test.ts)" = "d6fc45bc6585074bea8b01c9102c2c9a84fc3a08" && echo "Verified d6fc45bc6585074bea8b01c9102c2c9a84fc3a08 packages/web-server/test/ch-harness-catalog.test.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/ch-channel.ts)" = "f095dc6a84bff9dfe47e2e83b1c5eeb56fdaec6c" && echo "Verified f095dc6a84bff9dfe47e2e83b1c5eeb56fdaec6c packages/web-server/test/support/ch-channel.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/native-codex.ts)" = "05d4a0d6ca07b58b9f610d84ff99615b9f89d702" && echo "Verified 05d4a0d6ca07b58b9f610d84ff99615b9f89d702 packages/web-server/test/support/native-codex.ts" || exit 1
    test "$(git hash-object packages/web-server/test/ch-catalog-updates.test.ts)" = "2d04643fdd795b0649c84bbbceaf425653190ffa" && echo "Verified 2d04643fdd795b0649c84bbbceaf425653190ffa packages/web-server/test/ch-catalog-updates.test.ts" || exit 1
    test "$(git hash-object packages/web-server/test/model-catalog-refresh.test.ts)" = "244822ebee3d026a422410310e3b4702d85ce22c" && echo "Verified 244822ebee3d026a422410310e3b4702d85ce22c packages/web-server/test/model-catalog-refresh.test.ts" || exit 1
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
