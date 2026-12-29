#!/usr/bin/env bash
set -euo pipefail
snapshot="$PWD"
printf '%s\n' "$snapshot" > .lab/snapshot-dir
echo "Launcher-only verification on the lab checkout (source matches upstream 06c3e43de674e42049998bb252212d0adbaf863e)"
    test "$(git hash-object package-lock.json)" = "ed8520c191c29f298ed8081a1c0053cc4ba31741" && echo "Verified ed8520c191c29f298ed8081a1c0053cc4ba31741 package-lock.json" || exit 1
    test "$(git hash-object scripts/apply-dependency-patches.mjs)" = "f6517a2e1f1f930ec475f3236ec0211b0bb345d8" && echo "Verified f6517a2e1f1f930ec475f3236ec0211b0bb345d8 scripts/apply-dependency-patches.mjs" || exit 1
    test "$(git hash-object rust-toolchain.toml)" = "3caff2a7c8054117b0c69401d38fbb47ba2241a2" && echo "Verified 3caff2a7c8054117b0c69401d38fbb47ba2241a2 rust-toolchain.toml" || exit 1
    test "$(git hash-object Cargo.lock)" = "e1167f4dacb5b809a8d9b8a6e9cd5138bb586cb6" && echo "Verified e1167f4dacb5b809a8d9b8a6e9cd5138bb586cb6 Cargo.lock" || exit 1
    test "$(git hash-object Cargo.toml)" = "87d6a50af9a0d97f79974a84a60b164b7eb196cb" && echo "Verified 87d6a50af9a0d97f79974a84a60b164b7eb196cb Cargo.toml" || exit 1
    test "$(git hash-object crates/launcher/Cargo.toml)" = "e260d13570efea5837a49daffad2cd213ef8bce2" && echo "Verified e260d13570efea5837a49daffad2cd213ef8bce2 crates/launcher/Cargo.toml" || exit 1
    test "$(git hash-object crates/launcher/build.rs)" = "a2aedfb051d769a7ef6a70f4051cc4d4e4acdcc2" && echo "Verified a2aedfb051d769a7ef6a70f4051cc4d4e4acdcc2 crates/launcher/build.rs" || exit 1
    test "$(git hash-object crates/launcher/src/main.rs)" = "6040f53a815e396716235755ca1a69c5534fc910" && echo "Verified 6040f53a815e396716235755ca1a69c5534fc910 crates/launcher/src/main.rs" || exit 1
    test "$(git hash-object crates/launcher/src/launch_preferences.rs)" = "f97add64529509af02c66d5d1eaffa08897e3cb4" && echo "Verified f97add64529509af02c66d5d1eaffa08897e3cb4 crates/launcher/src/launch_preferences.rs" || exit 1
    test "$(git hash-object crates/launcher/src/cli_help.rs)" = "8a20bd98e0e60ca05a13b2122e5a13fc9f6dff47" && echo "Verified 8a20bd98e0e60ca05a13b2122e5a13fc9f6dff47 crates/launcher/src/cli_help.rs" || exit 1
    test "$(git hash-object docs/operations/codexhost-console.md)" = "392a23cb2c9fa7dc8877b91e56072e24fb1733c2" && echo "Verified 392a23cb2c9fa7dc8877b91e56072e24fb1733c2 docs/operations/codexhost-console.md" || exit 1
    test "$(git hash-object crates/launcher/src/runtime_instance.rs)" = "4c0d82e6cf865134eedae5fc2cdb66cf507d007b" && echo "Verified 4c0d82e6cf865134eedae5fc2cdb66cf507d007b crates/launcher/src/runtime_instance.rs" || exit 1
    test "$(git hash-object crates/launcher/src/desktop_attachment.rs)" = "17ef39c1a7735985ed3440effa2e175ad205bcc1" && echo "Verified 17ef39c1a7735985ed3440effa2e175ad205bcc1 crates/launcher/src/desktop_attachment.rs" || exit 1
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
