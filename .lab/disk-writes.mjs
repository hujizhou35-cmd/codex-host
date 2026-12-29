import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "mapStore": [
    "packages/mapping-store/src/mapping-store.ts",
    [
      [
        "export class MappingStore {",
        "// Delegations share indexes with each other, but never with group or UI writes.\n// Symbol keys cannot collide with a Thread ID.\nconst DELEGATION_WRITES = Symbol(\"delegations\");\nconst SHARED_WRITES = Symbol(\"shared\");\ntype WriteKey = HostThreadId | typeof DELEGATION_WRITES | typeof SHARED_WRITES;\n\nexport class MappingStore {"
      ],
      [
        "  readonly #threadWriteTails = new Map<HostThreadId, Promise<void>>();\n  #globalWriteTail: Promise<void> = Promise.resolve();",
        "  readonly #writeTails = new Map<WriteKey, Promise<void>>();"
      ],
      [
        "  async createDelegation(input: CreateDelegationInput): Promise<StoredDelegationRecordV1> {\n    this.#requireInitialized();\n    return this.#enqueue(async () => {\n      const record = buildCreatedDelegationRecord({\n        delegations: this.#delegations,\n        delegationChildren: this.#delegationChildren,\n        delegationRequests: this.#delegationRequests,\n        input,\n        now: this.#now(),\n      });\n      await this.#replaceDelegationFile(record);\n      this.#indexDelegation(record);\n      this.#setDelegation(record.delegationId, record);\n      return cloneRecord(record);\n    });\n  }\n\n  async setDelegationStatus(\n    delegationId: HostThreadId,\n    status: DelegationStatus,\n  ): Promise<StoredDelegationRecordV1> {\n    this.#requireInitialized();\n    return this.#enqueue(async () => {\n      const current = this.#delegations.get(delegationId);\n      const next = buildUpdatedDelegationStatusRecord(current, status, this.#now());\n      if (!next) return cloneRecord(current!);\n      await this.#replaceDelegationFile(next);\n      this.#setDelegation(delegationId, next);\n      return cloneRecord(next);\n    });\n  }\n\n  /**\n   * Moves direct delegated children of `fromParentHostThreadId` to `toParentHostThreadId`.\n   * Preserves `createdAt` / `updatedAt`, skips detached records, and skips any child that would\n   * create a self-loop or cycle.\n   */\n  async reparentDelegations(\n    fromParentHostThreadId: HostThreadId,\n    toParentHostThreadId: HostThreadId,\n    options?: { onError?: (error: unknown, delegationId: HostThreadId) => void },\n  ): Promise<StoredDelegationRecordV1[]> {\n    this.#requireInitialized();\n    return this.#enqueue(() =>\n      applyReparentDelegations({\n        delegations: this.#delegations,\n        delegationChildren: this.#delegationChildren,\n        fromParentHostThreadId,\n        toParentHostThreadId,\n        replaceDelegationFile: (next) => this.#replaceDelegationFile(next),\n        setDelegation: (delegationId, next) => this.#setDelegation(delegationId, next),\n        onError: options?.onError,\n      }),\n    );\n  }\n\n  /** Keep the creation receipt for retries and terminal events, but drop the live parent edge. */\n  async detachDelegation(delegationId: HostThreadId): Promise<boolean> {\n    this.#requireInitialized();\n    return this.#enqueue(async () => {\n      const current = this.#delegations.get(delegationId);\n      if (!current || current.detached || current.status === \"creating\") return false;\n      const next = {\n        ...current,\n        detached: true as const,\n        revision: current.revision + 1,\n        updatedAt: this.#now().toISOString(),\n      };\n      await this.#replaceDelegationFile(next);\n      this.#setDelegation(delegationId, next);\n      return true;\n    });\n  }\n\n  async removeDelegation(delegationId: HostThreadId): Promise<void> {\n    this.#requireInitialized();\n    return this.#enqueue(async () => {\n      const current = this.#delegations.get(delegationId);\n      await rm(this.#delegationPath(delegationId), { force: true });\n      if (current) {\n        this.#unindexDelegation(current);\n        this.#delegations.delete(delegationId);\n        this.#delegationsSnapshot = null;\n      }\n    });\n  }\n\n",
        "  async createDelegation(input: CreateDelegationInput): Promise<StoredDelegationRecordV1> {\n    this.#requireInitialized();\n    return this.#enqueueDelegation(async () => {\n      const record = buildCreatedDelegationRecord({\n        delegations: this.#delegations,\n        delegationChildren: this.#delegationChildren,\n        delegationRequests: this.#delegationRequests,\n        input,\n        now: this.#now(),\n      });\n      await this.#replaceDelegationFile(record);\n      this.#indexDelegation(record);\n      this.#setDelegation(record.delegationId, record);\n      return cloneRecord(record);\n    });\n  }\n\n  async setDelegationStatus(\n    delegationId: HostThreadId,\n    status: DelegationStatus,\n  ): Promise<StoredDelegationRecordV1> {\n    this.#requireInitialized();\n    return this.#enqueueDelegation(async () => {\n      const current = this.#delegations.get(delegationId);\n      const next = buildUpdatedDelegationStatusRecord(current, status, this.#now());\n      if (!next) return cloneRecord(current!);\n      await this.#replaceDelegationFile(next);\n      this.#setDelegation(delegationId, next);\n      return cloneRecord(next);\n    });\n  }\n\n  /**\n   * Moves direct delegated children of `fromParentHostThreadId` to `toParentHostThreadId`.\n   * Preserves `createdAt` / `updatedAt`, skips detached records, and skips any child that would\n   * create a self-loop or cycle.\n   */\n  async reparentDelegations(\n    fromParentHostThreadId: HostThreadId,\n    toParentHostThreadId: HostThreadId,\n    options?: { onError?: (error: unknown, delegationId: HostThreadId) => void },\n  ): Promise<StoredDelegationRecordV1[]> {\n    this.#requireInitialized();\n    return this.#enqueueDelegation(() =>\n      applyReparentDelegations({\n        delegations: this.#delegations,\n        delegationChildren: this.#delegationChildren,\n        fromParentHostThreadId,\n        toParentHostThreadId,\n        replaceDelegationFile: (next) => this.#replaceDelegationFile(next),\n        setDelegation: (delegationId, next) => this.#setDelegation(delegationId, next),\n        onError: options?.onError,\n      }),\n    );\n  }\n\n  /** Keep the creation receipt for retries and terminal events, but drop the live parent edge. */\n  async detachDelegation(delegationId: HostThreadId): Promise<boolean> {\n    this.#requireInitialized();\n    return this.#enqueueDelegation(async () => {\n      const current = this.#delegations.get(delegationId);\n      if (!current || current.detached || current.status === \"creating\") return false;\n      const next = {\n        ...current,\n        detached: true as const,\n        revision: current.revision + 1,\n        updatedAt: this.#now().toISOString(),\n      };\n      await this.#replaceDelegationFile(next);\n      this.#setDelegation(delegationId, next);\n      return true;\n    });\n  }\n\n  async removeDelegation(delegationId: HostThreadId): Promise<void> {\n    this.#requireInitialized();\n    return this.#enqueueDelegation(async () => {\n      const current = this.#delegations.get(delegationId);\n      await rm(this.#delegationPath(delegationId), { force: true });\n      if (current) {\n        this.#unindexDelegation(current);\n        this.#delegations.delete(delegationId);\n        this.#delegationsSnapshot = null;\n      }\n    });\n  }\n\n"
      ],
      [
        "    while (true) {\n      const globalTail = this.#globalWriteTail;\n      const pending = [globalTail, ...this.#threadWriteTails.values(), this.#schedules.flush()];\n      await Promise.all(pending);\n      if (this.#threadWriteTails.size === 0 && this.#globalWriteTail === globalTail) {\n        break;\n      }\n    }",
        "    do {\n      await Promise.all([...this.#writeTails.values(), this.#schedules.flush()]);\n    } while (this.#writeTails.size > 0);"
      ],
      [
        "  #enqueue<T>(operation: () => Promise<T>): Promise<T> {\n    const next = this.#globalWriteTail.then(operation);\n    this.#globalWriteTail = next.then(\n      () => undefined,\n      () => undefined,\n    );\n    return next;\n  }\n\n  #enqueueThread<T>(hostThreadId: HostThreadId, operation: () => Promise<T>): Promise<T> {\n    const previous = this.#threadWriteTails.get(hostThreadId) ?? Promise.resolve();\n    const next = previous.then(operation);\n    const settled = next.then(\n      () => {\n        if (this.#threadWriteTails.get(hostThreadId) === settled) {\n          this.#threadWriteTails.delete(hostThreadId);\n        }\n      },\n      () => {\n        if (this.#threadWriteTails.get(hostThreadId) === settled) {\n          this.#threadWriteTails.delete(hostThreadId);\n        }\n      },\n    );\n    this.#threadWriteTails.set(hostThreadId, settled);\n    return next;\n  }\n\n",
        "  #enqueueThread<T>(hostThreadId: HostThreadId, operation: () => Promise<T>): Promise<T> {\n    return this.#enqueue(operation, hostThreadId);\n  }\n\n  #enqueueDelegation<T>(operation: () => Promise<T>): Promise<T> {\n    return this.#enqueue(operation, DELEGATION_WRITES);\n  }\n\n  #enqueue<T>(operation: () => Promise<T>, key: WriteKey = SHARED_WRITES): Promise<T> {\n    const previous = this.#writeTails.get(key) ?? Promise.resolve();\n    const next = previous.then(operation);\n    const clear = (): void => {\n      if (this.#writeTails.get(key) === settled) this.#writeTails.delete(key);\n    };\n    const settled = next.then(clear, clear);\n    this.#writeTails.set(key, settled);\n    return next;\n  }\n\n"
      ]
    ]
  ],
  "msGroupTest": [
    "packages/mapping-store/test/group-rooms.test.ts",
    [
      [
        "import { mkdtemp, readFile, rename, rm, writeFile } from \"node:fs/promises\";",
        "import { mkdtemp, open, readFile, rename, rm, writeFile, type FileHandle } from \"node:fs/promises\";"
      ],
      [
        "beforeEach, describe, expect, it } from \"vitest\";",
        "beforeEach, describe, expect, it, vi } from \"vitest\";"
      ],
      [
        "  it(\"persists, clears, and reloads shared room memory across restart\", async () => {",
        "  it(\"completes a delegation while a group memory write is pending\", async () => {\n    const { roomId } = await store.saveGroupRoom(sampleRoom());\n    const delegationId = hostThreadIdSchema.parse(randomUUID());\n    await store.createDelegation({\n      delegationId,\n      parentHostThreadId: hostThreadIdSchema.parse(\"parent\"),\n      childHostThreadId: hostThreadIdSchema.parse(\"child\"),\n      sourceHarnessId: harnessId,\n      targetHarnessId: harnessId,\n      taskDigest: \"a\".repeat(64),\n      status: \"running\",\n    });\n\n    // Pause only the first file sync, after the group write has reached the disk boundary.\n    const sample = await open(groupFile(`${roomId}.json`), \"r\");\n    const io = Object.getPrototypeOf(sample) as FileHandle;\n    await sample.close();\n    const sync = io.sync;\n    const entered = Promise.withResolvers<void>();\n    const release = Promise.withResolvers<void>();\n    const delay = vi.spyOn(io, \"sync\").mockImplementationOnce(async function (this: FileHandle) {\n      entered.resolve();\n      await release.promise;\n      await sync.call(this);\n    });\n    const saving = store.writeGroupMemory(roomId, \"pending\");\n    const update = Promise.race([entered.promise, saving]).then(() =>\n      store.setDelegationStatus(delegationId, \"completed\"),\n    );\n    try {\n      await expect\n        .poll(async () => (await store.getDelegation(delegationId))?.status)\n        .toBe(\"completed\");\n      await expect(store.readGroupMemory(roomId)).resolves.toBe(\"\");\n    } finally {\n      release.resolve();\n      delay.mockRestore();\n      await Promise.all([saving, update]);\n    }\n    await expect(store.readGroupMemory(roomId)).resolves.toBe(\"pending\");\n  });\n\n  it(\"persists, clears, and reloads shared room memory across restart\", async () => {"
      ]
    ]
  ],
  "baselines": [
    "tools/file-size-baseline.json",
    [
      [
        "\"packages/mapping-store/src/mapping-store.ts\": 3071",
        "\"packages/mapping-store/src/mapping-store.ts\": 3058"
      ]
    ]
  ]
};
for(const choice of process.argv.slice(2)){
  const reset=choice.startsWith("-");
  const k=reset?choice.slice(1):choice;
  const [path,ops]=changes[k];
  const base=execFileSync("git",["show","HEAD:"+path],{encoding:"utf8"}).replaceAll("\r\n","\n");
  let s=base;
  for(const [a,b] of ops){
    if(s.split(a).length!==2)throw Error("Unmatched precondition "+k);
    s=s.replace(a,b);
  }
  if(k==="mapStore")s=s.replaceAll("this.#threadWriteTails","this.#writeTails");
  if(readFileSync(path,"utf8").replaceAll("\r\n","\n")!==(reset?s:base))throw Error("Checkout is unexpected "+path);
  writeFileSync(path,reset?base:s);
}
