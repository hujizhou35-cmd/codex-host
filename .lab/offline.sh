#!/usr/bin/env bash
set -euo pipefail
export CODEX_HOME="$HOME/.codex" CODEXHOST_DATA_DIR="$HOME/.codexhost" CI=true
mkdir -p "$CODEX_HOME" "$CODEXHOST_DATA_DIR"
node -v
export NO_COLOR=1
lab="$(mktemp -d)"
cp .lab/*.{mjs,ts,sh,tsx,css} "$lab/"
cd "$(cat .lab/snapshot-dir)"

mkdir -p .lab

test -z "$(ip route show default)"

u=apps/web-ui/packages/client/ui-codexhost/src/client
files=(apps/web-ui/packages/client/ui-codexhost/src/client/index.ts apps/web-ui/packages/client/ui-codexhost/src/client/api.ts apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json docs/product/standalone-web.md apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css)
node node_modules/typescript/bin/tsc -b packages/shared-contracts
cat > .lab/notes-tsconfig.json <<'CONFIG'
{"extends":"../apps/web-ui/tsconfig.base.json","compilerOptions":{"types":["node","react","react-dom","vite/client"],"resolveJsonModule":true},"files":["../apps/web-ui/packages/client/ui-codexhost/src/client/index.ts","../apps/web-ui/packages/client/ui-codexhost/src/client/../css-modules.d.ts"]}
CONFIG
check_types() {
  if node --max-old-space-size=4660 node_modules/typescript/bin/tsc --pretty false -p .lab/notes-tsconfig.json > "$HOME/$1.types" 2>&1; then echo "UI_TYPES $1 ok"; else
    echo "UI_TYPES $1 failures in dependency graph"
    grep -c 'error TS' "$HOME/$1.types" || true
    head -3 "$HOME/$1.types"
    grep -E 'ui-codexhost/src/client/(project-notes|ProjectNotesDialog|api.ts|index.ts)' "$HOME/$1.types" | head -20 || true
    return 1
  fi
}
check_types baseline || echo 'BASELINE_TYPE_ERRORS'
node "$lab/project-ui.mjs" zs6UIndex s7api zs7en zs7zh zs9wd
cp "$lab/project-notes.tsx" "$lab/ProjectNotesDialog.tsx" "$lab/ProjectNotesDialog.module.css" "$u/"
git add -N -- apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css
node node_modules/prettier/bin/prettier.cjs --write "$u"/{project-notes.tsx,ProjectNotesDialog.tsx,ProjectNotesDialog.module.css,api.ts,index.ts}
echo BLOBS71
git hash-object "${files[@]}"
git diff --no-color -U1 -- "${files[@]}"
echo ENDDIFF71
git diff --check
bad=0
step() {
  local name="$1"; shift
  echo "::group::$name"
  local status=0
  "$@" || status=$?
  echo "STEP $name $status"
  echo "::endgroup::"
  if [[ "$status" != 0 ]]; then bad=1; fi
}
step fmt node node_modules/prettier/bin/prettier.cjs --check "${files[@]}"
step source node node_modules/eslint/bin/eslint.js "$u"/{project-notes.tsx,ProjectNotesDialog.tsx,api.ts,index.ts}
step i18n npm run check:i18n
step style node tools/check-ui-style.mjs
step size node tools/check-file-size.mjs
step bounds node tools/check-boundaries.mjs
step types check_types revised
diff -u "$HOME/baseline.types" "$HOME/revised.types" | grep -E '^[-+][^-+]' | head -30 || true
step demo node .lab/project-demo.mjs
exit "$bad"
