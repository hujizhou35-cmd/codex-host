import {readFileSync,writeFileSync} from 'node:fs'
const changes={
  "equeue": [
    "packages/host-runtime/src/external-thread-queue.ts",
    "    if (clientUserMessageId) {\n      const existing = this.#receipts.get(this.#receiptKey(threadId, clientUserMessageId));\n      if (existing) {\n        if (\n          !sameInput(existing.input, input) ||\n          JSON.stringify(existing.presentationInput) !== JSON.stringify(presentationInput ?? null)\n        )\n          throw new Error(\"Message ID was already used with different input\");\n        return structuredClone(existing);\n      }\n    }\n    const existingState = this.#states.get(threadId);\n",
    "    const existingState = this.#states.get(threadId);\n    if (clientUserMessageId) {\n      // Pending items outlive the bounded in-memory receipt cache, including across restarts.\n      const existing =\n        this.#receipts.get(this.#receiptKey(threadId, clientUserMessageId)) ??\n        existingState?.items.find((item) => item.clientUserMessageId === clientUserMessageId);\n      if (existing) {\n        if (\n          !sameInput(existing.input, input) ||\n          JSON.stringify(existing.presentationInput) !== JSON.stringify(presentationInput ?? null)\n        )\n          throw new Error(\"Message ID was already used with different input\");\n        return structuredClone(existing);\n      }\n    }\n"
  ],
  "persist": [
    "packages/host-runtime/test/external-thread-queue-persistence.test.ts",
    "    // Emptying the queue deletes the file on disk.",
    "    const retry = queue2.add(\"ext/thread:1\", [{ type: \"text\", text: \"first edited\" }], \"msg-1\");\n    await queue2.flush();\n    expect(retry.id).toBe(first.id);\n    expect(() => queue2.add(\"ext/thread:1\", [{ type: \"text\", text: \"first\" }], \"msg-1\")).toThrow(\n      \"different input\",\n    );\n\n    // Emptying the queue deletes the file on disk."
  ]
}
for(const key of process.argv.slice(2)){
  const back=key.startsWith('-')
  const [file,a,b]=changes[back?key.slice(1):key]
  const source=readFileSync(file,'utf8').replaceAll('\r\n','\n')
  const from=back?b:a
  if(source.split(from).length!==2)throw Error("unexpected baseline "+file)
  writeFileSync(file,source.replace(from,back?a:b))
}
