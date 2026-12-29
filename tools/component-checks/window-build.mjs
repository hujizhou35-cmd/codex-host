import {build,version} from 'esbuild';
import assert from 'node:assert/strict';
assert.equal(version,'0.28.1');
await build({entryPoints:['window-check.jsx'],bundle:true,format:'iife',platform:'browser',target:'chrome120',outfile:'check-rows.js',
  define:{'process.env.NODE_ENV':'"production"'},jsx:'automatic',loader:{'.css':'local-css','.svg':'dataurl','.png':'dataurl','.woff':'dataurl','.woff2':'dataurl','.ttf':'dataurl','.jpg':'dataurl','.webp':'dataurl'}});
