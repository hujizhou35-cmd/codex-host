#!/usr/bin/env bash
set -euo pipefail
if [[ "$RUNNER_OS" == Linux ]]; then
  snapshot=$(mktemp -d)
  printf '%s\n' "$snapshot" > .lab/snapshot-dir
  curl --fail --retry 2 --silent --show-error --location --proto '=https' 'https://codeload.github.com/hujizhou35-cmd/codex-host/tar.gz/e84addbf23eef3b9e9498ac6ea6b62b25aaaef1c' | tar -xz --strip-components=1 -C "$snapshot"
  (
    cd "$snapshot"
    git init -q
    echo "Pinned e84addbf23eef3b9e9498ac6ea6b62b25aaaef1c"
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object apps/web-ui/packages/client/ui-codexhost/src/client/desktop-surfaces/stores.ts)" = "550f8c5e74117532fb5c099f3b0a04ab58befe33" && echo "Verified 550f8c5e74117532fb5c099f3b0a04ab58befe33 apps/web-ui/packages/client/ui-codexhost/src/client/desktop-surfaces/stores.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/codex-runtime/official-runtime-owner.ts)" = "1ea649a9beff4b8f63d99bea74e967aae20a4906" && echo "Verified 1ea649a9beff4b8f63d99bea74e967aae20a4906 packages/host-runtime/src/codex-runtime/official-runtime-owner.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/official-runtime-owner.test.ts)" = "8d0d1db6b8bbecb2a8b5ba081a18cb08ebc96c78" && echo "Verified 8d0d1db6b8bbecb2a8b5ba081a18cb08ebc96c78 packages/host-runtime/test/official-runtime-owner.test.ts" || exit 1
    test "$(git hash-object packages/mapping-store/src/mapping-store.ts)" = "9cf7d2105dd37d7e30faa2ecce745f0b63ee0908" && echo "Verified 9cf7d2105dd37d7e30faa2ecce745f0b63ee0908 packages/mapping-store/src/mapping-store.ts" || exit 1
    test "$(git hash-object packages/mapping-store/test/group-rooms.test.ts)" = "4adf620fe8dad1e1a0c0527a3099cfcc38f646e0" && echo "Verified 4adf620fe8dad1e1a0c0527a3099cfcc38f646e0 packages/mapping-store/test/group-rooms.test.ts" || exit 1
    test "$(git hash-object tools/file-size-baseline.json)" = "fcb2e9b57daea93e4d05ea98c1d80645444a8931" && echo "Verified fcb2e9b57daea93e4d05ea98c1d80645444a8931 tools/file-size-baseline.json" || exit 1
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
