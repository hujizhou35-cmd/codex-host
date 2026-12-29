import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "s1qa": [
    "packages/host-runtime/src/external-thread-queue.ts",
    [
      [
        "  readonly #automaticStartBlocked = new Set<string>();",
        "  readonly #automaticStartBlocked = new Set<string>();\n  /** Hidden from the live queue while steering, but still part of every on-disk snapshot. */\n  readonly #persistedSteers = new Map<string, TakenSubmission[]>();"
      ],
      [
        "  async flush(): Promise<void> {\n    await this.#persistence?.flush();",
        "  async flush(threadId?: string): Promise<void> {\n    await this.#persistence?.flush(threadId);"
      ],
      [
        "    const existingState = this.#states.get(threadId);\n    if (clientUserMessageId) {",
        "    const existingState = this.#states.get(threadId);\n    const pendingItems = this.#withSteers(threadId, existingState?.items ?? []);\n    if (clientUserMessageId) {"
      ],
      [
        "      const pending = existingState?.items.filter(",
        "      const pending = pendingItems.filter("
      ],
      [
        "(pending?.length ?? 0) > 1",
        "pending.length > 1"
      ],
      [
        "const existing = pending?.[0] ?? cached;",
        "const existing = pending[0] ?? cached;"
      ],
      [
        "    if ((existingState?.items.length ?? 0) >= MAX_QUEUED_SUBMISSIONS)",
        "    if (pendingItems.length >= MAX_QUEUED_SUBMISSIONS)"
      ],
      [
        "    this.#automaticStartBlocked.delete(item.id);\n    state.items.splice(index, 1);\n    this.#prune(threadId, state);\n    this.#persist(threadId);\n    return {",
        "    const taken = {"
      ],
      [
        "      automaticStartAllowed,\n    };\n  }\n\n  acceptSteered",
        "      automaticStartAllowed,\n    };\n    this.#automaticStartBlocked.delete(item.id);\n    state.items.splice(index, 1);\n    this.#prune(threadId, state);\n    if (this.#persistence) {\n      const pending = this.#persistedSteers.get(threadId) ?? [];\n      pending.push(taken);\n      this.#persistedSteers.set(threadId, pending);\n      this.#persist(threadId);\n    }\n    return taken;\n  }\n\n  acceptSteered"
      ],
      [
        "    // Desktop may acknowledge removal after the accepted input has completed.",
        "    if (!this.#releaseSteer(threadId, taken)) return;\n    this.#persist(threadId);\n    // Desktop may acknowledge removal after the accepted input has completed."
      ],
      [
        "  restore(threadId: string, taken: TakenSubmission): void {",
        "  restore(threadId: string, taken: TakenSubmission): void {\n    if (!this.#releaseSteer(threadId, taken)) return;"
      ],
      [
        "  clear(threadId: string): void {",
        "  clear(threadId: string): void {\n    this.#persistedSteers.delete(threadId);"
      ],
      [
        "  #buildPersistedRecord(",
        "  #releaseSteer(threadId: string, taken: TakenSubmission): boolean {\n    if (!this.#persistence) return true;\n    const pending = this.#persistedSteers.get(threadId);\n    if (!pending) return false;\n    const index = pending.indexOf(taken);\n    if (index < 0) return false;\n    pending.splice(index, 1);\n    if (pending.length === 0) this.#persistedSteers.delete(threadId);\n    return true;\n  }\n\n  #withSteers(threadId: string, items: ExternalQueuedSubmission[]): ExternalQueuedSubmission[] {\n    const pending = this.#persistedSteers.get(threadId);\n    if (!pending) return items;\n    // Undo each removal in reverse order to preserve its original queue position.\n    const snapshot = items.slice();\n    for (const taken of pending.toReversed()) snapshot.splice(taken.index, 0, taken.submission);\n    return snapshot;\n  }\n\n  #buildPersistedRecord("
      ],
      [
        "      .filter((id) => this.#automaticStartBlocked.has(id));\n    return {\n      version: EXTERNAL_THREAD_QUEUE_STORE_VERSION,\n      threadId,\n      items,",
        "      .filter((id) => this.#automaticStartBlocked.has(id));\n    for (const taken of this.#persistedSteers.get(threadId) ?? [])\n      blockedItemIds.push(taken.submission.id);\n    return {\n      version: EXTERNAL_THREAD_QUEUE_STORE_VERSION,\n      threadId,\n      items: this.#withSteers(threadId, items),"
      ],
      [
        "    if (!state || state.items.length === 0) {\n      this.#persistence.save(threadId, null);\n      return;\n    }\n    this.#persistence.save(\n      threadId,\n      this.#buildPersistedRecord(threadId, state.items, state.pausedReason),\n    );",
        "    const record = this.#buildPersistedRecord(\n      threadId,\n      state?.items ?? [],\n      state?.pausedReason ?? null,\n    );\n    this.#persistence.save(threadId, record.items.length ? record : null);"
      ]
    ]
  ],
  "s1qs": [
    "packages/host-runtime/src/external-thread-queue-store.ts",
    [
      [
        "  flush(): Promise<void>;",
        "  flush(threadId?: string): Promise<void>;"
      ],
      [
        "  async flush(): Promise<void> {\n    while (this.#writes.size > 0) {",
        "  async flush(threadId?: string): Promise<void> {\n    if (threadId !== undefined) {\n      // Admission for one Thread must not wait on unrelated writes or their failures.\n      await this.#writes.get(threadId)?.running;\n      if (this.#lastErrors.has(threadId)) throw this.#lastErrors.get(threadId);\n      return;\n    }\n    while (this.#writes.size > 0) {"
      ]
    ]
  ],
  "s1st": [
    "packages/host-runtime/src/external-turn-steering.ts",
    [
      [
        "    beforeQueueAdvance?: () => void,\n  ): Promise<ExternalSteerStarted> {",
        "    beforeQueueAdvance?: () => void,\n    beforeDelivery?: () => Promise<void>,\n  ): Promise<ExternalSteerStarted> {"
      ],
      [
        "      const result = this.#deliver(thread, input, start, insert, beforeQueueAdvance);",
        "      const result = this.#deliver(\n        thread,\n        input,\n        start,\n        insert,\n        beforeQueueAdvance,\n        beforeDelivery,\n      );"
      ],
      [
        "    beforeQueueAdvance: (() => void) | undefined,\n  ): Promise<ExternalSteerStarted> {\n    const delivery =",
        "    beforeQueueAdvance: (() => void) | undefined,\n    beforeDelivery: (() => Promise<void>) | undefined,\n  ): Promise<ExternalSteerStarted> {\n    const delivery ="
      ],
      [
        "      if (typeof candidate === \"string\" && !this.admission) return deliver(candidate);",
        "      if (typeof candidate === \"string\" && !this.admission && !beforeDelivery)\n        return deliver(candidate);"
      ],
      [
        "        if (failureReason) throw failureReason;\n        if (await this.admission?.sharedHarnessDisabled(thread))",
        "        if (failureReason) throw failureReason;\n        if (beforeDelivery) {\n          try {\n            await beforeDelivery();\n          } catch {\n            throw new ExternalSteerError(-32074, \"Cannot save queued input before steering\", true);\n          }\n        }\n        if (await this.admission?.sharedHarnessDisabled(thread))"
      ]
    ]
  ],
  "nApp": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "            })()\n          : undefined,\n      );\n      accepted = true;",
        "            })()\n          : undefined,\n        queued ? () => this.#externalQueue.flush(thread.id) : undefined,\n      );\n      accepted = true;"
      ]
    ]
  ],
  "s1p": [
    "packages/host-runtime/test/external-thread-queue-persistence.test.ts",
    [
      [
        "  it(\"distinguishes autoResume true vs false and respects interrupted/manual thread sets\", async () => {",
        "  it(\"keeps queued steering recoverable without automatic replay until acceptance\", async () => {\n    const dataDir = await makeTempDir();\n    const open = () =>\n      new ExternalThreadQueue({ persistence: new FileExternalThreadQueueStore(dataDir) });\n    const queue = open();\n    const input = [{ type: \"text\", text: \"once\" }];\n    const item = queue.add(\"thread\", input, \"client\", undefined, \"source\");\n    const taken = queue.takeSteered(\"thread\", \"client\", input);\n    if (!taken) throw new Error(\"Missing reservation\");\n    expect(queue.has(\"thread\")).toBe(false);\n    const next = queue.add(\"thread\", [{ type: \"text\", text: \"later\" }]);\n    await queue.flush(\"thread\");\n\n    const restart = open();\n    const loaded = await restart.loadFromPersistence({ autoResume: true });\n    expect(loaded.autoStartThreadIds).toEqual([]);\n    expect(restart.snapshot(\"thread\")).toEqual({\n      items: [item, next],\n      pausedReason: \"outcome-unknown\",\n    });\n    expect(restart.add(\"thread\", input, \"client\").id).toBe(item.id);\n    expect(restart.canStartAutomatically(\"thread\")).toBe(false);\n    await restart.flush();\n\n    queue.acceptSteered(\"thread\", taken);\n    await queue.flush();\n    const accepted = open();\n    expect((await accepted.loadFromPersistence({ autoResume: true })).autoStartThreadIds).toEqual([\n      \"thread\",\n    ]);\n    expect(accepted.snapshot(\"thread\").items).toEqual([next]);\n    await accepted.flush();\n  });\n\n  it(\"distinguishes autoResume true vs false and respects interrupted/manual thread sets\", async () => {"
      ]
    ]
  ],
  "s1doc": [
    "docs/architecture/external-thread-queue.md",
    [
      [
        "- 队列只存在于 Host 进程内存，Host 重启后丢失；Harness Session 不持有排队输入。Web 的 `turn/start { delivery: \"queue\" }` 与 Desktop 的 `thread/queue/add` 写入同一队列。",
        "- 主 Host 配置文件持久化时，Web 的 `turn/start { delivery: \"queue\" }` 与 Desktop 的 `thread/queue/add` 写入同一队列。普通重启暂停恢复的队列。允许自动继续的更新重启仍须检查每项的自动启动限制。未配置持久化的队列只保留在进程内。\n- 引导已排队的消息时，Host 在交付前先将该条目以禁止自动启动的状态保存到所属 Thread 的队列文件。保存失败时不交付。若进程在确认写回前退出，恢复的消息保留原编号，需人工核对是否已送达。确认接受后移除，明确拒绝后恢复原状态。"
      ]
    ]
  ],
  "qsteer": [
    "packages/host-runtime/test/external-turn-steering.test.ts",
    [
      [
        "  it(\"retains an unknown receipt so retrying the same identity cannot send it twice\", async () => {",
        "  it(\"waits for persistence and releases a failed steering reservation\", async () => {\n    const f = fixture();\n    f.thread.session.capabilities.steer = true;\n    const saved = Promise.withResolvers<void>();\n    const send = () =>\n      f.coordinator.run(f.thread, f.params, f.start, f.insert, undefined, () => saved.promise);\n    const first = send();\n    expect(send()).toBe(first);\n    await Promise.resolve();\n    expect(f.insert).not.toHaveBeenCalled();\n    saved.reject(new Error(\"private queue path\"));\n    await expect(first).rejects.toMatchObject({\n      code: -32074,\n      message: \"Cannot save queued input before steering\",\n      notStarted: true,\n    });\n    expect(f.coordinator.hasPending()).toBe(false);\n    expect(f.insert).not.toHaveBeenCalled();\n    expect(f.execute).not.toHaveBeenCalled();\n    await expect(\n      f.coordinator.run(f.thread, f.params, f.start, f.insert, undefined, async () => {}),\n    ).resolves.toMatchObject({ delivery: \"activeTurn\" });\n    expect(f.insert).toHaveBeenCalledOnce();\n  });\n\n  it(\"retains an unknown receipt so retrying the same identity cannot send it twice\", async () => {"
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
