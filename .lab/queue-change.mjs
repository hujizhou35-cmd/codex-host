import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "equeue": [
    "packages/host-runtime/src/external-thread-queue.ts",
    [
      [
        "  readonly #receipts = new Map<string, ExternalQueuedSubmission>();",
        "  readonly #receipts = new Map<string, ExternalQueuedSubmission | null>();"
      ],
      [
        "      const items = record.items.map((item) => structuredClone(item));",
        "      const items = record.items.map((item) => structuredClone(item));\n      // A retry can arrive after the queue was saved but before the client got its receipt.\n      // Never choose between multiple persisted submissions with the same client identity.\n      for (const item of items) {\n        const key = this.#receiptKey(record.threadId, item.clientUserMessageId);\n        this.#rememberReceipt(key, this.#receipts.has(key) ? null : item);\n      }"
      ],
      [
        "      const existing = this.#receipts.get(this.#receiptKey(threadId, clientUserMessageId));",
        "      const existing = this.#receipts.get(this.#receiptKey(threadId, clientUserMessageId));\n      if (existing === null)\n        throw new ExternalQueueError(-32602, \"Queued message identity is ambiguous\");"
      ],
      [
        "    if (clientUserMessageId) {\n      this.#receipts.set(this.#receiptKey(threadId, clientUserMessageId), item);\n      if (this.#receipts.size > 256) {\n        const oldest = this.#receipts.keys().next();\n        if (!oldest.done) this.#receipts.delete(oldest.value);\n      }\n    }",
        "    if (clientUserMessageId) {\n      this.#rememberReceipt(this.#receiptKey(threadId, clientUserMessageId), item);\n    }"
      ],
      [
        "  #receiptKey(threadId: string, clientUserMessageId: string): string {",
        "  #rememberReceipt(key: string, item: ExternalQueuedSubmission | null): void {\n    this.#receipts.set(key, item);\n    if (this.#receipts.size > 256) {\n      const oldest = this.#receipts.keys().next();\n      if (!oldest.done) this.#receipts.delete(oldest.value);\n    }\n  }\n\n  #receiptKey(threadId: string, clientUserMessageId: string): string {"
      ]
    ]
  ],
  "persist": [
    "packages/host-runtime/test/external-thread-queue-persistence.test.ts",
    [
      [
        "    // Emptying the queue deletes the file on disk.",
        "    const retry = queue2.add(\"ext/thread:1\", [{ type: \"text\", text: \"first edited\" }], \"msg-1\");\n    await queue2.flush();\n    expect(retry.id).toBe(first.id);\n    expect(() => queue2.add(\"ext/thread:1\", [{ type: \"text\", text: \"first\" }], \"msg-1\")).toThrow(\n      \"different input\",\n    );\n\n    // Emptying the queue deletes the file on disk."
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
  if(readFileSync(path,"utf8").replaceAll("\r\n","\n")!==(reset?s:base))throw Error("Checkout is unexpected "+path);
  writeFileSync(path,reset?base:s);
}
