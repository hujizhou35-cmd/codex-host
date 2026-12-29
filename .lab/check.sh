#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 450625b4ecd02f4aeca4cefdbdeb8d224c245756"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git 450625b4ecd02f4aeca4cefdbdeb8d224c245756
  test "$(git rev-parse FETCH_HEAD)" = "450625b4ecd02f4aeca4cefdbdeb8d224c245756"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "3ee5ad05bf5b16005e288820f99da309a823634c" && echo "Verified 3ee5ad05bf5b16005e288820f99da309a823634c package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "9d2b5567e3df31da0d41025ff41f52da0afac02a" && echo "Verified 9d2b5567e3df31da0d41025ff41f52da0afac02a packages/host-runtime/src/app-server-host.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "0e982f0b7ecb51eecf40bd281ae82564a67f0ab7" && echo "Verified 0e982f0b7ecb51eecf40bd281ae82564a67f0ab7 packages/host-runtime/src/external-thread-queue.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host.external-queue.test.ts)" = "b3f05f9efe8ce187fa8d266f92bb81858a5eb0ff" && echo "Verified b3f05f9efe8ce187fa8d266f92bb81858a5eb0ff packages/host-runtime/test/app-server-host.external-queue.test.ts" || exit 1
    test "$(git hash-object docs/architecture/external-thread-queue.md)" = "3d8c1170741476cecfc61fe5a9d7e1916c462ea8" && echo "Verified 3d8c1170741476cecfc61fe5a9d7e1916c462ea8 docs/architecture/external-thread-queue.md" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host.queue-admission.test.ts)" = "5866c5adf69e4540aecf30f5ca87c5edf26f7820" && echo "Verified 5866c5adf69e4540aecf30f5ca87c5edf26f7820 packages/host-runtime/test/app-server-host.queue-admission.test.ts" || exit 1
    test "$(git hash-object packages/web-server/src/ch-harness-catalog.ts)" = "75d0eb71f99db89b10230152397f3c4b7e5977ac" && echo "Verified 75d0eb71f99db89b10230152397f3c4b7e5977ac packages/web-server/src/ch-harness-catalog.ts" || exit 1
    test "$(git hash-object packages/web-server/test/ch-harness-catalog.test.ts)" = "3868ef7908ba63121a484473598642fd54e26469" && echo "Verified 3868ef7908ba63121a484473598642fd54e26469 packages/web-server/test/ch-harness-catalog.test.ts" || exit 1
    test "$(git hash-object packages/web-server/src/main.ts)" = "1ace62efeff541d4cf8e55a4f5830f51d7efc6d8" && echo "Verified 1ace62efeff541d4cf8e55a4f5830f51d7efc6d8 packages/web-server/src/main.ts" || exit 1
    test "$(git hash-object packages/web-server/src/ch-sessions.ts)" = "0a43cd38f5ce3eb3527db07c22111e9fc957359c" && echo "Verified 0a43cd38f5ce3eb3527db07c22111e9fc957359c packages/web-server/src/ch-sessions.ts" || exit 1
    test "$(git hash-object packages/web-server/src/remote-sessions.ts)" = "c769121bcf6333d0dbd80d799fe4aa611a3c849c" && echo "Verified c769121bcf6333d0dbd80d799fe4aa611a3c849c packages/web-server/src/remote-sessions.ts" || exit 1
    test "$(git hash-object packages/web-server/src/groups.ts)" = "464671af14e2a186b8ffe14e66343f68665bcdb9" && echo "Verified 464671af14e2a186b8ffe14e66343f68665bcdb9 packages/web-server/src/groups.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/index.ts)" = "fae37dfe7b0b875758a1f0bc8201574b6d750492" && echo "Verified fae37dfe7b0b875758a1f0bc8201574b6d750492 apps/web-ui/packages/client/ui-codexhost/src/client/index.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/api.ts)" = "d6688c59c4a8a4f3e6f9e50e9610cc638201cfc5" && echo "Verified d6688c59c4a8a4f3e6f9e50e9610cc638201cfc5 apps/web-ui/packages/client/ui-codexhost/src/client/api.ts" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json)" = "98490552801327b7bc3441945881103867d82a26" && echo "Verified 98490552801327b7bc3441945881103867d82a26 apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json)" = "29f3551167f3f89d71ccc51d2b682a1a97777f18" && echo "Verified 29f3551167f3f89d71ccc51d2b682a1a97777f18 apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json" || exit 1
    test "$(git hash-object docs/product/standalone-web.md)" = "db6d87172627d8d002189c253191a6f6f88c68e1" && echo "Verified db6d87172627d8d002189c253191a6f6f88c68e1 docs/product/standalone-web.md" || exit 1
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
