#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 258f5c804ff9f31ddce4daa9cfd39ce809f6725d"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git 258f5c804ff9f31ddce4daa9cfd39ce809f6725d
  test "$(git rev-parse FETCH_HEAD)" = "258f5c804ff9f31ddce4daa9cfd39ce809f6725d"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "dde9b32fddd638b43bc939bfb31dd7b8fc85adb1" && echo "Verified dde9b32fddd638b43bc939bfb31dd7b8fc85adb1 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/web-server/src/ch-harness-catalog.ts)" = "56c1dfbfd77a1d34f26ae4e5eb6f62c398b678aa" && echo "Verified 56c1dfbfd77a1d34f26ae4e5eb6f62c398b678aa packages/web-server/src/ch-harness-catalog.ts" || exit 1
    test "$(git hash-object packages/web-server/test/ch-harness-catalog.test.ts)" = "d6fc45bc6585074bea8b01c9102c2c9a84fc3a08" && echo "Verified d6fc45bc6585074bea8b01c9102c2c9a84fc3a08 packages/web-server/test/ch-harness-catalog.test.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/ch-host.ts)" = "6a613714ff7b3d3a8cbfc2f2058bbdce753e3c94" && echo "Verified 6a613714ff7b3d3a8cbfc2f2058bbdce753e3c94 packages/web-server/test/support/ch-host.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/native-codex.ts)" = "05d4a0d6ca07b58b9f610d84ff99615b9f89d702" && echo "Verified 05d4a0d6ca07b58b9f610d84ff99615b9f89d702 packages/web-server/test/support/native-codex.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/ch-channel.ts)" = "f095dc6a84bff9dfe47e2e83b1c5eeb56fdaec6c" && echo "Verified f095dc6a84bff9dfe47e2e83b1c5eeb56fdaec6c packages/web-server/test/support/ch-channel.ts" || exit 1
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
