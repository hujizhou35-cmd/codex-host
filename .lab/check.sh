#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 8f4f085e0d3a5c7e6a1301e9f95c4b8242d95996"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/hujizhou35-cmd/codex-host.git 8f4f085e0d3a5c7e6a1301e9f95c4b8242d95996
  test "$(git rev-parse FETCH_HEAD)" = "8f4f085e0d3a5c7e6a1301e9f95c4b8242d95996"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "3ee5ad05bf5b16005e288820f99da309a823634c" && echo "Verified 3ee5ad05bf5b16005e288820f99da309a823634c package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/web-server/src/project-notes.ts)" = "3aa44f9b4b30945cfda4359bcf749a0624f04a41" && echo "Verified 3aa44f9b4b30945cfda4359bcf749a0624f04a41 packages/web-server/src/project-notes.ts" || exit 1
    test "$(git hash-object packages/web-server/test/project-notes.test.ts)" = "726d11815137a6c437e81faccd825430cc854608" && echo "Verified 726d11815137a6c437e81faccd825430cc854608 packages/web-server/test/project-notes.test.ts" || exit 1
git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/hujizhou35-cmd/codex-host.git 7b1b2ac5ceb16e34d7233c133d5f93b73473c98b
test "$(git rev-parse FETCH_HEAD)" = "7b1b2ac5ceb16e34d7233c133d5f93b73473c98b"
git restore --source=FETCH_HEAD --staged --worktree -- packages/host-runtime/test/app-server-host.external-queue.test.ts packages/host-runtime/src/external-thread-queue.ts packages/host-runtime/src/app-server-host.ts
test "$(git hash-object packages/host-runtime/test/app-server-host.external-queue.test.ts)" = "4b326e1f94e20a323b5a1f4d377ef8b6e441aef0"
test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "58c6c77359bf92fc16171984475872cf2e8568c9"
test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "8afea919db19742cfc91d2444e0d7a20104bc008"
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
