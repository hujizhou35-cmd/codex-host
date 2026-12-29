#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 06c3e43de674e42049998bb252212d0adbaf863e"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git 06c3e43de674e42049998bb252212d0adbaf863e
  test "$(git rev-parse FETCH_HEAD)" = "06c3e43de674e42049998bb252212d0adbaf863e"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371" && echo "Verified c222e84b2e9f327e9ca10d900e9d7022d06a5371 packages/host-runtime/src/external-thread-queue.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue-store.ts)" = "03c086b3d41b1d2a467b19a42e4cf669795e37f1" && echo "Verified 03c086b3d41b1d2a467b19a42e4cf669795e37f1 packages/host-runtime/src/external-thread-queue-store.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-turn-steering.ts)" = "6b97d23512f35f1701d7fba7b0be1fd90618b537" && echo "Verified 6b97d23512f35f1701d7fba7b0be1fd90618b537 packages/host-runtime/src/external-turn-steering.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "e94e57f57cc111990f4fa2a3e60082f2dd456dc8" && echo "Verified e94e57f57cc111990f4fa2a3e60082f2dd456dc8 packages/host-runtime/src/app-server-host.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue-persistence.test.ts)" = "84136875a2af62b9fda56f6c085c4e665be62793" && echo "Verified 84136875a2af62b9fda56f6c085c4e665be62793 packages/host-runtime/test/external-thread-queue-persistence.test.ts" || exit 1
    test "$(git hash-object docs/architecture/external-thread-queue.md)" = "8d96cc86ad593ea074ffa3ebccc014b6280481e1" && echo "Verified 8d96cc86ad593ea074ffa3ebccc014b6280481e1 docs/architecture/external-thread-queue.md" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue.test.ts)" = "72ca29421e1ce2183747f395ae67ba923aa4fa99" && echo "Verified 72ca29421e1ce2183747f395ae67ba923aa4fa99 packages/host-runtime/test/external-thread-queue.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/thread-handoff.ts)" = "c9efa8ba62331749624b4f991a28b9066ccf39e8" && echo "Verified c9efa8ba62331749624b4f991a28b9066ccf39e8 packages/host-runtime/src/thread-handoff.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/thread-handoff.test.ts)" = "611f7166c3b11cae155b81b465bcf4f792a2beca" && echo "Verified 611f7166c3b11cae155b81b465bcf4f792a2beca packages/host-runtime/test/thread-handoff.test.ts" || exit 1
    test "$(git hash-object docs/architecture/cross-harness-handoff.md)" = "dafafcd6fd4dad615ad0e345b60f078e2f5c5931" && echo "Verified dafafcd6fd4dad615ad0e345b60f078e2f5c5931 docs/architecture/cross-harness-handoff.md" || exit 1
    test "$(git hash-object packages/host-runtime/src/account/codex-auth.ts)" = "0630c8187d339553cc9f3b6376a1cc7fbd834ba2" && echo "Verified 0630c8187d339553cc9f3b6376a1cc7fbd834ba2 packages/host-runtime/src/account/codex-auth.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/codex-auth.test.ts)" = "82b6d99faa11095282f43a4238090844a63e8067" && echo "Verified 82b6d99faa11095282f43a4238090844a63e8067 packages/host-runtime/test/codex-auth.test.ts" || exit 1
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
