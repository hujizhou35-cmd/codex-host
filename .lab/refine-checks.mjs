import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "r88n": [
    "packages/web-server/src/project-notes.ts",
    [
      [
        "          (? IS NULL OR seq < (SELECT seq FROM notes WHERE project=? AND source=? AND id=?))",
        "          (? IS NULL OR seq < (\n            SELECT seq FROM notes\n            WHERE ((project=? AND source=?) OR (project IS NULL AND source IS NULL)) AND id=?\n          ))"
      ],
      [
        "      const source = input.sourceThreadId;",
        "      const source = input.sourceThreadId;\n      // Deletion clears the scope but preserves the cursor's UUID and sequence.\n      // Only the outer, scoped query can return note contents."
      ]
    ]
  ],
  "r88t": [
    "packages/web-server/test/project-notes.test.ts",
    [
      [
        "\nit(\"rechecks local grants",
        "\nit(\"continues past a deleted page boundary without losing scope\", async (t) => {\n  const { call, connect, snapshot } = fixture(t);\n  const oldest = create();\n  assert.ok((await call(oldest)).ok);\n  for (let i = 0; i < 20; i++) assert.ok((await call(create())).ok);\n  const page = await call(read);\n  assert.ok(page.ok);\n  const { before } = page.value as { before: string };\n  assert.ok(before);\n  const next = { ...read, before };\n  const other = connect();\n  assert.deepEqual(\n    await other({ op: \"delete\", confirmed: true, workspaceId, threadId: oldest.threadId, id: before }),\n    { ok: true, value: { deleted: true } },\n  );\n  assert.ok((await other(create())).ok);\n  const remaining = await call(next);\n  assert.ok(remaining.ok);\n  const { items } = remaining.value as { items: { id: string }[] };\n  assert.deepEqual(items.map(({ id }) => id), [oldest.id]);\n  snapshot.assignments[oldest.threadId] = \"q\";\n  assert.equal((await call(next)).ok, false);\n});\n\nit(\"rechecks local grants"
      ]
    ]
  ],
  "r88q": [
    "packages/host-runtime/test/app-server-host.external-queue.test.ts",
    [
      [
        "  FileExternalThreadQueueStore,\n  externalThreadQueuePath,",
        "  FileExternalThreadQueueStore,\n  type PersistedExternalThreadQueue,\n  externalThreadQueuePath,"
      ],
      [
        "    const flush = vi.fn(async (_threadId?: string) => {});\n    const save = vi.fn();\n    const queue = new ExternalThreadQueue({\n      persistence: { loadAll: async () => [], save, flush },\n    });\n    const item = queue.add(\"thread\", text(\"send once\"));\n    const guard = queue.guardStart(\"thread\", item.id);\n    await guard.prepare();\n    guard.dispatch();\n    save.mockClear();\n    flush.mockClear().mockRejectedValue(new Error(\"Disk full\"));\n    await expect(Promise.resolve(guard.failed(true))).rejects.toMatchObject({ code: -32072 });\n    expect(save).toHaveBeenCalledTimes(2);\n    expect(flush.mock.calls).toEqual([[\"thread\"], [\"thread\"]]);\n",
        "    const failedWrites: (PersistedExternalThreadQueue | null | undefined)[] = [];\n    let pending: PersistedExternalThreadQueue | null | undefined;\n    let full = false;\n    const queue = new ExternalThreadQueue({\n      persistence: {\n        loadAll: async () => [],\n        save: (_, record) => {\n          pending = structuredClone(record);\n        },\n        flush: async (threadId) => {\n          const record = pending;\n          pending = undefined;\n          if (full) {\n            failedWrites.push(threadId === \"thread\" ? record : undefined);\n            throw new Error(\"Disk full\");\n          }\n        },\n      },\n    });\n    const item = queue.add(\"thread\", text(\"send once\"));\n    const guard = queue.guardStart(\"thread\", item.id);\n    await guard.prepare();\n    guard.dispatch();\n    full = true;\n    await expect(Promise.resolve(guard.failed(true))).rejects.toMatchObject({ code: -32072 });\n    const released = { version: 1, threadId: \"thread\", items: [item], pausedReason: null };\n    expect(failedWrites).toEqual([released, released]);\n"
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
