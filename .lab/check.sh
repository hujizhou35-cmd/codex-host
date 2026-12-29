#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 95e0090e58984ef06a2ff08ef3d7ca7fcb5decee"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/hujizhou35-cmd/codex-host.git 95e0090e58984ef06a2ff08ef3d7ca7fcb5decee
  test "$(git rev-parse FETCH_HEAD)" = "95e0090e58984ef06a2ff08ef3d7ca7fcb5decee"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "627c742cf69b3ce51997e79055b647401a243f8c" && echo "Verified 627c742cf69b3ce51997e79055b647401a243f8c packages/host-runtime/src/app-server-host.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "bf8bab01e1d62199862a1592fa731e85d096bce7" && echo "Verified bf8bab01e1d62199862a1592fa731e85d096bce7 packages/host-runtime/src/external-thread-queue.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue-store.ts)" = "efb0afa28b81df9fb91ad45e76289b801738a7b7" && echo "Verified efb0afa28b81df9fb91ad45e76289b801738a7b7 packages/host-runtime/src/external-thread-queue-store.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-turn-steering.ts)" = "0c4db5600d9ddb3143812c9514ee93d33db34aab" && echo "Verified 0c4db5600d9ddb3143812c9514ee93d33db34aab packages/host-runtime/src/external-turn-steering.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host.queue-admission.test.ts)" = "5866c5adf69e4540aecf30f5ca87c5edf26f7820" && echo "Verified 5866c5adf69e4540aecf30f5ca87c5edf26f7820 packages/host-runtime/test/app-server-host.queue-admission.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/update-recovery-manifest.ts)" = "64e5f4595527f66db5277ae6e2dcc2bdb254d61a" && echo "Verified 64e5f4595527f66db5277ae6e2dcc2bdb254d61a packages/host-runtime/src/update-recovery-manifest.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/update-recovery-runner.ts)" = "2badefbc7677054dfb5896b058c8fe03167bd408" && echo "Verified 2badefbc7677054dfb5896b058c8fe03167bd408 packages/host-runtime/src/update-recovery-runner.ts" || exit 1
    test "$(git hash-object packages/harness-adapter/src/testing.ts)" = "d46fafba0d466656b1d33f7999aa3a18db7f854a" && echo "Verified d46fafba0d466656b1d33f7999aa3a18db7f854a packages/harness-adapter/src/testing.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host.external-queue.test.ts)" = "aa9ea42d1f1490ebc750ae24549919fdca9bc537" && echo "Verified aa9ea42d1f1490ebc750ae24549919fdca9bc537 packages/host-runtime/test/app-server-host.external-queue.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/app-server-host-fixture.ts)" = "31be88e0f1786893890daad2667cdc7695363f65" && echo "Verified 31be88e0f1786893890daad2667cdc7695363f65 packages/host-runtime/test/app-server-host-fixture.ts" || exit 1
    test "$(git hash-object docs/architecture/external-thread-queue.md)" = "89642024eb8a5c83028b6be8c76461dd652baa55" && echo "Verified 89642024eb8a5c83028b6be8c76461dd652baa55 docs/architecture/external-thread-queue.md" || exit 1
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
