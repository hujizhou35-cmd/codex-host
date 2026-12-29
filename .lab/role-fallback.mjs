import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "prh": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "        if (preferred) {\n          const adapter = this.#externalAdapters.get(preferred);\n          const inspection = await adapter?.inspect({ purpose: \"availability\" }).catch(() => null);\n          if (inspection?.status === \"ready\" && this.#externalAdapters.get(preferred) === adapter)\n            return preferred;\n        }\n        const adapters = [...this.#externalAdapters.values()];\n        const inspections = await Promise.all(\n          adapters.map((adapter) => adapter.inspect({ purpose: \"availability\" }).catch(() => null)),\n        );\n        return adapters.find(\n          (adapter, index) =>\n            inspections[index]?.status === \"ready\" &&\n            this.#externalAdapters.get(adapter.harnessId as ExternalHarnessId) === adapter,\n        )?.harnessId;",
        "        const ready = async (adapter: HarnessAdapter) => {\n          try {\n            return (await adapter.inspect({ purpose: \"availability\" })).status === \"ready\";\n          } catch {\n            return false;\n          }\n        };\n        const first = preferred ? this.#externalAdapters.get(preferred) : undefined;\n        if (preferred && first && (await ready(first)) && this.#externalAdapters.get(preferred) === first)\n          return preferred;\n\n        // Keep parallel discovery and registration order. A lower-priority adapter\n        // must not hold the Role seed lock after a usable one has been found.\n        const candidates = [...this.#externalAdapters.entries()]\n          .filter(([, adapter]) => adapter !== first)\n          .map(([id, adapter]) => ({ id, adapter, available: ready(adapter) }));\n        for (const { id, adapter, available } of candidates) {\n          if ((await available) && this.#externalAdapters.get(id) === adapter) return id;\n        }\n        return undefined;"
      ]
    ]
  ],
  "prht": [
    "packages/host-runtime/test/app-server-host.roles.test.ts",
    [
      [
        "import { expect, it, vi } from \"vitest\";",
        "import { FakeHarnessAdapter } from \"@codexhost/harness-adapter/testing\";\nimport { expect, it, vi } from \"vitest\";"
      ],
      [
        "it(\"seeds default Roles with the preferred lastHarness when available, falling back to the first ready adapter\", async () => {",
        "it(\"seeds Roles once the first ready fallback is known without probing the preference twice\", async () => {\n  const preferred = new FakeHarnessAdapter(harnessIdSchema.parse(\"pi\"));\n  const fallback = new FakeHarnessAdapter(harnessIdSchema.parse(\"antigravity\"));\n  const slow = new FakeHarnessAdapter(harnessIdSchema.parse(\"claude-code\"));\n  const release = Promise.withResolvers<void>();\n  const inspect = vi.spyOn(preferred, \"inspect\").mockResolvedValue({\n    status: \"notInstalled\",\n    error: { code: \"notInstalled\", message: \"Not installed\", retryable: false },\n  });\n  const original = slow.inspect.bind(slow);\n  vi.spyOn(slow, \"inspect\").mockImplementation(async (input) => {\n    await release.promise;\n    return original(input);\n  });\n  const fixture = createFixture({\n    externalAdapters: new Map([\n      [\"pi\", preferred],\n      [\"antigravity\", fallback],\n      [\"claude-code\", slow],\n    ]),\n  });\n  try {\n    await fixture.ready;\n    await fixture.host.handleClientRequest(HARNESS_PREFERENCES_PATCH_METHOD, {\n      scope: \"external\",\n      operations: [{ kind: \"newThread\", lastHarness: \"pi\" }],\n    });\n    const result = vi.fn();\n    const list = fixture.host.handleClientRequest(ROLES_LIST_METHOD, {}).then(result);\n    try {\n      await vi.waitFor(() => expect(result).toHaveBeenCalled(), { timeout: 2000 });\n      expect(result).toHaveBeenCalledWith(expect.objectContaining({\n        result: expect.objectContaining({\n          roles: expect.arrayContaining([expect.objectContaining({slug:\"lead\",harnessId:\"antigravity\"})]),\n        }),\n      }));\n      expect(inspect).toHaveBeenCalledTimes(1);\n    } finally {\n      release.resolve();\n      await list;\n    }\n  } finally {\n    release.resolve();\n    await stopFixture(fixture);\n  }\n});\n\nit(\"seeds default Roles with the preferred lastHarness when available, falling back to the first ready adapter\", async () => {"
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
