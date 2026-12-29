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
p=packages/web-server/src/ch-harness-catalog.ts; t=packages/web-server/test/ch-harness-catalog.test.ts
web=packages/web-server
node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime
mkdir -p "$web/.lab"
cp "$lab/catalog-burst.mjs" "$web/.lab/"
node "$lab/retire-probe.mjs" s9wh s9wht
node node_modules/prettier/bin/prettier.cjs --write "$p" "$t"
test "$(git hash-object "$p")" = "75d0eb71f99db89b10230152397f3c4b7e5977ac"
test "$(git hash-object "$t")" = "3868ef7908ba63121a484473598642fd54e26469"
cd "$web"
node --import tsx .lab/catalog-burst.mjs
node --import tsx --test --test-concurrency=1 test/ch-harness-catalog.test.ts test/ch-catalog-updates.test.ts test/model-catalog-refresh.test.ts
