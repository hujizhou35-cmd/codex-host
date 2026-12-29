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
    test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "0132669c75d152707936802f48cae507e959af91" && echo "Verified 0132669c75d152707936802f48cae507e959af91 packages/host-runtime/src/app-server-host.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host.roles.test.ts)" = "380e2ea2e3c59e624434f3259c4f1c34063c0a54" && echo "Verified 380e2ea2e3c59e624434f3259c4f1c34063c0a54 packages/host-runtime/test/app-server-host.roles.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/role-store.ts)" = "7741d8a726a196fd032f53dc722aba44bbd4ca88" && echo "Verified 7741d8a726a196fd032f53dc722aba44bbd4ca88 packages/host-runtime/src/role-store.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/role-store.test.ts)" = "183b7ed7144c7d9cebf17743e5875f1610de6e87" && echo "Verified 183b7ed7144c7d9cebf17743e5875f1610de6e87 packages/host-runtime/test/role-store.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host-fixture.ts)" = "31be88e0f1786893890daad2667cdc7695363f65" && echo "Verified 31be88e0f1786893890daad2667cdc7695363f65 packages/host-runtime/test/app-server-host-fixture.ts" || exit 1
    test "$(git hash-object packages/harness-adapter/src/testing.ts)" = "d46fafba0d466656b1d33f7999aa3a18db7f854a" && echo "Verified d46fafba0d466656b1d33f7999aa3a18db7f854a packages/harness-adapter/src/testing.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/availability-cache.ts)" = "2b23e272dd22024e1b85f1eff7f92ace74820768" && echo "Verified 2b23e272dd22024e1b85f1eff7f92ace74820768 packages/host-runtime/src/availability-cache.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/harness-probe-cache.ts)" = "abb45e8e8020d1cded1612111f02bbc61b169580" && echo "Verified abb45e8e8020d1cded1612111f02bbc61b169580 packages/host-runtime/src/harness-probe-cache.ts" || exit 1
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
