#!/usr/bin/env bash
set -euo pipefail
  echo "Fetch pinned tree b312f51da7c1771780c75e4df5a77185377fc639"
  export GIT_TERMINAL_PROMPT=0
  git -c credential.helper= -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=45 fetch --quiet --no-tags --depth=1 https://github.com/BytePioneer-AI/codex-host.git b312f51da7c1771780c75e4df5a77185377fc639
  test "$(git rev-parse FETCH_HEAD)" = "b312f51da7c1771780c75e4df5a77185377fc639"
  git diff --exit-code HEAD FETCH_HEAD -- package-lock.json ':(glob)**/package.json' package.json .node-version scripts/apply-dependency-patches.mjs patches/
  git config core.longpaths true
  git restore --source=FETCH_HEAD --staged --worktree -- . ':(exclude).lab' ':(exclude).github'
  git diff --cached --exit-code FETCH_HEAD -- . ':(exclude).lab' ':(exclude).github'
  echo "Verified upstream tree except lab files and workflow metadata. Locked dependencies installed on checkout."
  printf '%s\n' "$PWD" > .lab/snapshot-dir
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object crates/launcher/src/main.rs)" = "6040f53a815e396716235755ca1a69c5534fc910" && echo "Verified 6040f53a815e396716235755ca1a69c5534fc910 crates/launcher/src/main.rs" || exit 1
    test "$(git hash-object crates/launcher/src/cli_help.rs)" = "8a20bd98e0e60ca05a13b2122e5a13fc9f6dff47" && echo "Verified 8a20bd98e0e60ca05a13b2122e5a13fc9f6dff47 crates/launcher/src/cli_help.rs" || exit 1
    test "$(git hash-object crates/launcher/src/launch_preferences.rs)" = "f97add64529509af02c66d5d1eaffa08897e3cb4" && echo "Verified f97add64529509af02c66d5d1eaffa08897e3cb4 crates/launcher/src/launch_preferences.rs" || exit 1
    test "$(git hash-object docs/operations/codexhost-console.md)" = "392a23cb2c9fa7dc8877b91e56072e24fb1733c2" && echo "Verified 392a23cb2c9fa7dc8877b91e56072e24fb1733c2 docs/operations/codexhost-console.md" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue.ts)" = "c222e84b2e9f327e9ca10d900e9d7022d06a5371" && echo "Verified c222e84b2e9f327e9ca10d900e9d7022d06a5371 packages/host-runtime/src/external-thread-queue.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-thread-queue-store.ts)" = "03c086b3d41b1d2a467b19a42e4cf669795e37f1" && echo "Verified 03c086b3d41b1d2a467b19a42e4cf669795e37f1 packages/host-runtime/src/external-thread-queue-store.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/external-turn-steering.ts)" = "6b97d23512f35f1701d7fba7b0be1fd90618b537" && echo "Verified 6b97d23512f35f1701d7fba7b0be1fd90618b537 packages/host-runtime/src/external-turn-steering.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/app-server-host.ts)" = "e94e57f57cc111990f4fa2a3e60082f2dd456dc8" && echo "Verified e94e57f57cc111990f4fa2a3e60082f2dd456dc8 packages/host-runtime/src/app-server-host.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue-persistence.test.ts)" = "84136875a2af62b9fda56f6c085c4e665be62793" && echo "Verified 84136875a2af62b9fda56f6c085c4e665be62793 packages/host-runtime/test/external-thread-queue-persistence.test.ts" || exit 1
    test "$(git hash-object docs/architecture/external-thread-queue.md)" = "8d96cc86ad593ea074ffa3ebccc014b6280481e1" && echo "Verified 8d96cc86ad593ea074ffa3ebccc014b6280481e1 docs/architecture/external-thread-queue.md" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-turn-steering.test.ts)" = "32062206f3a59f6f5d2f366fc6db3372ff6b2569" && echo "Verified 32062206f3a59f6f5d2f366fc6db3372ff6b2569 packages/host-runtime/test/external-turn-steering.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/external-thread-queue.test.ts)" = "72ca29421e1ce2183747f395ae67ba923aa4fa99" && echo "Verified 72ca29421e1ce2183747f395ae67ba923aa4fa99 packages/host-runtime/test/external-thread-queue.test.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/thread-handoff.ts)" = "c9efa8ba62331749624b4f991a28b9066ccf39e8" && echo "Verified c9efa8ba62331749624b4f991a28b9066ccf39e8 packages/host-runtime/src/thread-handoff.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/thread-handoff.test.ts)" = "611f7166c3b11cae155b81b465bcf4f792a2beca" && echo "Verified 611f7166c3b11cae155b81b465bcf4f792a2beca packages/host-runtime/test/thread-handoff.test.ts" || exit 1
    test "$(git hash-object docs/architecture/cross-harness-handoff.md)" = "dafafcd6fd4dad615ad0e345b60f078e2f5c5931" && echo "Verified dafafcd6fd4dad615ad0e345b60f078e2f5c5931 docs/architecture/cross-harness-handoff.md" || exit 1
    test "$(git hash-object packages/host-runtime/src/account/codex-auth.ts)" = "6a34b31e54b7d36e2198f66af5805fd9d22dfb05" && echo "Verified 6a34b31e54b7d36e2198f66af5805fd9d22dfb05 packages/host-runtime/src/account/codex-auth.ts" || exit 1
    test "$(git hash-object packages/host-runtime/src/account/codex-auth-verification.ts)" = "30a4dc5970dfc78b2637d4e66b8c5aaef0ef2dbb" && echo "Verified 30a4dc5970dfc78b2637d4e66b8c5aaef0ef2dbb packages/host-runtime/src/account/codex-auth-verification.ts" || exit 1
    test "$(git hash-object packages/host-runtime/test/codex-auth.test.ts)" = "9f99674217f1e677e6d43314ea4e39cc592f7579" && echo "Verified 9f99674217f1e677e6d43314ea4e39cc592f7579 packages/host-runtime/test/codex-auth.test.ts" || exit 1
    test "$(git hash-object rust-toolchain.toml)" = "3caff2a7c8054117b0c69401d38fbb47ba2241a2" && echo "Verified 3caff2a7c8054117b0c69401d38fbb47ba2241a2 rust-toolchain.toml" || exit 1
    test "$(git hash-object Cargo.lock)" = "e1167f4dacb5b809a8d9b8a6e9cd5138bb586cb6" && echo "Verified e1167f4dacb5b809a8d9b8a6e9cd5138bb586cb6 Cargo.lock" || exit 1
    test "$(git hash-object Cargo.toml)" = "87d6a50af9a0d97f79974a84a60b164b7eb196cb" && echo "Verified 87d6a50af9a0d97f79974a84a60b164b7eb196cb Cargo.toml" || exit 1
    test "$(git hash-object crates/launcher/Cargo.toml)" = "e260d13570efea5837a49daffad2cd213ef8bce2" && echo "Verified e260d13570efea5837a49daffad2cd213ef8bce2 crates/launcher/Cargo.toml" || exit 1
    test "$(git hash-object crates/launcher/build.rs)" = "a2aedfb051d769a7ef6a70f4051cc4d4e4acdcc2" && echo "Verified a2aedfb051d769a7ef6a70f4051cc4d4e4acdcc2 crates/launcher/build.rs" || exit 1
    test "$(git hash-object crates/launcher/src/runtime_instance.rs)" = "4c0d82e6cf865134eedae5fc2cdb66cf507d007b" && echo "Verified 4c0d82e6cf865134eedae5fc2cdb66cf507d007b crates/launcher/src/runtime_instance.rs" || exit 1
    test "$(git hash-object crates/launcher/src/desktop_attachment.rs)" = "17ef39c1a7735985ed3440effa2e175ad205bcc1" && echo "Verified 17ef39c1a7735985ed3440effa2e175ad205bcc1 crates/launcher/src/desktop_attachment.rs" || exit 1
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
