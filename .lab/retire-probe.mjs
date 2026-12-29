import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "s9wh": [
    "packages/web-server/src/ch-harness-catalog.ts",
    [
      [
        "    if (!this.timedOutInspections.has(pending)) {",
        "    // An invalidation during the wait already retired this inspection. Do not\n    // attach a late result to the new generation, even if it has no entry yet.\n    if (this.inspections.get(key) === pending && !this.timedOutInspections.has(pending)) {"
      ]
    ]
  ],
  "s9wht": [
    "packages/web-server/test/ch-harness-catalog.test.ts",
    [
      [
        "ning the stale failure.\n  const recovered = await catalog.models();\n  assert.equal(codexCalls, 2);\n  assert.deepEqual(recovered.routableProviders, [\"codex\"]);\n  assert.deepEqual(recovered.failures, []);\n});\n",
        "ning the stale failure.\n  const recovered = await catalog.models();\n  assert.equal(codexCalls, 2);\n  assert.deepEqual(recovered.routableProviders, [\"codex\"]);\n  assert.deepEqual(recovered.failures, []);\n});\n\nit(\"ignores a Codex inspection invalidated before its timeout\", async (t) => {\n  const { host, catalog, emitted, invalidate } = fixture(30);\n  t.after(() => catalog.close());\n  nativeCodex(host);\n  const request = host.request.bind(host);\n  const started = Promise.withResolvers<void>();\n  const stale = Promise.withResolvers<HarnessInspection>();\n  let calls = 0;\n  host.request = async <T>(method: string, params: Record<string, unknown>): Promise<T> => {\n    if (method === \"codexhost/harness/inspect\" && params.harnessId === \"codex\" && ++calls === 1) {\n      started.resolve();\n      return stale.promise as Promise<T>;\n    }\n    return request<T>(method, params);\n  };\n  const first = catalog.models();\n  await started.promise;\n  invalidate(\"codex\");\n  assert.deepEqual((await first).routableProviders, [\"fake\"]);\n  stale.reject(new RpcError(\"host/rejected\", \"Obsolete inspection\"));\n  await new Promise<void>((resolve) => setImmediate(resolve));\n  const next = await catalog.models();\n  assert.deepEqual(next.routableProviders, [\"codex\", \"fake\"]);\n  assert.deepEqual(next.failures, []);\n  assert.equal(calls, 2);\n  assert.deepEqual(emitted, [\"codexhost/harness-inspection-changed\"]);\n});\n"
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
