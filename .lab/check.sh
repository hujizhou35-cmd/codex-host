#!/usr/bin/env bash
set -euo pipefail
if [[ "$RUNNER_OS" == Linux ]]; then
  # Only prepare the public, version-pinned app-server package before entering isolation.
  mkdir -p .lab/vendor
  archive=$(npm pack '@openai/codex@0.180.0-linux-x64' --ignore-scripts --silent --pack-destination .lab/vendor)
  test "$archive" = openai-codex-0.180.0-linux-x64.tgz
  tar -xzf ".lab/vendor/$archive" -C .lab/vendor
  legacy=$(mktemp -d)
  printf '%s\n' "$legacy" > .lab/legacy-dir
  curl --fail --silent --show-error --location --proto '=https' 'https://codeload.github.com/BytePioneer-AI/codex-host/tar.gz/85f79bf5dfe1d1dee538fe545c5c690d8ef83e32' | tar -xz --strip-components=1 -C "$legacy"
  (
    cd "$legacy"
    git init -q
    test "$(node -p 'require("./package.json").version')" = "0.59.0"
    test "$(git hash-object package-lock.json)" = "1e333526d8cff7ea8eb022d8d5c3c29d475fcf57"
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "ffd9315b4caec1b2233755fad5100da6afa2b52b"
    test "$(git hash-object packages/host-runtime/src/desktop-thread-routing.ts)" = "c8f9c027e4c2fdca4b15c90b375cb008826f87a9"
    test "$(git hash-object packages/host-runtime/src/codex-runtime/official-runtime-owner.ts)" = "b2677b741bfd6107d1c8f72db818c6ac8a6ac8fb"
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/desktop-surfaces/stores.ts)" = "9c353f752d15ba9132b35976d2672d7e3d505ca5"
    echo "Pinned v0.59.0 85f79bf5dfe1d1dee538fe545c5c690d8ef83e32"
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
