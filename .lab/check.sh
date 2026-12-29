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
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/index.ts)" = "fae37dfe7b0b875758a1f0bc8201574b6d750492" && echo "Verified fae37dfe7b0b875758a1f0bc8201574b6d750492 apps/web-ui/packages/client/ui-codexhost/src/client/index.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/api.ts)" = "d6688c59c4a8a4f3e6f9e50e9610cc638201cfc5" && echo "Verified d6688c59c4a8a4f3e6f9e50e9610cc638201cfc5 apps/web-ui/packages/client/ui-codexhost/src/client/api.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json)" = "98490552801327b7bc3441945881103867d82a26" && echo "Verified 98490552801327b7bc3441945881103867d82a26 apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json)" = "29f3551167f3f89d71ccc51d2b682a1a97777f18" && echo "Verified 29f3551167f3f89d71ccc51d2b682a1a97777f18 apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json" || exit 1
    test "$(git hash-object docs/product/standalone-web.md)" = "db6d87172627d8d002189c253191a6f6f88c68e1" && echo "Verified db6d87172627d8d002189c253191a6f6f88c68e1 docs/product/standalone-web.md" || exit 1
    test "$(git hash-object apps/web-ui/apps/web/vite.config.ts)" = "c187e4b3c3588aa97c91cee2ddef1891b531610c" && echo "Verified c187e4b3c3588aa97c91cee2ddef1891b531610c apps/web-ui/apps/web/vite.config.ts" || exit 1
    test "$(git hash-object apps/web-ui/tsconfig.base.json)" = "fb54cff600dee44965919dd5cd0e5be626c4157a" && echo "Verified fb54cff600dee44965919dd5cd0e5be626c4157a apps/web-ui/tsconfig.base.json" || exit 1
    test "$(git hash-object tools/file-size-baseline.json)" = "ec89a83c9f99cb28fcb0faad8f57e5c1f8f75364" && echo "Verified ec89a83c9f99cb28fcb0faad8f57e5c1f8f75364 tools/file-size-baseline.json" || exit 1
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
