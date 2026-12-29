#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 258f5c804ff9f31ddce4daa9cfd39ce809f6725d"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git 258f5c804ff9f31ddce4daa9cfd39ce809f6725d
  test "$(git rev-parse FETCH_HEAD)" = "258f5c804ff9f31ddce4daa9cfd39ce809f6725d"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "dde9b32fddd638b43bc939bfb31dd7b8fc85adb1" && echo "Verified dde9b32fddd638b43bc939bfb31dd7b8fc85adb1 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object packages/host-runtime/src/thread-handoff-executor.ts)" = "529f5a8fdc49815090fe9cf0e2b379a6313376bc" && echo "Verified 529f5a8fdc49815090fe9cf0e2b379a6313376bc packages/host-runtime/src/thread-handoff-executor.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/thread-handoff.ts)" = "e6673c57057b8c3839585dc606f48cb610616489" && echo "Verified e6673c57057b8c3839585dc606f48cb610616489 packages/host-runtime/src/thread-handoff.ts" || exit 1
  echo "Checking selected upstream handback proposal modules at 9592ad9bafac0e69d354658cb185c73273e85fc9 in the frozen laboratory environment"
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git 9592ad9bafac0e69d354658cb185c73273e85fc9
  test "$(git rev-parse FETCH_HEAD)" = "9592ad9bafac0e69d354658cb185c73273e85fc9"
  git restore --source=FETCH_HEAD --staged --worktree -- packages/shared-contracts/src packages/mapping-store/src packages/harness-adapter/src packages/protocol-core/src packages/harness-discovery/src packages/host-runtime/src packages/host-runtime/test/thread-handoff-return.test.ts packages/host-runtime/test/thread-handoff-return-recovery.test.ts
  git diff --exit-code FETCH_HEAD -- packages/shared-contracts/src packages/mapping-store/src packages/harness-adapter/src packages/protocol-core/src packages/harness-discovery/src packages/host-runtime/src packages/host-runtime/test/thread-handoff-return.test.ts packages/host-runtime/test/thread-handoff-return-recovery.test.ts
  git diff --exit-code 258f5c804ff9f31ddce4daa9cfd39ce809f6725d -- package.json package-lock.json ':(glob)**/package.json' tests/vitest.config.js scripts/apply-dependency-patches.mjs patches/
  test "$(git hash-object packages/host-runtime/src/thread-handoff-return-recovery.ts)" = "9139be23d00492c00d4ceb2b35e8e9b7258b46e1" || exit 1
  test "$(git hash-object packages/host-runtime/src/native-handoff-receipt.ts)" = "a41b29a7c4a532830830e84c148c0fc78bcecc4e" || exit 1
  test "$(git hash-object packages/host-runtime/src/thread-handoff-return-package.ts)" = "dfba3480b515a96ced34b1760e171371be392727" || exit 1
  test "$(git hash-object packages/host-runtime/src/thread-handoff-return.ts)" = "1fe5e9d9e11de98eb26075a1aaa3768117913f58" || exit 1
  test "$(git hash-object packages/host-runtime/src/thread-handoff-return-delivery.ts)" = "f5d9c89eb3ba50a44e6b63b843bca7557ecea39f" || exit 1
  test "$(git hash-object packages/host-runtime/src/thread-handoff-chain.ts)" = "1b380464cd1b12970a76dd705492dd1aad79cf29" || exit 1
  test "$(git hash-object packages/host-runtime/src/native-handoff-turn-times.ts)" = "9f76ae9a70610be641943253d46c5049741eee51" || exit 1
  test "$(git hash-object packages/host-runtime/src/thread-handoff.ts)" = "0d74886a3137d6cef7cbfb4655465f93a135aa70" || exit 1
  test "$(git hash-object packages/shared-contracts/src/thread-handoff.ts)" = "b3aad2d5c5a2d6c60b486d2317433f12250ff659" || exit 1
  test "$(git hash-object packages/mapping-store/src/pending-handoff-returns.ts)" = "6bc51312221d2dee4201b67a196273e530102ee6" || exit 1
  test "$(git hash-object packages/mapping-store/src/thread-handoff-links.ts)" = "f74a2032d1b5340d9fa07a2e692d9cdc93eb163f" || exit 1
  test "$(git hash-object packages/host-runtime/test/thread-handoff-return.test.ts)" = "ed6ca1ff155aa79d3431ed1c8f9126b5c152bf25" || exit 1
  test "$(git hash-object packages/host-runtime/test/thread-handoff-return-recovery.test.ts)" = "becaea01752e1d78c1610008e5e40c666911d5c8" || exit 1
  test "$(git hash-object packages/host-runtime/src/delegation-types.ts)" = "5d6fd10b87f0dd88e94d50042806eeec9102747e" || exit 1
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
