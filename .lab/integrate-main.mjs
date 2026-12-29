import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "z84ch": [
    "packages/host-runtime/src/app-server-host.ts",
    [
      [
        "        if (!guard.failed(refused)) throw error;",
        "        if (!(await guard.failed(refused))) throw error;"
      ],
      [
        "      if (error instanceof ExternalCommandError || error instanceof ExternalSteerError) throw error;",
        "      if (\n        error instanceof ExternalCommandError ||\n        error instanceof ExternalSteerError ||\n        error instanceof ExternalQueueError\n      )\n        throw error;"
      ],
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
  ],
  "z84ct": [
    "packages/host-runtime/test/app-server-host.queue-admission.test.ts",
    [
      [
        "      }),\n    ).toMatchObject({ error: { code: -32074 } });",
        "      }),\n    ).toMatchObject({ error: { code: -32074 } });\n    expect(checkpoint).toEqual([item.id]);"
      ],
      [
        "    const item = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n    execute.mockRejectedValueOnce(new Error(\"Native input outcome is unknown\"));",
        "    const item = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n    const files = new FileExternalThreadQueueStore(fixture.mappingStoreDirectory);\n    let checkpoint: string[] | undefined;\n    execute.mockImplementationOnce(async () => {\n      checkpoint = (await files.loadAll()).find((row) => row.threadId === threadId)?.blockedItemIds;\n      throw new Error(\"Native input outcome is unknown\");\n    });"
      ],
      [
        "it(\"retains an unknown send-now entry for deletion without automatically resending it\", async () => {",
        "it(\"keeps the input queued if send-now cannot write its checkpoint\", async () => {\n  const fixture = createFixture();\n  fixture.adapter.supportsSteer = true;\n  try {\n    const threadId = await startPiThread(fixture);\n    await startPiTurn(fixture, threadId);\n    const session = fixture.adapter.sessions[0];\n    if (!session) throw new Error(\"Missing fake session\");\n    const execute = vi.spyOn(session, \"execute\");\n    // A directory at the queue file path rejects atomic replacement on every platform.\n    await mkdir(externalThreadQueuePath(fixture.mappingStoreDirectory, threadId), {\n      recursive: true,\n    });\n    const added = await fixture.host.handleClientRequest(\"thread/queue/add\", {\n      threadId,\n      input: text(\"send once\"),\n      clientUserMessageId: \"once\",\n    });\n    const { id } = (added.result as { queuedSubmission: { id: string } }).queuedSubmission;\n    const reply = await fixture.host.handleClientRequest(\"codexhost/thread/queue/send-now\", {\n      threadId,\n      itemId: id,\n    });\n    expect(reply).toMatchObject({\n      error: { code: -32074, message: \"Cannot save queued input before steering\" },\n    });\n    expect(execute).not.toHaveBeenCalled();\n    expect((await fixture.host.clientSnapshot(threadId)).queue).toMatchObject({\n      items: [{ id }],\n      pausedReason: null,\n    });\n  } finally {\n    await stopFixture(fixture);\n  }\n});\n\nit(\"retains an unknown send-now entry for deletion without automatically resending it\", async () => {"
      ],
      [
        "import { expect, it, vi } from \"vitest\";\nimport type { JsonObject } from \"@codexhost/protocol-core\";\n\nimport {",
        "import { mkdir } from \"node:fs/promises\";\nimport { expect, it, vi } from \"vitest\";\nimport type { JsonObject } from \"@codexhost/protocol-core\";\n\nimport {\n  FileExternalThreadQueueStore,\n  externalThreadQueuePath,\n} from \"../src/external-thread-queue-store.js\";\nimport {"
      ]
    ]
  ],
  "z84cd": [
    "docs/architecture/external-thread-queue.md",
    [
      [
        "- 引导已排队的消息时，Host 在交付前先将该条目",
        "- Desktop 引导已排队的消息或 Web 在运行中点击“继续队列”（`send-now`）时，Host 在交付前先将该条目"
      ]
    ]
  ],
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
  ],
  "zs7Main": [
    "packages/web-server/src/main.ts",
    [
      [
        "import { nativeProjectCommands } from \"./ch-project-commands.ts\";",
        "import { nativeProjectCommands } from \"./ch-project-commands.ts\";\nimport { registerProjectNotes } from \"./project-notes.ts\";"
      ],
      [
        "const displayDirectory = resolve(\n  values[\"ch-data\"] ??\n    (values[\"ch-control-directory\"]\n      ? dirname(resolve(values[\"ch-control-directory\"]))\n      : join(homedir(), \".codexhost\")),\n);\n",
        ""
      ],
      [
        "const dataRoot = resolve(\n  values.data ??\n    defaultWebDataDirectory(\n      values[\"ch-data\"] ??\n        (values[\"ch-control-directory\"]\n          ? dirname(resolve(values[\"ch-control-directory\"]))\n          : undefined),\n    ),\n);",
        "const displayDirectory = resolve(\n  values[\"ch-data\"] ??\n    (values[\"ch-control-directory\"]\n      ? dirname(resolve(values[\"ch-control-directory\"]))\n      : join(homedir(), \".codexhost\")),\n);\nconst dataRoot = resolve(values.data ?? defaultWebDataDirectory(displayDirectory));"
      ],
      [
        "    dataDirectory: resolve(\n      values[\"ch-data\"] ??\n        (values[\"ch-control-directory\"]\n          ? dirname(resolve(values[\"ch-control-directory\"]))\n          : join(homedir(), \".codexhost\")),\n    ),",
        "    dataDirectory: displayDirectory,"
      ],
      [
        "remoteSessions.setHiddenGroupVisibilityProvider(() => groups.sidebarVisibility());",
        "remoteSessions.setHiddenGroupVisibilityProvider(() => groups.sidebarVisibility());\nif (auth && !values[\"ch-cdp\"] && !values[\"safe-mode\"])\n  registerProjectNotes(rpc, {\n    dataRoot,\n    displayDirectory,\n    chControlDirectory,\n    codexHome: values[\"ch-codex-home\"],\n    host: chHost,\n    sessions,\n    workspaces,\n    groups,\n  });"
      ]
    ]
  ],
  "zs7Session": [
    "packages/web-server/src/ch-sessions.ts",
    [
      [
        "  private async readThread(id: string) {",
        "  async readThread(id: string) {"
      ]
    ]
  ],
  "s8remote": [
    "packages/web-server/src/remote-sessions.ts",
    [
      [
        "    rpc.routeSessions(async (method, args, next) => {\n      if (method === WATCH_SETS_LIST_METHOD) return next();",
        "    rpc.routeSessions(async (method, args, next) => {\n      if (method === WATCH_SETS_LIST_METHOD || method === \"codexhost/projectNotes\") return next();"
      ]
    ]
  ],
  "s9groups": [
    "packages/web-server/src/groups.ts",
    [
      [
        "  /** Cached sidebar member visibility across local and remote group rooms. */",
        "  /** Sensitive reads must not rely on having received every invalidation. */\n  async refreshLocalSidebarVisibility(): Promise<WebGroupsSidebarVisibility | undefined> {\n    const seq = this.visibility.beginRead();\n    const rooms = await this.readLocalRooms();\n    if (rooms === undefined) return undefined;\n    this.visibility.applyLocal(seq, rooms);\n    return this.visibility.snapshot();\n  }\n\n  /** Cached sidebar member visibility across local and remote group rooms. */"
      ]
    ]
  ],
  "zs6UIndex": [
    "apps/web-ui/packages/client/ui-codexhost/src/client/index.ts",
    [
      [
        "import { watchLocalRemoteAccessShortcut } from \"./local-web-access.ts\";",
        "import { watchLocalRemoteAccessShortcut } from \"./local-web-access.ts\";\nimport { registerProjectNotes } from \"./project-notes.tsx\";"
      ],
      [
        "        watchLocalRemoteAccessShortcut(() =>\n          scope.slots.inject(\"sidebar.primary.action\", () =>\n            scope.slots.register(\n              {\n                name: \"sidebar.primary.action\",\n                id: \"codexhost-remote-access\",\n                order: 10,\n                label: () => t(\"remoteAccess\"),\n                locale: NS,\n                inject: (): RemoteAccessActionFace => ({\n                  openSection: (id) => scope.settingsNavigation.openSection(id),\n                }),\n              },\n              RemoteAccessAction,\n            ),\n          ),\n        ),",
        "        watchLocalRemoteAccessShortcut(() => {\n          const removeShortcut = scope.slots.inject(\"sidebar.primary.action\", () =>\n            scope.slots.register(\n              {\n                name: \"sidebar.primary.action\",\n                id: \"codexhost-remote-access\",\n                order: 10,\n                label: () => t(\"remoteAccess\"),\n                locale: NS,\n                inject: (): RemoteAccessActionFace => ({\n                  openSection: (id) => scope.settingsNavigation.openSection(id),\n                }),\n              },\n              RemoteAccessAction,\n            ),\n          );\n          const removeNotes = registerProjectNotes(scope);\n          return () => {\n            removeNotes();\n            removeShortcut();\n          };\n        }),"
      ]
    ]
  ],
  "s7api": [
    "apps/web-ui/packages/client/ui-codexhost/src/client/api.ts",
    [
      [
        "export const realtimeVoiceApi = {",
        "export interface ProjectNote {\n  readonly id: string;\n  readonly text: string;\n  readonly kind: \"decision\" | \"summary\";\n  readonly savedAt: number;\n}\n\nexport interface ProjectNotesPage {\n  readonly items: readonly ProjectNote[];\n  readonly before?: string;\n}\n\nexport interface NoteSource {\n  readonly workspaceId: string;\n  readonly threadId: string;\n}\n\nconst notesMethod = \"codexhost/projectNotes\";\nexport const projectNotesApi = {\n  list: (scope: NoteSource, sourceThreadId: string, signal: AbortSignal, before?: string) =>\n    call<ProjectNotesPage>(\n      notesMethod,\n      { ...scope, op: \"list\", sourceThreadId, before },\n      { signal },\n    ),\n  save: (scope: NoteSource, note: Omit<ProjectNote, \"savedAt\">, signal: AbortSignal) =>\n    call<{ saved: boolean }>(\n      notesMethod,\n      { ...scope, ...note, op: \"save\", confirmed: true },\n      { signal },\n    ),\n  delete: (scope: NoteSource, id: string, signal: AbortSignal) =>\n    call<{ deleted: boolean }>(\n      notesMethod,\n      { ...scope, id, op: \"delete\", confirmed: true },\n      { signal },\n    ),\n};\n\nexport const realtimeVoiceApi = {"
      ]
    ]
  ],
  "zs7en": [
    "apps/web-ui/packages/client/ui-codexhost/src/client/locales/en.json",
    [
      [
        "  \"projectlessWorkspace.cancel\":",
        "  \"projectNotes.cancel\": \"Cancel\",\n  \"projectNotes.close\": \"Close\",\n  \"projectNotes.confirmDelete\": \"Delete this note for everyone with access to this project?\",\n  \"projectNotes.confirmSave\": \"Save this text for other conversations with access to this source?\",\n  \"projectNotes.decision\": \"Decision\",\n  \"projectNotes.delete\": \"Delete\",\n  \"projectNotes.deleted\": \"Note deleted.\",\n  \"projectNotes.edit\": \"Edit\",\n  \"projectNotes.empty\": \"No notes from this conversation.\",\n  \"projectNotes.failed\": \"Couldn’t verify access or finish the request. Check the source before retrying.\",\n  \"projectNotes.kind\": \"Type\",\n  \"projectNotes.load\": \"View notes\",\n  \"projectNotes.new\": \"New note\",\n  \"projectNotes.next\": \"Older notes\",\n  \"projectNotes.note\": \"Text to save\",\n  \"projectNotes.policy\": \"Only text you confirm is stored locally. Notes are never added to prompts. Avoid sensitive information.\",\n  \"projectNotes.read\": \"Browse\",\n  \"projectNotes.review\": \"Review\",\n  \"projectNotes.save\": \"Confirm save\",\n  \"projectNotes.saved\": \"Note saved.\",\n  \"projectNotes.source\": \"Source conversation\",\n  \"projectNotes.summary\": \"Summary\",\n  \"projectNotes.thisSource\": \"{title} (current)\",\n  \"projectNotes.title\": \"Project notes\",\n  \"projectNotes.untitled\": \"Untitled conversation\",\n  \"projectNotes.working\": \"Working…\",\n  \"projectlessWorkspace.cancel\":"
      ]
    ]
  ],
  "zs7zh": [
    "apps/web-ui/packages/client/ui-codexhost/src/client/locales/zh.json",
    [
      [
        "  \"projectlessWorkspace.cancel\":",
        "  \"projectNotes.cancel\": \"取消\",\n  \"projectNotes.close\": \"关闭\",\n  \"projectNotes.confirmDelete\": \"删除这条记录后，本项目中有权限的对话都将无法再查阅它。确认删除吗？\",\n  \"projectNotes.confirmSave\": \"确认保存这段文字，供本项目内有权查看来源的其他对话查阅吗？\",\n  \"projectNotes.decision\": \"决定\",\n  \"projectNotes.delete\": \"删除\",\n  \"projectNotes.deleted\": \"记录已删除。\",\n  \"projectNotes.edit\": \"继续编辑\",\n  \"projectNotes.empty\": \"这个对话还没有保存记录。\",\n  \"projectNotes.failed\": \"无法核实权限或完成操作。请先查看来源记录，再决定是否重试。\",\n  \"projectNotes.kind\": \"类型\",\n  \"projectNotes.load\": \"查看记录\",\n  \"projectNotes.new\": \"新增记录\",\n  \"projectNotes.next\": \"更早的记录\",\n  \"projectNotes.note\": \"待保存的内容\",\n  \"projectNotes.policy\": \"仅在本机保存你确认的文字，不会自动发给助手。请勿填写敏感信息。\",\n  \"projectNotes.read\": \"查阅\",\n  \"projectNotes.review\": \"核对内容\",\n  \"projectNotes.save\": \"确认保存\",\n  \"projectNotes.saved\": \"记录已保存。\",\n  \"projectNotes.source\": \"来源对话\",\n  \"projectNotes.summary\": \"摘要\",\n  \"projectNotes.thisSource\": \"{title}（当前）\",\n  \"projectNotes.title\": \"项目记忆\",\n  \"projectNotes.untitled\": \"未命名对话\",\n  \"projectNotes.working\": \"处理中…\",\n  \"projectlessWorkspace.cancel\":"
      ]
    ]
  ],
  "zs9wd": [
    "docs/product/standalone-web.md",
    [
      [
        "## 原生权限与会话标识",
        "## 项目记忆\n\n在本机完成身份验证的独立 Web 界面中，打开原生项目内普通对话的侧栏菜单，选择「项目记忆」。点「新增记录」后手动输入一条决定或摘要（最多 2,000 个 UTF-16 代码单元），核对后确认保存。来源固定为打开菜单的对话。查看时选择同一项目中已载入的来源，再点「查看记录」。每页最多 20 条。要撤销分享，请从来源对话进入，确认删除。\n\n- 仅在请求时核对当前对话、来源对话与原生项目的归属及可见性。仅有相同目录不能授权。主机离线、归属不明确、来源已归档、远程连接或项目访客均无法查阅。项目发生变化时，记录不随对话迁移。恢复原有可见性和归属后可再次访问，移出项目前可先删除记录。\n- 记录独立保存在 Web 数据目录的 `project-notes-v1/`，按本机和 Host 配置隔离。该文件为本地明文，请勿保存敏感信息。不会从对话正文提取内容，不会自动附加到消息、交接或模型输入，也不进入作品库。删除清除正文、类别、时间和关联，只保留无内容的请求编号和序号以防止重复写回。删除无法收回已阅读的内容或清理外部备份。\n- 关闭窗口可能与保存或删除同时发生。如连接中断，请从来源重新查阅后再决定是否重试。\n\n## 原生权限与会话标识"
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
