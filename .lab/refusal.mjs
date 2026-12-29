import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "xh12": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "        if (!guard.failed(refused)) throw error;",
        "        if (!(await guard.failed(refused))) throw error;"
      ],
      [
        "      if (error instanceof ExternalCommandError || error instanceof ExternalSteerError) throw error;",
        "      if (\n        error instanceof ExternalCommandError ||\n        error instanceof ExternalSteerError ||\n        error instanceof ExternalQueueError\n      )\n        throw error;"
      ]
    ]
  ],
  "xq12": [
    "packages/host-runtime/src/external-thread-queue.ts",
    [
      [
        "      failed: (refused: boolean) => {",
        "      failed: async (refused: boolean) => {"
      ],
      [
        "        if (pending) this.#persist(threadId);\n        return false;",
        "        if (pending && refused) {\n          // Flush only waits for existing writes. Re-save the current snapshot once\n          // on failure so a transient write error cannot strand a refused item.\n          for (let attempt = 0; attempt < 2; attempt++) {\n            try {\n              this.#persist(threadId);\n              await this.flush(threadId);\n              return false;\n            } catch {\n              if (attempt === 1)\n                throw new ExternalQueueError(-32072, \"Cannot save queued input after refusal\");\n            }\n          }\n        } else if (pending) this.#persist(threadId);\n        return false;"
      ]
    ]
  ],
  "xt12": [
    "packages/host-runtime/test/app-server-host.external-queue.test.ts",
    [
      [
        "import { harnessIdSchema } from \"@codexhost/shared-contracts\";",
        "import { harnessCommandDescriptorSchema, harnessIdSchema } from \"@codexhost/shared-contracts\";"
      ],
      [
        "  it.each([\"unknown\", \"refused\", \"unwritable\"])(\n    \"protects a queued start across update recovery (%s)\",\n    async (outcome) => {\n      const fixture = createFixture();\n      try {\n        const threadId = await startPiThread(fixture);\n        const session = fixture.adapter.sessions[0];\n        if (!session) throw new Error(\"Missing fake session\");\n        const files = new FileExternalThreadQueueStore(fixture.mappingStoreDirectory);\n        if (outcome === \"unwritable\") {\n          // A directory at the queue file path makes atomic publication fail even as admin.\n          await mkdir(externalThreadQueuePath(fixture.mappingStoreDirectory, threadId), {\n            recursive: true,\n          });\n        }\n        const added = await fixture.host.handleClientRequest(\"thread/queue/add\", {\n          threadId,\n          input: text(\"deliver once\"),\n          clientUserMessageId: \"once\",\n        });\n        const { id } = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n        const execute = vi.spyOn(session, \"execute\");\n        let protectedAtDispatch = false;\n        execute.mockImplementationOnce(async () => {\n          const record = (await files.loadAll()).find((row) => row.threadId === threadId);\n          protectedAtDispatch = record?.blockedItemIds?.includes(id) === true;\n          if (outcome === \"unknown\") throw new Error(\"Lost reply\");\n          return {\n            ok: false,\n            error: { code: \"internalError\", message: \"Refused\", retryable: false },\n          };\n        });\n        const result = await fixture.host.handleClientRequest(\"thread/queue/start\", {\n          threadId,\n          queuedSubmissionId: id,\n        });\n        expect(result).toHaveProperty(\"error\");\n        expect(execute).toHaveBeenCalledTimes(outcome === \"unwritable\" ? 0 : 1);\n        expect(protectedAtDispatch).toBe(outcome !== \"unwritable\");\n        if (outcome === \"unwritable\") {\n          expect(result).toMatchObject({\n            error: { code: -32072, message: \"Cannot save queued input before starting\" },\n          });\n          expect((await fixture.host.clientSnapshot(threadId)).queue?.items).toMatchObject([\n            { id },\n          ]);\n          return;\n        }\n        await closeFixture(fixture);\n        const restored = new ExternalThreadQueue({ persistence: files });\n        const recovery = await restored.loadFromPersistence({ autoResume: true });\n        expect(restored.snapshot(threadId).items).toMatchObject([{ id }]);\n        expect(recovery.autoStartThreadIds).toEqual(outcome === \"unknown\" ? [] : [threadId]);\n        await files.flush();\n      } finally {\n        await stopFixture(fixture);\n      }\n    },\n  );\n\n",
        "  it.each([\"unknown\", \"refused\", \"unwritable\", \"unwritable-command\"])(\n    \"protects a queued start across update recovery (%s)\",\n    async (outcome) => {\n      const fixture = createFixture();\n      try {\n        const threadId = await startPiThread(fixture);\n        const session = fixture.adapter.sessions[0];\n        if (!session) throw new Error(\"Missing fake session\");\n        const command = outcome === \"unwritable-command\";\n        const unwritable = outcome === \"unwritable\" || command;\n        const runCommand = vi.fn(async () => {\n          throw new Error(\"Unexpected dispatch\");\n        });\n        if (command) {\n          const review = harnessCommandDescriptorSchema.parse({\n            id: \"fake.review\",\n            invocation: \"/review\",\n            label: \"Review\",\n            argumentMode: \"text\",\n          });\n          session.commands = {\n            list: async () => ({ ok: true, value: { commands: [review] } }),\n            execute: runCommand,\n          };\n        }\n        const files = new FileExternalThreadQueueStore(fixture.mappingStoreDirectory);\n        if (unwritable) {\n          // A directory at the queue file path makes atomic publication fail even as admin.\n          await mkdir(externalThreadQueuePath(fixture.mappingStoreDirectory, threadId), {\n            recursive: true,\n          });\n        }\n        const added = await fixture.host.handleClientRequest(\"thread/queue/add\", {\n          threadId,\n          input: text(command ? \"/review changes\" : \"deliver once\"),\n          clientUserMessageId: \"once\",\n        });\n        const { id } = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n        const execute = vi.spyOn(session, \"execute\");\n        let protectedAtDispatch = false;\n        execute.mockImplementationOnce(async () => {\n          const record = (await files.loadAll()).find((row) => row.threadId === threadId);\n          protectedAtDispatch = record?.blockedItemIds?.includes(id) === true;\n          if (outcome === \"unknown\") throw new Error(\"Lost reply\");\n          return {\n            ok: false,\n            error: { code: \"internalError\", message: \"Refused\", retryable: false },\n          };\n        });\n        const result = await fixture.host.handleClientRequest(\"thread/queue/start\", {\n          threadId,\n          queuedSubmissionId: id,\n        });\n        expect(result).toHaveProperty(\"error\");\n        expect(runCommand).not.toHaveBeenCalled();\n        expect(execute).toHaveBeenCalledTimes(unwritable ? 0 : 1);\n        expect(protectedAtDispatch).toBe(!unwritable);\n        if (unwritable) {\n          expect(result).toMatchObject({\n            error: { code: -32072, message: \"Cannot save queued input before starting\" },\n          });\n          expect((await fixture.host.clientSnapshot(threadId)).queue?.items).toMatchObject([\n            { id },\n          ]);\n          return;\n        }\n        await closeFixture(fixture);\n        const restored = new ExternalThreadQueue({ persistence: files });\n        const recovery = await restored.loadFromPersistence({ autoResume: true });\n        expect(restored.snapshot(threadId).items).toMatchObject([{ id }]);\n        expect(recovery.autoStartThreadIds).toEqual(outcome === \"unknown\" ? [] : [threadId]);\n        await files.flush();\n      } finally {\n        await stopFixture(fixture);\n      }\n    },\n  );\n\n  it(\"waits for the refusal to persist and surfaces a failed retry\", async () => {\n    const flush = vi.fn(async (_threadId?: string) => {});\n    const save = vi.fn();\n    const queue = new ExternalThreadQueue({\n      persistence: { loadAll: async () => [], save, flush },\n    });\n    const item = queue.add(\"thread\", text(\"send once\"));\n    const guard = queue.guardStart(\"thread\", item.id);\n    await guard.prepare();\n    guard.dispatch();\n    save.mockClear();\n    flush.mockClear().mockRejectedValue(new Error(\"Disk full\"));\n    await expect(Promise.resolve(guard.failed(true))).rejects.toMatchObject({ code: -32072 });\n    expect(save).toHaveBeenCalledTimes(2);\n    expect(flush.mock.calls).toEqual([[\"thread\"], [\"thread\"]]);\n    expect(queue.head(\"thread\")).toEqual(item);\n  });\n\n"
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
