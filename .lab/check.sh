#!/usr/bin/env bash
set -euo pipefail
  snapshot=$(mktemp -d)
  printf '%s\n' "$snapshot" > .lab/snapshot-dir
  curl --fail --retry 2 --silent --show-error --location --proto '=https' 'https://codeload.github.com/BytePioneer-AI/codex-host/tar.gz/4f52f021ed800a78301431008da945c23c79bc21' | tar -xz --strip-components=1 -C "$snapshot"
  (
    cd "$snapshot"
    git init -q
    git config core.autocrlf false
    git config core.longpaths true
    echo "Pinned 4f52f021ed800a78301431008da945c23c79bc21"
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6" && echo "Verified 7bae5a94c64e8e7946bb783d8a4db45df9ccb6f6 packages/host-runtime/src/external-thread-queue.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue-store.ts)" = "03c086b3d41b1d2a467b19a42e4cf669795e37f1" && echo "Verified 03c086b3d41b1d2a467b19a42e4cf669795e37f1 packages/host-runtime/src/external-thread-queue-store.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue-persistence.test.ts)" = "84136875a2af62b9fda56f6c085c4e665be62793" && echo "Verified 84136875a2af62b9fda56f6c085c4e665be62793 packages/host-runtime/test/external-thread-queue-persistence.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "e94e57f57cc111990f4fa2a3e60082f2dd456dc8" && echo "Verified e94e57f57cc111990f4fa2a3e60082f2dd456dc8 packages/host-runtime/src/app-server-host.ts" || exit 1
    test "$(git hash-object crates/launcher/src/main.rs)" = "6040f53a815e396716235755ca1a69c5534fc910" && echo "Verified 6040f53a815e396716235755ca1a69c5534fc910 crates/launcher/src/main.rs" || exit 1
    test "$(git hash-object packages/host-runtime/src/account/codex-auth.ts)" = "0630c8187d339553cc9f3b6376a1cc7fbd834ba2" && echo "Verified 0630c8187d339553cc9f3b6376a1cc7fbd834ba2 packages/host-runtime/src/account/codex-auth.ts" || exit 1
    git add .
    npm ci --ignore-scripts --no-fund --no-audit
  )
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
