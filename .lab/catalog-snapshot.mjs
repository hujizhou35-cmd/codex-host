import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "x81wh": [
    "packages/web-server/src/ch-harness-catalog.ts",
    [
      [
        "    const groups = values.flatMap(({ id, name, inspection }) =>",
        "    // A replacement may have finished while this batch was waiting on an\n    // older inspection or another Harness. Reuse only the current global result.\n    for (const value of values) {\n      const current = this.resolvedInspections.get(JSON.stringify([value.id, undefined]));\n      if (current) value.inspection = current;\n    }\n    const groups = values.flatMap(({ id, name, inspection }) =>"
      ]
    ]
  ],
  "x81wt": [
    "packages/web-server/test/ch-harness-catalog.test.ts",
    [
      [
        "it(\"ignores a Codex inspection invalidated before its timeout\", async (t) => {",
        "it(\"uses an already resolved replacement when an older model read finishes last\", async (t) => {\n  const { host, catalog, invalidate } = fixture();\n  t.after(() => catalog.close());\n  nativeCodex(host);\n  const request = host.request.bind(host);\n  const started = Promise.withResolvers<void>();\n  const stale = Promise.withResolvers<HarnessInspection>();\n  let calls = 0;\n  host.request = async <T>(method: string, params: Record<string, unknown>): Promise<T> => {\n    if (method === \"codexhost/harness/inspect\" && params.harnessId === \"codex\" && ++calls === 1) {\n      started.resolve();\n      return stale.promise as Promise<T>;\n    }\n    return request<T>(method, params);\n  };\n  const first = catalog.models();\n  await started.promise;\n  invalidate(\"codex\");\n  const current = await catalog.models();\n  stale.resolve(failed);\n  assert.deepEqual(current.routableProviders, [\"codex\", \"fake\"]);\n  assert.deepEqual(await first, current);\n  assert.equal(calls, 2);\n});\n\nit(\"ignores a Codex inspection invalidated before its timeout\", async (t) => {"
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
