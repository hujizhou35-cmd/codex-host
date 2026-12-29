import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "bg": [
    "packages/web-server/test/background-service.test.ts",
    [
      [
        "  const reservation = createServer();\n  reservation.listen(0, \"127.0.0.1\");\n  await once(reservation, \"listening\");\n  const port = (reservation.address() as { port: number }).port;\n  await new Promise<void>((done) => reservation.close(() => done()));\n  saveServiceOptions(data, { port: String(port) });",
        "  // Let the background listener select its own port. A released reservation can be reused\n  // by another test before the child binds. Explicit port conflicts are covered below."
      ],
      [
        "  assert.equal(new URL(url).hostname, \"127.0.0.1\");",
        "  assert.equal(new URL(url).hostname, \"127.0.0.1\");\n  assert.ok(Number(new URL(url).port) > 0);"
      ]
    ]
  ]
};
for(const choice of process.argv.slice(2)){
  const reset=choice.startsWith("-");
  const k=reset?choice.slice(1):choice;
  const [path,ops]=changes[k];
  const base=execFileSync("git",["show",":"+path],{encoding:"utf8"}).replaceAll("\r\n","\n");
  let s=base;
  for(const [a,b] of ops){
    if(s.split(a).length!==2)throw Error("Unmatched precondition "+k);
    s=s.replace(a,()=>b);
  }
  if(readFileSync(path,"utf8").replaceAll("\r\n","\n")!==(reset?s:base))throw Error("Checkout is unexpected "+path);
  writeFileSync(path,reset?base:s);
}
