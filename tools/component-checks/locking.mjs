// Check the stock lock publication primitive with a synthetic file.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createLockFile} from './lock-file.mts';

assert.ok(process.permission && !process.permission.has('child') && !process.permission.has('worker'));
const home=process.env.HOME;
assert.ok(home && process.cwd()===home);
assert.match(process.version,/^v(?:22\.22\.0|24\.24\.0)$/);
const proof={node:process.version,platform:process.platform,attempts:0,published:0,collisions:0,kept:0};
const out=path.join(home,'io');
const sample='synthetic-lock';
try {
  await fs.mkdir(out);
  for(let i=0;i<12;++i){
    proof.attempts++;
    const file=path.join(out,'case-'+i),content=sample+'-'+i;
    await createLockFile(file,content);
    assert.equal(await fs.readFile(file,'utf8'),content);
    proof.published++;
    await assert.rejects(createLockFile(file,'conflict'),{code:'EEXIST'});
    proof.collisions++;
    const st=await fs.stat(file);
    assert.ok(st.isFile() && st.nlink===1);
    assert.equal(await fs.readFile(file,'utf8'),content);
    proof.kept++;
  }
  assert.equal((await fs.readdir(out)).length,12);
  proof.ok=true;
} catch(error) {
  proof.ok=false;
  proof.code=/^[A-Z_]{1,45}$/.test(error.code)?error.code:'other';
  proof.permission=['FileSystemRead','FileSystemWrite','ChildProcess','WorkerThreads','FileSystem'].includes(error.permission)?error.permission:'unspecified';
  proof.op=String(error.stack||'').match(/\b(?:link|open|stat|mkdir|writeFile|rm|readFile|realpath|sync)\b/g)?.slice(0,4);
  process.exitCode=1;
}
console.log('LOCK_RECEIPT',JSON.stringify(proof));
