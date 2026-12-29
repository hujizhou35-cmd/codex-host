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
node node_modules/typescript/bin/tsc -b packages/shared-contracts
cat > apps/web-ui/notes-tsconfig.json <<'CONFIG'
{"extends":"./tsconfig.base.json","compilerOptions":{"types":["node","react","react-dom","vite/client"],"resolveJsonModule":true},"files":["./packages/client/ui-codexhost/src/client/index.ts","./packages/client/ui-codexhost/src/client/../css-modules.d.ts"]}
CONFIG
check_types() {
  if node --max-old-space-size=4660 node_modules/typescript/bin/tsc --pretty false -p apps/web-ui/notes-tsconfig.json > "$HOME/$1.types" 2>&1; then echo "UI_TYPES $1 ok"; else
    echo "UI_TYPES $1 failures in dependency graph"
    grep -c 'error TS' "$HOME/$1.types" || true
    head -3 "$HOME/$1.types"
    grep -E 'ui-codexhost/src/client/(project-notes|ProjectNotesDialog|api.ts|index.ts)' "$HOME/$1.types" | head -20 || true
    return 1
  fi
}
check_types baseline || echo 'BASELINE_TYPE_ERRORS'
w=packages/web-server
node "$lab/notes-wire.mjs" zs7Main zs7Session s8remote s9groups
cp "$lab/project-notes.ts" "$w/src/"
cp "$lab/project-notes.test.ts" "$w/test/"
files=(packages/web-server/src/main.ts packages/web-server/src/ch-sessions.ts packages/web-server/src/remote-sessions.ts packages/web-server/src/groups.ts packages/web-server/src/project-notes.ts packages/web-server/test/project-notes.test.ts)
node "$lab/notes-cases.mjs"
git add -N -- "$w/src/project-notes.ts" "$w/test/project-notes.test.ts"
node node_modules/prettier/bin/prettier.cjs --write "${files[@]}"
echo BLOBS80S
git hash-object "${files[@]}"
git diff --no-color -U1 -- "${files[@]}"
echo ENDDIFF80S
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
step build node node_modules/typescript/bin/tsc -b packages/harness-discovery packages/host-runtime packages/web-server
step lint node node_modules/eslint/bin/eslint.js "$w/src/project-notes.ts" "$w/src/main.ts" "$w/src/ch-sessions.ts" "$w/src/remote-sessions.ts" "$w/src/groups.ts"
step size node tools/check-file-size.mjs
step fmt node node_modules/prettier/bin/prettier.cjs --check "${files[@]}"
cd "$w"
step notes node --import tsx --test --test-concurrency=1 test/project-notes.test.ts
step synthetic node --import tsx --test --test-concurrency=1 test/lab-notes.test.ts
step membership node --import tsx --test --test-concurrency=1 test/workspace-pinned-projects.test.ts test/workspace-project-sections.test.ts test/ch-projectless.test.ts 
step http node --import tsx --test --test-concurrency=1 test/lab-http-notes.test.ts
step group node --import tsx --test --test-concurrency=1 test/ch-groups.test.ts
step sqlite node --import tsx --test --test-concurrency=1 test/lab-note-files.test.ts
cd ../..
if [[ "$bad" -ne 0 ]]; then echo "NOTES_CHECKS_FAILED"; fi

u=apps/web-ui/packages/client/ui-codexhost/src/client
files=(apps/web-ui/packages/client/ui-codexhost/src/client/index.ts apps/web-ui/packages/client/ui-codexhost/src/client/api.ts apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json docs/product/standalone-web.md apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css)
node node_modules/typescript/bin/tsc -b packages/shared-contracts
node "$lab/project-ui.mjs" zs6UIndex s7api zs7en zs7zh zs9wd
cp "$lab/project-notes.tsx" "$lab/ProjectNotesDialog.tsx" "$lab/ProjectNotesDialog.module.css" "$u/"
git add -N -- apps/web-ui/packages/client/ui-codexhost/src/client/project-notes.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.tsx apps/web-ui/packages/client/ui-codexhost/src/client/ProjectNotesDialog.module.css
node node_modules/prettier/bin/prettier.cjs --write "$u"/{project-notes.tsx,ProjectNotesDialog.tsx,ProjectNotesDialog.module.css,api.ts,index.ts}
echo BLOBS80U
git hash-object "${files[@]}"
git diff --no-color -U1 -- "${files[@]}"
echo ENDDIFF80U
git diff --check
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

check_diff() {
 node --input-type=module <<'DIAG'
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const get=k=>fs.readFileSync(process.env.HOME+"/"+k+".types","utf8");
const paths=["index.ts","api.ts"].map(file=>"apps/web-ui/packages/client/ui-codexhost/src/client/"+file);
let original=get("baseline"),revised=get("revised");
for (const path of paths) {
 const before=execFileSync("git",["show",":"+path],{encoding:'utf8'}).split('\n');
 const after=fs.readFileSync(path,'utf8').split('\n');
 const start=path.endsWith("api.ts")?178:159;
 const end=path.endsWith("api.ts")?178:1919;
 original=original.split('\n').map(l=>{
   if(!l.startsWith(path+"("))return l;
   const m=l.slice(path.length).match(/^\((\d+),(\d+)\)/);assert.ok(m);
   const n=Number(m[1]);
   const translated=n<start?n:n>=end?n+(after.length-before.length):n+1;
   assert.equal(before[n-1],after[translated-1],"Diagnostic must be on unchanged source: "+l);
   return path+"("+translated+","+m[2]+")"+l.slice(path.length+m[0].length);
 }).join('\n')
}
const issues=t=>t.split('\n').filter(l=>l.includes("error TS"));
console.log('EXTRA_DIAGNOSTICS original/revised/counts',issues(original).length,issues(revised).length);
const errors=issues(revised).filter(l=>/\/(project-notes\.tsx|ProjectNotesDialog\.tsx)\(/.test(l));
console.log('NEW_SOURCE_ERRORS',errors.map(l=>l.slice(0,200)).slice(0,20));
assert.equal(errors.length,0);
if(original!==revised){
 const shifted=new Set(original.split('\n'));
 console.log("DIFFERING",revised.split('\n').filter(l=>!shifted.has(l)).slice(0,15));
 throw Error('Type diagnostics differ, investigate');
}
console.log('MATCHED_ALL_DIAGNOSTICS',original.split("\n").length-1);
DIAG
}
check_types revised || echo 'REVISED_TYPE_ERRORS'
step diagnostic-parity check_diff
step distribution npm run build:web:ui
exit "$bad"
