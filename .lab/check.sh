#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 2fd922c1d6fb6b8aa29948d4062b959b3951a669"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git 2fd922c1d6fb6b8aa29948d4062b959b3951a669
  test "$(git rev-parse FETCH_HEAD)" = "2fd922c1d6fb6b8aa29948d4062b959b3951a669"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/ ':(exclude)packages/host-runtime/package.json' ':(exclude)packages/extension-backend/package.json'
  test "$(git rev-parse HEAD:packages/host-runtime/package.json)" = "a615096ed4805b904330d4f03c4ccf11e8a5a303"
  test "$(git rev-parse FETCH_HEAD:packages/host-runtime/package.json)" = "0303d169c6e5692068ff683b7996fc9bc17ff55a"
  test "$(git rev-parse HEAD:packages/extension-backend/package.json)" = "cadd93c3c0796b7f746b55c9eab6c71e972b997a"
  test "$(git rev-parse FETCH_HEAD:packages/extension-backend/package.json)" = "7f3556fcf208665b1ac3cf6f9c2b4b1fca678b5d"
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Reinstall the pinned workspace after both upstream manifests gained the local harness-discovery package"
  npm ci --offline --ignore-scripts --no-fund --no-audit
  node scripts/apply-dependency-patches.mjs
  test -f node_modules/@codexhost/harness-discovery/package.json
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object crates/launcher/src/host_service_tests.rs)" = "d7d4760f8df53eb85bfe1f361a9485b96bc907da" && echo "Verified d7d4760f8df53eb85bfe1f361a9485b96bc907da crates/launcher/src/host_service_tests.rs" || exit 1
    test "$(git hash-object crates/launcher/src/host_service.rs)" = "309de456e21118bb917a7da1d7bdcfb78f9fe8ec" && echo "Verified 309de456e21118bb917a7da1d7bdcfb78f9fe8ec crates/launcher/src/host_service.rs" || exit 1
    test "$(git hash-object crates/launcher/src/main.rs)" = "6040f53a815e396716235755ca1a69c5534fc910" && echo "Verified 6040f53a815e396716235755ca1a69c5534fc910 crates/launcher/src/main.rs" || exit 1
    test "$(git hash-object rust-toolchain.toml)" = "3caff2a7c8054117b0c69401d38fbb47ba2241a2" && echo "Verified 3caff2a7c8054117b0c69401d38fbb47ba2241a2 rust-toolchain.toml" || exit 1
    test "$(git hash-object crates/launcher/build.rs)" = "a2aedfb051d769a7ef6a70f4051cc4d4e4acdcc2" && echo "Verified a2aedfb051d769a7ef6a70f4051cc4d4e4acdcc2 crates/launcher/build.rs" || exit 1
  snapshot="$PWD"
  lab="$PWD/.lab"
  (
    cd "$snapshot"
    rustup toolchain install 1.97.1 --profile minimal --component rustfmt,clippy --no-self-update
    rustc --version --verbose
    rustc --version | grep -q '^rustc 1\.97\.1 '
    target=$(rustc -vV | sed -n 's/^host: //p')
    case "$target" in
      x86_64-pc-windows-msvc|x86_64-unknown-linux-gnu) ;;
      *) echo "Unexpected platform"; exit 1;;
    esac
    tool=$(rustup which rustc)
    if [[ "$RUNNER_OS" == Windows ]]; then
      tool=$(cygpath -u "$tool")
      export CARGO_HOME="$(cygpath -w "$lab/cargo-home")"
    else
      export CARGO_HOME="$lab/cargo-home"
    fi
    dirname "$tool" > "$lab/bin-dir"
    cargo fetch --locked --target "$target" --quiet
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
