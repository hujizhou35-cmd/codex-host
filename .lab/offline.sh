#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$(mktemp -d)"
cp .lab/*.{mjs,ts,sh} "$lab/"
cd "$(cat .lab/snapshot-dir)"

mkdir -p .lab

test -z "$(ip route show default)"
node .lab/survey.mjs > "$HOME/scan.txt"
grep -E '^(SURVEY|OS_HIT|FOCUS|AREA) ' "$HOME/scan.txt"
grep '^HITS ' "$HOME/scan.txt" | grep -E '/(launcher|host-runtime/src/.*(usage|harness|thread|history)|ch-[^/]*catalog|session-list|.*(launcher|lifecycle|recovery|desktop|process|shutdown|read-jsonl|turns-list|history-file|memory|resume|watchdog|activation|refresh|poller|stale|media-loader|image-cache|retry|reconnect|websocket)\.)' | cut -c1-650
printf 'STATIC_SOURCE %s\n' "$(git rev-parse FETCH_HEAD)"
