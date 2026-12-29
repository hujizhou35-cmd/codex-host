import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "revs1qa": [
    "packages/host-runtime/src/external-thread-queue.ts",
    [
      [
        "      .filter((id) => this.#automaticStartBlocked.has(id));\n    for (const taken of this.#persistedSteers.get(threadId) ?? [])",
        "      .filter((id) => this.#automaticStartBlocked.has(id));\n    for (const taken of this.#pendingSteers.get(threadId) ?? [])"
      ],
      [
        "\n  #releaseSteer(threadId: string, taken: TakenSubmission): boolean {\n    if (!this.#persistence) return true;\n    const pending = this.#persistedSteers.get(threadId);\n    if (!pending) return false;\n    const index = pending.indexOf(taken);\n    if (index < 0) return false;\n    pending.splice(index, 1);\n    if (pending.length === 0) this.#persistedSteers.delete(threadId);\n    return true;\n  }\n\n  #withSteers(threadId: string, items: ExternalQueuedSubmission[]): ExternalQueuedSubmission[] {\n    const pending = this.#persistedSteers.get(threadId);\n    if (!pending) return items;\n    // Undo each removal in reverse order to preserve its original queue position.",
        "\n  #removeVisible(threadId: string, index: number, taken?: TakenSubmission): void {\n    const pending = this.#pendingSteers.get(threadId) ?? [];\n    if (taken) {\n      // Equal positions are consecutive hidden entries. The new reservation follows\n      // existing ones at this position, before later slots shift to the left.\n      pending.push(taken);\n      pending.sort((a, b) => a.index - b.index);\n      this.#pendingSteers.set(threadId, pending);\n    }\n    for (const other of pending) if (other.index > index) other.index--;\n  }\n\n  #releaseSteer(threadId: string, taken: TakenSubmission, outcome: \"accept\" | \"restore\"): boolean {\n    const pending = this.#pendingSteers.get(threadId);\n    if (!pending) return false;\n    const index = pending.indexOf(taken);\n    if (index < 0) return false;\n    pending.splice(index, 1);\n    if (outcome === \"restore\") {\n      for (const other of pending.slice(index)) other.index++;\n    }\n    if (pending.length === 0) this.#pendingSteers.delete(threadId);\n    return true;\n  }\n\n  #withSteers(threadId: string, items: ExternalQueuedSubmission[]): ExternalQueuedSubmission[] {\n    const pending = this.#pendingSteers.get(threadId);\n    if (!pending) return items;\n    // Work from the end so inserting an entry never shifts the next insertion point."
      ],
      [
        "  clear(threadId: string): void {\n    this.#persistedSteers.delete(threadId);",
        "  clear(threadId: string): void {\n    this.#pendingSteers.delete(threadId);"
      ],
      [
        "  restore(threadId: string, taken: TakenSubmission): void {\n    if (!this.#releaseSteer(threadId, taken)) return;",
        "  restore(threadId: string, taken: TakenSubmission): void {\n    if (!this.#releaseSteer(threadId, taken, \"restore\")) return;"
      ],
      [
        "    this.#prune(threadId, state);\n    if (this.#persistence) {\n      const pending = this.#persistedSteers.get(threadId) ?? [];\n      pending.push(taken);\n      this.#persistedSteers.set(threadId, pending);\n      this.#persist(threadId);\n    }\n    return taken;\n  }\n\n  acceptSteered(threadId: string, taken: TakenSubmission): void {\n    if (!this.#releaseSteer(threadId, taken)) return;",
        "    this.#prune(threadId, state);\n    this.#removeVisible(threadId, index, taken);\n    this.#persist(threadId);\n    return taken;\n  }\n\n  acceptSteered(threadId: string, taken: TakenSubmission): void {\n    if (!this.#releaseSteer(threadId, taken, \"accept\")) return;"
      ],
      [
        "    this.#automaticStartBlocked.delete(itemId);",
        "    this.#removeVisible(threadId, index);\n    this.#automaticStartBlocked.delete(itemId);"
      ],
      [
        "      // Pending work can outlive the bounded receipt cache, even during startup recovery.\n      const pending = pendingItems.filter(",
        "      // Pending work can outlive the bounded receipt cache, even during startup recovery.\n      // Memory-only queues still use visible entries for receipt lookup.\n      const receiptItems = this.#persistence ? pendingItems : (existingState?.items ?? []);\n      const pending = receiptItems.filter("
      ],
      [
        "  /** Hidden from the live queue while steering, but still part of every on-disk snapshot. */\n  readonly #persistedSteers = new Map<string, TakenSubmission[]>();",
        "  /** Hidden from the live queue while steering, but still part of every on-disk snapshot. */\n  readonly #pendingSteers = new Map<string, TakenSubmission[]>();"
      ],
      [
        "  sourceHostId: string | undefined;",
        "  sourceHostId: string | undefined;\n  /** Number of visible entries preceding this reservation. */"
      ]
    ]
  ],
  "revs1p": [
    "packages/host-runtime/test/external-thread-queue-persistence.test.ts",
    [
      [
        "  it(\"distinguishes autoResume true vs false and respects interrupted/manual thread sets\", async () => {",
        "  it(\"keeps unresolved steering ahead of later work when an earlier item is deleted\", async () => {\n    const dataDir = await makeTempDir();\n    const open = () =>\n      new ExternalThreadQueue({ persistence: new FileExternalThreadQueueStore(dataDir) });\n    const queue = open();\n    const add = (text: string) => queue.add(\"t\", [{ type: \"text\", text }], text);\n    const first = add(\"a\");\n    const middle = add(\"b\");\n    const last = add(\"c\");\n    const taken = queue.takeSteered(\"t\", \"b\", middle.input);\n    if (!taken) throw new Error(\"Missing reservation\");\n    expect(queue.delete(\"t\", first.id)).toBe(true);\n    expect(queue.snapshot(\"t\").items).toEqual([last]);\n    await queue.flush();\n\n    const restarted = open();\n    expect((await restarted.loadFromPersistence({ autoResume: true })).autoStartThreadIds).toEqual(\n      [],\n    );\n    expect(restarted.snapshot(\"t\").items).toEqual([middle, last]);\n    await restarted.flush();\n    queue.restore(\"t\", taken);\n    expect(queue.snapshot(\"t\").items).toEqual([middle, last]);\n    await queue.flush();\n  });\n\n  it(\"distinguishes autoResume true vs false and respects interrupted/manual thread sets\", async () => {"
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
