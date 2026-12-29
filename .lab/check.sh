#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree 3db69b6bd40e80a2542f13352912eea88f0f2b8f"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/hujizhou35-cmd/codex-host.git 3db69b6bd40e80a2542f13352912eea88f0f2b8f
  test "$(git rev-parse FETCH_HEAD)" = "3db69b6bd40e80a2542f13352912eea88f0f2b8f"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object crates/launcher/src/main.rs)" = "06c098469abb7c924acde37ebbf2843a90ab7b01" && echo "Verified 06c098469abb7c924acde37ebbf2843a90ab7b01 crates/launcher/src/main.rs" || exit 1
    test "$(git hash-object crates/launcher/src/launch_preferences.rs)" = "47bc06a6c484f3d7c9d9dd98ccf3e9c6285c2b17" && echo "Verified 47bc06a6c484f3d7c9d9dd98ccf3e9c6285c2b17 crates/launcher/src/launch_preferences.rs" || exit 1
    test "$(git hash-object crates/launcher/src/cli_help.rs)" = "4f7008171569c226a2869edb1491cf53c4aa8387" && echo "Verified 4f7008171569c226a2869edb1491cf53c4aa8387 crates/launcher/src/cli_help.rs" || exit 1
    test "$(git hash-object docs/operations/codexhost-console.md)" = "b0c93857d15e21f59d252614fb0a281b73c9296e" && echo "Verified b0c93857d15e21f59d252614fb0a281b73c9296e docs/operations/codexhost-console.md" || exit 1
    test "$(git hash-object crates/launcher/src/host_service.rs)" = "45fc55cab56b082b3e48c7817fc66988ccfada1c" && echo "Verified 45fc55cab56b082b3e48c7817fc66988ccfada1c crates/launcher/src/host_service.rs" || exit 1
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
