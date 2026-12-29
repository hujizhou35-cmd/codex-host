import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "zbq9host": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "      if (error instanceof ExternalSteerOutcomeUnknownError) {\n        this.#externalQueue.preventAutomaticStart(thread.id, item.id);\n        if (this.#externalQueue.pause(thread.id, \"outcome-unknown\"))\n          await this.#publishExternalQueue(thread.id);\n      } else if (\n        !(error instanceof ExternalQueueError) &&\n        !thread.running &&\n        !thread.activeTurnId &&\n        !thread.admittingTurnId &&\n        this.#externalQueue.pause(thread.id, \"failed\")\n      )\n        await this.#publishExternalQueue(thread.id);",
        "      if (error instanceof ExternalSteerOutcomeUnknownError) {\n        if (queued) queued.automaticStartAllowed = false;\n        else this.#externalQueue.preventAutomaticStart(thread.id, item.id);\n      }\n      const restored = restore();\n      const paused =\n        error instanceof ExternalSteerOutcomeUnknownError\n          ? this.#externalQueue.pause(thread.id, \"outcome-unknown\")\n          : !(error instanceof ExternalQueueError) &&\n            !thread.running &&\n            !thread.activeTurnId &&\n            !thread.admittingTurnId &&\n            this.#externalQueue.pause(thread.id, \"failed\");\n      if (restored || paused)\n        await this.#publishExternalQueue(thread.id).catch((failure) => this.#diagnose(failure));"
      ],
      [
        "            (input) => this.#insertExternalInput(thread, input),\n          )\n        : await this.#startQueuedExternalTurn(thread, item.id);\n      if (this.#externalQueue.find(thread.id, item.id)) {\n        this.#externalQueue.resume(thread.id);\n        this.#externalQueue.delete(thread.id, item.id);\n        await this.#publishExternalQueue(thread.id);",
        "            (input) => this.#insertExternalInput(thread, input),\n            () => {\n              if (restore())\n                void this.#publishExternalQueue(thread.id).catch((error) => this.#diagnose(error));\n            },\n            () => this.#externalQueue.flush(thread.id),\n          )\n        : await this.#startQueuedExternalTurn(thread, item.id);\n      if (queued) {\n        this.#externalQueue.acceptSteered(thread.id, queued);\n        queued = undefined;\n        this.#externalQueue.resume(thread.id);\n        await this.#publishExternalQueue(thread.id).catch((error) => this.#diagnose(error));"
      ],
      [
        "      }\n      const started = this.#externalThreadBusy(thread)",
        "      }\n      if (this.#externalThreadBusy(thread)) {\n        queued = this.#externalQueue.takeSteered(thread.id, item.clientUserMessageId, item.input);\n        if (!queued) throw new ExternalQueueError(-32072, \"Queued message not found\");\n      }\n      const started = queued"
      ],
      [
        "    try {\n      this.#assertQueuedExternalItemUnclaimed(thread.id, itemId);",
        "    let queued: ReturnType<ExternalThreadQueue[\"takeSteered\"]>;\n    const restore = () => {\n      if (!queued) return false;\n      this.#externalQueue.restore(thread.id, queued);\n      queued = undefined;\n      return true;\n    };\n    try {\n      this.#assertQueuedExternalItemUnclaimed(thread.id, itemId);"
      ]
    ]
  ],
  "bq9t3": [
    "packages/host-runtime/test/app-server-host.queue-admission.test.ts",
    [
      [
        "import { expect, it, vi } from \"vitest\";",
        "import { mkdir } from \"node:fs/promises\";\nimport { expect, it, vi } from \"vitest\";"
      ],
      [
        "import {\n  createFixture,",
        "import { FileExternalThreadQueueStore, externalThreadQueuePath } from \"../src/external-thread-queue-store.js\";\nimport {\n  createFixture,"
      ],
      [
        "it(\"retains an unknown send-now entry for deletion without automatically resending it\", async () => {\n  const fixture = createFixture();\n  fixture.adapter.supportsSteer = true;\n  try {\n    const threadId = await startPiThread(fixture);\n    const turnId = await startPiTurn(fixture, threadId);\n    const session = fixture.adapter.sessions[0];\n    if (!session) throw new Error(\"Missing fake session\");\n    const execute = vi.spyOn(session, \"execute\");\n    writeRequest(fixture.desktopInput, {\n      id: 10,\n      method: \"thread/queue/add\",\n      params: { threadId, input: text(\"uncertain\"), clientUserMessageId: \"uncertain\" },\n    });\n    const added = await fixture.collector.waitFor((message) => requestId(message, 10));\n    const item = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n    execute.mockRejectedValueOnce(new Error(\"Native input outcome is unknown\"));\n    expect(\n      await fixture.host.handleClientRequest(\"codexhost/thread/queue/send-now\", {\n        threadId,\n        itemId: item.id,\n      }),\n    ).toMatchObject({ error: { code: -32074 } });\n    expect((await fixture.host.clientSnapshot(threadId)).queue?.pausedReason).toBe(\n      \"outcome-unknown\",\n    );\n",
        "it(\"keeps the input queued if send-now cannot write its checkpoint\", async () => {\n  const fixture = createFixture();\n  fixture.adapter.supportsSteer = true;\n  try {\n    const threadId = await startPiThread(fixture);\n    await startPiTurn(fixture, threadId);\n    const session = fixture.adapter.sessions[0];\n    if (!session) throw new Error(\"Missing fake session\");\n    const execute = vi.spyOn(session, \"execute\");\n    // A directory at the queue file path rejects atomic replacement on every platform.\n    await mkdir(externalThreadQueuePath(fixture.mappingStoreDirectory, threadId), { recursive: true });\n    const added = await fixture.host.handleClientRequest(\"thread/queue/add\", {\n      threadId,\n      input: text(\"send once\"),\n      clientUserMessageId: \"once\",\n    });\n    const { id } = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n    const reply = await fixture.host.handleClientRequest(\"codexhost/thread/queue/send-now\", {\n      threadId,\n      itemId: id,\n    });\n    expect(reply).toMatchObject({\n      error: { code: -32074, message: \"Cannot save queued input before steering\" },\n    });\n    expect(execute).not.toHaveBeenCalled();\n    expect((await fixture.host.clientSnapshot(threadId)).queue).toMatchObject({\n      items: [{ id }],\n      pausedReason: null,\n    });\n  } finally {\n    await stopFixture(fixture);\n  }\n});\n\nit(\"retains an unknown send-now entry for deletion without automatically resending it\", async () => {\n  const fixture = createFixture();\n  fixture.adapter.supportsSteer = true;\n  try {\n    const threadId = await startPiThread(fixture);\n    const turnId = await startPiTurn(fixture, threadId);\n    const session = fixture.adapter.sessions[0];\n    if (!session) throw new Error(\"Missing fake session\");\n    const execute = vi.spyOn(session, \"execute\");\n    writeRequest(fixture.desktopInput, {\n      id: 10,\n      method: \"thread/queue/add\",\n      params: { threadId, input: text(\"uncertain\"), clientUserMessageId: \"uncertain\" },\n    });\n    const added = await fixture.collector.waitFor((message) => requestId(message, 10));\n    const item = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n    const files = new FileExternalThreadQueueStore(fixture.mappingStoreDirectory);\n    let checkpoint: string[] | undefined;\n    execute.mockImplementationOnce(async () => {\n      checkpoint = (await files.loadAll()).find((row) => row.threadId === threadId)?.blockedItemIds;\n      throw new Error(\"Native input outcome is unknown\");\n    });\n    expect(\n      await fixture.host.handleClientRequest(\"codexhost/thread/queue/send-now\", {\n        threadId,\n        itemId: item.id,\n      }),\n    ).toMatchObject({ error: { code: -32074 } });\n    expect(checkpoint).toEqual([item.id]);\n    expect((await fixture.host.clientSnapshot(threadId)).queue?.pausedReason).toBe(\n      \"outcome-unknown\",\n    );\n"
      ]
    ]
  ],
  "bq9doc": [
    "docs/architecture/external-thread-queue.md",
    [
      [
        "- 引导已排队的消息时，Host 在交付前先将该条目",
        "- Desktop 引导已排队的消息或 Web 在运行中点击“继续队列”（`send-now`）时，Host 在交付前先将该条目"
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
