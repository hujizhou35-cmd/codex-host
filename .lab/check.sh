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
    test "$(git hash-object packages/web-server/src/main.ts)" = "1ace62efeff541d4cf8e55a4f5830f51d7efc6d8" && echo "Verified 1ace62efeff541d4cf8e55a4f5830f51d7efc6d8 packages/web-server/src/main.ts" || exit 1
    test "$(git hash-object packages/web-server/src/ch-sessions.ts)" = "0a43cd38f5ce3eb3527db07c22111e9fc957359c" && echo "Verified 0a43cd38f5ce3eb3527db07c22111e9fc957359c packages/web-server/src/ch-sessions.ts" || exit 1
    test "$(git hash-object packages/web-server/src/remote-sessions.ts)" = "c769121bcf6333d0dbd80d799fe4aa611a3c849c" && echo "Verified c769121bcf6333d0dbd80d799fe4aa611a3c849c packages/web-server/src/remote-sessions.ts" || exit 1
    test "$(git hash-object packages/web-server/src/groups.ts)" = "464671af14e2a186b8ffe14e66343f68665bcdb9" && echo "Verified 464671af14e2a186b8ffe14e66343f68665bcdb9 packages/web-server/src/groups.ts" || exit 1
    test "$(git hash-object packages/web-server/src/auth.ts)" = "58be906c435e87688a0d91cea93f1d1e7b34fdf3" && echo "Verified 58be906c435e87688a0d91cea93f1d1e7b34fdf3 packages/web-server/src/auth.ts" || exit 1
    test "$(git hash-object packages/web-server/src/transport.ts)" = "02c7df52f78a4c2b7e22e3a237290325669a0c6f" && echo "Verified 02c7df52f78a4c2b7e22e3a237290325669a0c6f packages/web-server/src/transport.ts" || exit 1
    test "$(git hash-object packages/web-server/src/workspaces.ts)" = "3d522c95a4d258c59a1745f2c6bf5e0552fb581b" && echo "Verified 3d522c95a4d258c59a1745f2c6bf5e0552fb581b packages/web-server/src/workspaces.ts" || exit 1
    test "$(git hash-object packages/web-server/src/related-threads-relation.ts)" = "13c1c9ecb3ad61c1e9d3186d9be4ef030a82f8ad" && echo "Verified 13c1c9ecb3ad61c1e9d3186d9be4ef030a82f8ad packages/web-server/src/related-threads-relation.ts" || exit 1
    test "$(git hash-object packages/web-server/src/group-sidebar-visibility.ts)" = "902b8e4fb7d8b8e38603e01300c13b588a05f347" && echo "Verified 902b8e4fb7d8b8e38603e01300c13b588a05f347 packages/web-server/src/group-sidebar-visibility.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/ch-host.ts)" = "6a613714ff7b3d3a8cbfc2f2058bbdce753e3c94" && echo "Verified 6a613714ff7b3d3a8cbfc2f2058bbdce753e3c94 packages/web-server/test/support/ch-host.ts" || exit 1
    test "$(git hash-object packages/web-server/test/support/native-codex.ts)" = "05d4a0d6ca07b58b9f610d84ff99615b9f89d702" && echo "Verified 05d4a0d6ca07b58b9f610d84ff99615b9f89d702 packages/web-server/test/support/native-codex.ts" || exit 1
    test "$(git hash-object packages/web-server/package.json)" = "dbf85dcde5ea303408c7b80e2cbafcaa9e630142" && echo "Verified dbf85dcde5ea303408c7b80e2cbafcaa9e630142 packages/web-server/package.json" || exit 1
    test "$(git hash-object packages/web-server/src/request-trust.ts)" = "186e9020d3fc8170348c1e59231ed1d5046eb26b" && echo "Verified 186e9020d3fc8170348c1e59231ed1d5046eb26b packages/web-server/src/request-trust.ts" || exit 1
    test "$(git hash-object packages/web-server/src/access-tokens.ts)" = "3f3eeb20fd5e5d3fed2a7d44ff1addbd3ff73d21" && echo "Verified 3f3eeb20fd5e5d3fed2a7d44ff1addbd3ff73d21 packages/web-server/src/access-tokens.ts" || exit 1
    test "$(git hash-object packages/web-server/src/http-server.ts)" = "7707f50b514a1f9dfeb64a195fc299a845ffe224" && echo "Verified 7707f50b514a1f9dfeb64a195fc299a845ffe224 packages/web-server/src/http-server.ts" || exit 1
    test "$(git hash-object packages/web-server/src/project-access.ts)" = "1e232ff9b0a42486106765cbb65c9de35e037a5f" && echo "Verified 1e232ff9b0a42486106765cbb65c9de35e037a5f packages/web-server/src/project-access.ts" || exit 1
    test "$(git hash-object packages/web-server/test/ch-groups.test.ts)" = "b96f1882b3cba19a1de8f2b98ad3e392fd7cdeee" && echo "Verified b96f1882b3cba19a1de8f2b98ad3e392fd7cdeee packages/web-server/test/ch-groups.test.ts" || exit 1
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
