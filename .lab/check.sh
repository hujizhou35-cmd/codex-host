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
    test "$(git hash-object crates/platform/src/process.rs)" = "5480dcbe7e4e1a2283158397edbf0a9fb65d6f94" && echo "Verified 5480dcbe7e4e1a2283158397edbf0a9fb65d6f94 crates/platform/src/process.rs" || exit 1
    test "$(git hash-object crates/platform/src/windows_process.rs)" = "6d4084022583e33db0661845cdea408318db5a29" && echo "Verified 6d4084022583e33db0661845cdea408318db5a29 crates/platform/src/windows_process.rs" || exit 1
    test "$(git hash-object crates/platform/src/windows_desktop.rs)" = "e4294e13c12df3e49f0b966cb71798438aed0b35" && echo "Verified e4294e13c12df3e49f0b966cb71798438aed0b35 crates/platform/src/windows_desktop.rs" || exit 1
    test "$(git hash-object crates/platform/Cargo.toml)" = "a572cb3d04cb7e6e88e8ac30d1cf195bd8b9b8ee" && echo "Verified a572cb3d04cb7e6e88e8ac30d1cf195bd8b9b8ee crates/platform/Cargo.toml" || exit 1
    test "$(git hash-object crates/platform/src/lib.rs)" = "e51e16a0e93d2e4e7fec0476ed374d2de722b188" && echo "Verified e51e16a0e93d2e4e7fec0476ed374d2de722b188 crates/platform/src/lib.rs" || exit 1
    test "$(git hash-object crates/platform/src/process_store_desktop.rs)" = "1ee8b68e4a121ad584212ed728526cde80219f62" && echo "Verified 1ee8b68e4a121ad584212ed728526cde80219f62 crates/platform/src/process_store_desktop.rs" || exit 1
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
