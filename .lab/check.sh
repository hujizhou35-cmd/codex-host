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
    test "$(git hash-object packages/host-runtime/src/external-thread-queue-store.ts)" = "efb0afa28b81df9fb91ad45e76289b801738a7b7" && echo "Verified efb0afa28b81df9fb91ad45e76289b801738a7b7 packages/host-runtime/src/external-thread-queue-store.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host-fixture.ts)" = "31be88e0f1786893890daad2667cdc7695363f65" && echo "Verified 31be88e0f1786893890daad2667cdc7695363f65 packages/host-runtime/test/app-server-host-fixture.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host.thread-commands.test.ts)" = "9fcf946ddb2ddf48a1cae12239a8aed33d2a4779" && echo "Verified 9fcf946ddb2ddf48a1cae12239a8aed33d2a4779 packages/host-runtime/test/app-server-host.thread-commands.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-turn-steering.ts)" = "0c4db5600d9ddb3143812c9514ee93d33db34aab" && echo "Verified 0c4db5600d9ddb3143812c9514ee93d33db34aab packages/host-runtime/src/external-turn-steering.ts" || exit 1
    test "$(git hash-object packages/web-server/src/ch-harness-catalog.ts)" = "75d0eb71f99db89b10230152397f3c4b7e5977ac" && echo "Verified 75d0eb71f99db89b10230152397f3c4b7e5977ac packages/web-server/src/ch-harness-catalog.ts" || exit 1
    test "$(git hash-object packages/web-server/test/ch-harness-catalog.test.ts)" = "3868ef7908ba63121a484473598642fd54e26469" && echo "Verified 3868ef7908ba63121a484473598642fd54e26469 packages/web-server/test/ch-harness-catalog.test.ts" || exit 1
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
