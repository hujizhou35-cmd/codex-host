import {registerHooks} from 'node:module';
import {readFileSync,realpathSync} from 'node:fs';
import {relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {transformSync,version} from 'esbuild';
const root=realpathSync(process.cwd());
if(version!=='0.28.1')throw Error('transpiler lock');
registerHooks({load(url,context,next) {
  if(!url.startsWith('file:')||!/\.(?:ts|tsx)$/.test(url))return next(url,context);
  const p=realpathSync(fileURLToPath(url));
  const rel=relative(root,p);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw Error('unexpected source path');
  const source=readFileSync(p,'utf8');
  const output=transformSync(source,{loader:p.endsWith('tsx')?'tsx':'ts',target:'node22',format:'esm',sourcefile:rel,jsx:'automatic'});
  return {source:output.code,format:'module',shortCircuit:true};
}});
