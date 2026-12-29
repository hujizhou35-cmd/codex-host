#!/usr/bin/env bash
set -euo pipefail
if [[ "$RUNNER_OS" == Linux ]]; then
  snapshot=$(mktemp -d)
  printf '%s\n' "$snapshot" > .lab/snapshot-dir
  curl --fail --retry 2 --silent --show-error --location --proto '=https' 'https://codeload.github.com/hujizhou35-cmd/codex-host/tar.gz/74d7d31f4a7a7591d60153d1f90b86d686024c4b' | tar -xz --strip-components=1 -C "$snapshot"
  (
    cd "$snapshot"
    git init -q
    echo "Pinned 74d7d31f4a7a7591d60153d1f90b86d686024c4b"
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371" && echo "Verified c222e84b2e9f327e9ca10d900e9d7022d06a5371 packages/host-runtime/src/external-thread-queue.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue.test.ts)" = "72ca29421e1ce2183747f395ae67ba923aa4fa99" && echo "Verified 72ca29421e1ce2183747f395ae67ba923aa4fa99 packages/host-runtime/test/external-thread-queue.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue-persistence.test.ts)" = "84136875a2af62b9fda56f6c085c4e665be62793" && echo "Verified 84136875a2af62b9fda56f6c085c4e665be62793 packages/host-runtime/test/external-thread-queue-persistence.test.ts" || exit 1
    git add .
    npm ci --ignore-scripts --no-fund --no-audit
  )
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
