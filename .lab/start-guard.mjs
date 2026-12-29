import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "q9host": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "function isUnacceptedSessionBusyError(error: unknown): boolean {",
        "type QueuedStart = ReturnType<ExternalThreadQueue[\"guardStart\"]>;\n\nfunction isUnacceptedSessionBusyError(error: unknown): boolean {"
      ],
      [
        "    assertActive?: () => void,\n    preserveGroupSticky = false,\n    clientUserMessageId?: string,",
        "    assertActive?: () => void,\n    preserveGroupSticky = false,\n    clientUserMessageId?: string,\n    queuedStart?: QueuedStart,"
      ],
      [
        "    thread.responseGates.set(turnId, gate);\n    thread.ephemeralTurnIds.add(turnId);\n    if (manualCompaction) this.#manualCompactionTurns.set(thread, turnId);\n    else this.#manualCompactionTurns.delete(thread);\n\n    const restoreExecutionHost = this.#setExecutionHost(thread, sourceHostId);\n    try {\n      if (thread.unsubmittedPrewarm && (await this.#externalRuntime.submitPrewarm(thread))) {\n        await this.#notifyExternalThreadStarted(thread.thread);\n      }",
        "    thread.responseGates.set(turnId, gate);\n    thread.ephemeralTurnIds.add(turnId);\n    if (manualCompaction) this.#manualCompactionTurns.set(thread, turnId);\n    else this.#manualCompactionTurns.delete(thread);\n\n    const restoreExecutionHost = this.#setExecutionHost(thread, sourceHostId);\n    try {\n      if (thread.unsubmittedPrewarm && (await this.#externalRuntime.submitPrewarm(thread))) {\n        await this.#notifyExternalThreadStarted(thread.thread);\n      }\n      if (queuedStart) await queuedStart.prepare();"
      ],
      [
        "      const result = await commands.execute({\n        turnId,\n        commandId: descriptor.id,",
        "      queuedStart?.dispatch();\n      const result = await commands.execute({\n        turnId,\n        commandId: descriptor.id,"
      ],
      [
        "      this.#diagnose(error, \"Queued External Turn failed to start\");\n      if (this.#externalQueue.pause(thread.id, \"failed\")) {",
        "      this.#diagnose(error, \"Queued External Turn failed to start\");\n      const reason = error instanceof ExternalSteerOutcomeUnknownError ? \"outcome-unknown\" : \"failed\";\n      if (this.#externalQueue.pause(thread.id, reason)) {"
      ],
      [
        "      const started = await this.#beginExternalInputTurn(\n        thread,\n        requestText({ input: item.input }),\n        assertActive,\n        item.clientUserMessageId,\n        true,\n        item.sourceHostId,\n      );",
        "      const guard = this.#externalQueue.guardStart(thread.id, itemId);\n      const started = await this.#beginExternalInputTurn(\n        thread,\n        requestText({ input: item.input }),\n        assertActive,\n        item.clientUserMessageId,\n        true,\n        item.sourceHostId,\n        false,\n        undefined,\n        guard,\n      ).catch(async (error: unknown) => {\n        const refused = (error instanceof ExternalSteerError || error instanceof ExternalCommandError) && error.notStarted;\n        if (!guard.failed(refused)) throw error;\n        this.#externalQueue.pause(thread.id, \"outcome-unknown\");\n        await this.#publishExternalQueue(thread.id).catch((failure) => this.#diagnose(failure));\n        throw new ExternalSteerOutcomeUnknownError(error);\n      });"
      ],
      [
        "    sourceHostId?: unknown,\n    preserveGroupSticky = false,\n    origin?: HostRequestOrigin,",
        "    sourceHostId?: unknown,\n    preserveGroupSticky = false,\n    origin?: HostRequestOrigin,\n    queuedStart?: QueuedStart,"
      ],
      [
        "    const turnOptions = {\n      clientUserMessageId,\n      publishInput,\n      sourceHostId,\n      assertActive,\n      preserveGroupSticky,\n      origin,",
        "    const turnOptions = {\n      clientUserMessageId,\n      publishInput,\n      sourceHostId,\n      assertActive,\n      preserveGroupSticky,\n      origin,\n      queuedStart,"
      ],
      [
        "        sourceHostId,\n        assertActive,\n        preserveGroupSticky,\n        clientUserMessageId,",
        "        sourceHostId,\n        assertActive,\n        preserveGroupSticky,\n        clientUserMessageId,\n        queuedStart,"
      ],
      [
        "      assertActive,\n      preserveGroupSticky,\n      hideInput = false,\n      origin,",
        "      assertActive,\n      preserveGroupSticky,\n      hideInput = false,\n      origin,\n      queuedStart,"
      ],
      [
        "      assertActive?: (() => void) | undefined;\n      preserveGroupSticky?: boolean;\n      hideInput?: boolean;\n      origin?: HostRequestOrigin | undefined;",
        "      assertActive?: (() => void) | undefined;\n      preserveGroupSticky?: boolean;\n      hideInput?: boolean;\n      origin?: HostRequestOrigin | undefined;\n      queuedStart?: QueuedStart | undefined,"
      ],
      [
        "        hasDelegationParent: async (id) => Boolean(await this.#repository.getDelegationByChild(id)),\n        roleCompactionPrefix: compactedRole.envelope,\n        environment: this.#options.environment ?? process.env,\n      });",
        "        hasDelegationParent: async (id) => Boolean(await this.#repository.getDelegationByChild(id)),\n        roleCompactionPrefix: compactedRole.envelope,\n        environment: this.#options.environment ?? process.env,\n      });\n      if (queuedStart) await queuedStart.prepare();"
      ],
      [
        "      assertActive?.();\n      if (!preserveGroupSticky) {\n        this.#groups.clearStickyReply(thread.id);\n      }",
        "      assertActive?.();\n      if (!preserveGroupSticky) {\n        this.#groups.clearStickyReply(thread.id);\n      }\n      queuedStart?.dispatch();"
      ]
    ]
  ],
  "q9qa": [
    "packages/host-runtime/src/external-thread-queue.ts",
    [
      [
        "  readonly #automaticStartBlocked = new Set<string>();",
        "  readonly #automaticStartBlocked = new Set<string>();\n  readonly #starting = new Set<string>();"
      ],
      [
        "    this.#automaticStartBlocked.delete(itemId);",
        "    this.#automaticStartBlocked.delete(itemId);\n    this.#starting.delete(itemId);"
      ],
      [
        "    for (const item of this.#states.get(threadId)?.items ?? [])\n      this.#automaticStartBlocked.delete(item.id);",
        "    for (const item of this.#states.get(threadId)?.items ?? []) {\n      this.#automaticStartBlocked.delete(item.id);\n      this.#starting.delete(item.id);\n    }"
      ],
      [
        "  /** Unknown delivery stays visible until the user explicitly sends or removes this entry. */",
        "  /**\n   * A queued start stays visible while it is admitted. Only the durable copy\n   * needs a replay fence until the Harness can confirm what happened.\n   */\n  guardStart(threadId: string, itemId: string) {\n    let dispatched = false;\n    return {\n      prepare: async () => {\n        if (!this.#persistence) return;\n        this.#starting.add(itemId);\n        try {\n          this.#persist(threadId);\n          await this.flush(threadId);\n        } catch {\n          throw new ExternalQueueError(-32072, \"Cannot save queued input before starting\");\n        }\n        if (!this.find(threadId, itemId))\n          throw new ExternalQueueError(-32072, \"Queued message not found\");\n      },\n      dispatch: () => {\n        dispatched = true;\n      },\n      failed: (refused: boolean) => {\n        const pending = this.#starting.delete(itemId);\n        if (dispatched && !refused) {\n          this.preventAutomaticStart(threadId, itemId);\n          return true;\n        }\n        if (pending) this.#persist(threadId);\n        return false;\n      },\n    };\n  }\n\n  /** Unknown delivery stays visible until the user explicitly sends or removes this entry. */"
      ],
      [
        ".filter((id) => this.#automaticStartBlocked.has(id));",
        ".filter((id) => this.#automaticStartBlocked.has(id) || this.#starting.has(id));"
      ]
    ]
  ],
  "q9test": [
    "packages/host-runtime/test/app-server-host.queue-admission.test.ts",
    [
      [
        "import {\n  createFixture,",
        "import { ExternalThreadQueue } from \"../src/external-thread-queue.js\";\nimport { FileExternalThreadQueueStore } from \"../src/external-thread-queue-store.js\";\nimport {\n  closeFixture,\n  createFixture,"
      ],
      [
        "(25, \"thread/queue/list\")).toMatchObject({ result: { data: [] } });\n      expect((await fixture.host.clientSnapshot(threadId)).queue?.pausedReason).toBeNull();\n    } finally {\n      await stopFixture(fixture);\n    }\n  },\n);\n",
        "(25, \"thread/queue/list\")).toMatchObject({ result: { data: [] } });\n      expect((await fixture.host.clientSnapshot(threadId)).queue?.pausedReason).toBeNull();\n    } finally {\n      await stopFixture(fixture);\n    }\n  },\n);\n\nit.each([\"unknown\", \"refused\", \"unwritable\"])(\n  \"protects a queued start across update recovery (%s)\",\n  async (outcome) => {\n    const fixture = createFixture();\n    try {\n      const threadId = await startPiThread(fixture);\n      const session = fixture.adapter.sessions[0];\n      if (!session) throw new Error(\"Missing fake session\");\n      const files = new FileExternalThreadQueueStore(fixture.mappingStoreDirectory);\n      const added = await fixture.host.handleClientRequest(\"thread/queue/add\", {\n        threadId,\n        input: text(\"deliver once\"),\n        clientUserMessageId: \"once\",\n      });\n      const { id } = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n      const flush = vi.spyOn(FileExternalThreadQueueStore.prototype, \"flush\");\n      if (outcome === \"unwritable\") flush.mockRejectedValueOnce(new Error(\"private path\"));\n      const execute = vi.spyOn(session, \"execute\");\n      let protectedAtDispatch = false;\n      execute.mockImplementationOnce(async () => {\n        const record = (await files.loadAll()).find((row) => row.threadId === threadId);\n        protectedAtDispatch = record?.blockedItemIds?.includes(id) === true;\n        if (outcome === \"unknown\") throw new Error(\"Lost reply\");\n        return { ok: false, error: { code: \"internalError\", message: \"Refused\", retryable: false } };\n      });\n      const result = await fixture.host.handleClientRequest(\"thread/queue/start\", {\n        threadId,\n        queuedSubmissionId: id,\n      });\n      expect(result).toHaveProperty(\"error\");\n      expect(JSON.stringify(result)).not.toContain(\"private path\");\n      expect(flush).toHaveBeenCalledWith(threadId);\n      expect(execute).toHaveBeenCalledTimes(outcome === \"unwritable\" ? 0 : 1);\n      expect(protectedAtDispatch).toBe(outcome !== \"unwritable\");\n      await closeFixture(fixture);\n      const restored = new ExternalThreadQueue({ persistence: files });\n      const recovery = await restored.loadFromPersistence({ autoResume: true });\n      expect(restored.snapshot(threadId).items).toMatchObject([{ id }]);\n      expect(recovery.autoStartThreadIds).toEqual(outcome === \"unknown\" ? [] : [threadId]);\n      await files.flush();\n    } finally {\n      vi.restoreAllMocks();\n      await stopFixture(fixture);\n    }\n  },\n);\n"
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
