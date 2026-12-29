import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "iqhost": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "      if (!preserveGroupSticky) {\n        this.#groups.clearStickyReply(thread.id);\n      }",
        "      if (!preserveGroupSticky) {\n        this.#groups.clearStickyReply(thread.id);\n      }\n      queuedStart?.dispatch();"
      ],
      [
        "        environment: this.#options.environment ?? process.env,\n      });",
        "        environment: this.#options.environment ?? process.env,\n      });\n      if (queuedStart) await queuedStart.prepare();"
      ],
      [
        "      origin?: HostRequestOrigin | undefined;",
        "      origin?: HostRequestOrigin | undefined;\n      queuedStart?: QueuedStart | undefined;"
      ],
      [
        "    }: {",
        "      queuedStart,\n    }: {"
      ],
      [
        "        clientUserMessageId,",
        "        clientUserMessageId,\n        queuedStart,"
      ],
      [
        "      preserveGroupSticky,\n      origin,",
        "      preserveGroupSticky,\n      origin,\n      queuedStart,"
      ],
      [
        "    origin?: HostRequestOrigin,",
        "    origin?: HostRequestOrigin,\n    queuedStart?: QueuedStart,"
      ],
      [
        "        item.sourceHostId,\n      );",
        "        item.sourceHostId,\n        false,\n        undefined,\n        guard,\n      ).catch(async (error: unknown) => {\n        const refused =\n          (error instanceof ExternalSteerError || error instanceof ExternalCommandError) &&\n          error.notStarted;\n        if (!guard.failed(refused)) throw error;\n        this.#externalQueue.pause(thread.id, \"outcome-unknown\");\n        await this.#publishExternalQueue(thread.id).catch((failure) => this.#diagnose(failure));\n        throw new ExternalSteerOutcomeUnknownError(error);\n      });"
      ],
      [
        "    const result = (async () => {",
        "    const result = (async () => {\n      const guard = this.#externalQueue.guardStart(thread.id, itemId);"
      ],
      [
        "      this.#diagnose(error, \"Queued External Turn failed to start\");\n      if (this.#externalQueue.pause(thread.id, \"failed\")) {",
        "      this.#diagnose(error, \"Queued External Turn failed to start\");\n      const reason =\n        error instanceof ExternalSteerOutcomeUnknownError ? \"outcome-unknown\" : \"failed\";\n      if (this.#externalQueue.pause(thread.id, reason)) {"
      ],
      [
        "      const result = await commands.execute({",
        "      queuedStart?.dispatch();\n      const result = await commands.execute({"
      ],
      [
        "      }\n      await this.#drainPendingAutonomousOutputs(thread);",
        "      }\n      if (queuedStart) await queuedStart.prepare();\n      await this.#drainPendingAutonomousOutputs(thread);"
      ],
      [
        "    preserveGroupSticky = false,\n    clientUserMessageId?: string,",
        "    preserveGroupSticky = false,\n    clientUserMessageId?: string,\n    queuedStart?: QueuedStart,"
      ],
      [
        "function isUnacceptedSessionBusyError(error: unknown): boolean {",
        "type QueuedStart = ReturnType<ExternalThreadQueue[\"guardStart\"]>;\n\nfunction isUnacceptedSessionBusyError(error: unknown): boolean {"
      ]
    ]
  ],
  "iqqa": [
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
        "  /**\n   * A queued start stays visible while it is admitted. Only the durable copy\n   * needs a replay fence until the Harness can confirm what happened.\n   */\n  guardStart(threadId: string, itemId: string) {\n    let dispatched = false;\n    return {\n      prepare: async () => {\n        if (!this.#persistence) return;\n        this.#starting.add(itemId);\n        try {\n          this.#persist(threadId);\n          await this.flush(threadId);\n        } catch {\n          throw new ExternalQueueError(-32072, \"Cannot save queued input before starting\");\n        }\n        if (!this.#states.get(threadId)?.items.some((item) => item.id === itemId))\n          throw new ExternalQueueError(-32072, \"Queued message not found\");\n      },\n      dispatch: () => {\n        dispatched = true;\n      },\n      failed: (refused: boolean) => {\n        const pending = this.#starting.delete(itemId);\n        if (dispatched && !refused) {\n          this.preventAutomaticStart(threadId, itemId);\n          return true;\n        }\n        if (pending) this.#persist(threadId);\n        return false;\n      },\n    };\n  }\n\n  /** Unknown delivery stays visible until the user explicitly sends or removes this entry. */"
      ],
      [
        ".filter((id) => this.#automaticStartBlocked.has(id));",
        ".filter((id) => this.#automaticStartBlocked.has(id) || this.#starting.has(id));"
      ]
    ]
  ],
  "iqtest": [
    "packages/host-runtime/test/app-server-host.external-queue.test.ts",
    [
      [
        "import { describe, expect, it, vi }",
        "import { mkdir } from \"node:fs/promises\";\nimport { describe, expect, it, vi }"
      ],
      [
        "import { formatUiCardsFirstTurnPrompt }",
        "import { ExternalThreadQueue } from \"../src/external-thread-queue.js\";\nimport { FileExternalThreadQueueStore, externalThreadQueuePath } from \"../src/external-thread-queue-store.js\";\nimport { formatUiCardsFirstTurnPrompt }"
      ],
      [
        "describe(\"External Thread follow-up queue\", () => {",
        "describe(\"External Thread follow-up queue\", () => {\nit.each([\"unknown\", \"refused\", \"unwritable\"])(\n  \"protects a queued start across update recovery (%s)\",\n  async (outcome) => {\n    const fixture = createFixture();\n    try {\n      const threadId = await startPiThread(fixture);\n      const session = fixture.adapter.sessions[0];\n      if (!session) throw new Error(\"Missing fake session\");\n      const files = new FileExternalThreadQueueStore(fixture.mappingStoreDirectory);\n      if (outcome === \"unwritable\") {\n        // A directory at the queue file path makes atomic publication fail even as admin.\n        await mkdir(externalThreadQueuePath(fixture.mappingStoreDirectory, threadId), { recursive: true });\n      }\n      const added = await fixture.host.handleClientRequest(\"thread/queue/add\", {\n        threadId,\n        input: text(\"deliver once\"),\n        clientUserMessageId: \"once\",\n      });\n      const { id } = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n      const execute = vi.spyOn(session, \"execute\");\n      let protectedAtDispatch = false;\n      execute.mockImplementationOnce(async () => {\n        const record = (await files.loadAll()).find((row) => row.threadId === threadId);\n        protectedAtDispatch = record?.blockedItemIds?.includes(id) === true;\n        if (outcome === \"unknown\") throw new Error(\"Lost reply\");\n        return { ok: false, error: { code: \"internalError\", message: \"Refused\", retryable: false } };\n      });\n      const result = await fixture.host.handleClientRequest(\"thread/queue/start\", {\n        threadId,\n        queuedSubmissionId: id,\n      });\n      expect(result).toHaveProperty(\"error\");\n      expect(execute).toHaveBeenCalledTimes(outcome === \"unwritable\" ? 0 : 1);\n      expect(protectedAtDispatch).toBe(outcome !== \"unwritable\");\n      if (outcome === \"unwritable\") {\n        expect(result).toMatchObject({ error: { code: -32072, message: \"Cannot save queued input before starting\" } });\n        expect((await fixture.host.clientSnapshot(threadId)).queue?.items).toMatchObject([{ id }]);\n        return;\n      }\n      await closeFixture(fixture);\n      const restored = new ExternalThreadQueue({ persistence: files });\n      const recovery = await restored.loadFromPersistence({ autoResume: true });\n      expect(restored.snapshot(threadId).items).toMatchObject([{ id }]);\n      expect(recovery.autoStartThreadIds).toEqual(outcome === \"unknown\" ? [] : [threadId]);\n      await files.flush();\n    } finally {\n      await stopFixture(fixture);\n    }\n  },\n);\n"
      ]
    ]
  ],
  "iqdoc": [
    "docs/architecture/external-thread-queue.md",
    [
      [
        "- 主进程 Manager 的新轮展示、请求标记和暂停结算见[外部 Thread 的「调整方向」](external-thread-steering.md#主进程-manager-的原生-rpc-路径)。存在其他中断暂停消息时，提交前要求先处理，不能用 resume-all 顺带恢复它。",
        "- 主进程 Manager 的新轮展示、请求标记和暂停结算见[外部 Thread 的「调整方向」](external-thread-steering.md#主进程-manager-的原生-rpc-路径)。存在其他中断暂停消息时，提交前要求先处理，不能用 resume-all 顺带恢复它。\n- 已排队的消息自动推进、手动启动或空闲时立即发送时，Host 在执行前先把该消息的禁止自动启动标记写入当前 Thread 的持久队列。写入失败则不执行。进程在接收确认或队列清理写回前退出时，该消息仍可查看，需人工确认是否已经执行。明确拒绝后保留原有重试规则。"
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
