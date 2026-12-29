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
    test "$(git hash-object packages/host-runtime/src/official-app-server-connection.ts)" = "2cdd86cfab25dace1dcae10de5d44ab762e8c197" && echo "Verified 2cdd86cfab25dace1dcae10de5d44ab762e8c197 packages/host-runtime/src/official-app-server-connection.ts" || exit 1
  mkdir -p .lab/vendor
  archive=$(npm pack "@openai/codex@0.180.0-win32-x64" --ignore-scripts --silent --pack-destination .lab/vendor)
  test "$archive" = openai-codex-0.180.0-win32-x64.tgz
  sha256sum ".lab/vendor/$archive"
  tar -xzf ".lab/vendor/$archive" -C .lab/vendor
if [[ "$RUNNER_OS" == Linux ]]; then
  # No external network (even for child programs) while building or testing.
  exec sudo unshare --net -- bash -c 'set -eu; ip link set lo up; exec setpriv --reuid="$1" --regid="$2" --clear-groups env -i PATH="$3" HOME="$4" TMPDIR="$4" CI=true RUNNER_OS=Linux bash .lab/offline.sh' lab "$(id -u)" "$(id -g)" "$PATH" "$(mktemp -d)"
elif [[ "$RUNNER_OS" == Windows ]]; then
  # Restrict the standalone Node interpreter in the ephemeral VM, never the runner service.
  pwsh -NoProfile -Command '$ErrorActionPreference="Stop"; $p=(Get-Command node.exe).Source; New-NetFirewallRule -DisplayName "Offline JS fixture" -Program $p -Direction Outbound -Action Block -Profile Any | Out-Null; if (Get-NetFirewallProfile | Where-Object {$_.Enabled -ne $true}) { throw "Network isolation unavailable" }'
  pwsh -NoProfile -NonInteractive -Command '$ErrorActionPreference="Stop"; $bins=Get-ChildItem -File -Recurse -LiteralPath .lab/vendor/package -Filter *.exe; if ((@($bins | Where-Object Name -eq "codex.exe")).Count -ne 1){throw "official executable missing"}; foreach($bin in $bins){New-NetFirewallRule -DisplayName "Offline native fixture" -Program $bin.FullName -Direction Outbound -Action Block -Profile Any | Out-Null}; if ((@(Get-NetFirewallRule -DisplayName "Offline native fixture" | Where-Object { $_.Enabled -eq "True" -and $_.Action -eq "Block" })).Count -lt @($bins).Count){throw "offline guard unavailable"}'
  unset GITHUB_TOKEN GH_TOKEN NODE_AUTH_TOKEN NPM_TOKEN
  export HOME="$(mktemp -d)"
  export USERPROFILE="$(cygpath -w "$HOME")" HOME="$(cygpath -w "$HOME")"
  exec bash .lab/offline.sh
fi
exit 1
