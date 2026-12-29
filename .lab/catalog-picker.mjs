import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "s5Renderer": [
    "packages/renderer-extension/src/renderer-composer-dom.ts",
    [
      [
        "  hidden: HTMLElement[\"hidden\"];\n  ariaHidden: string | null;",
        "  // Only record attributes actually changed by the extension while substituting a picker.\n  hidden?: HTMLElement[\"hidden\"];\n  ariaHidden?: string | null;"
      ],
      [
        "    hidden: element.hidden,\n    ariaHidden: element.getAttribute(\"aria-hidden\"),\n",
        ""
      ],
      [
        "  if (state.element.hidden !== state.hidden) state.element.hidden = state.hidden;\n  if (state.element.getAttribute(\"aria-hidden\") !== state.ariaHidden) {\n    if (state.ariaHidden === null) state.element.removeAttribute(\"aria-hidden\");\n    else state.element.setAttribute(\"aria-hidden\", state.ariaHidden);\n  }",
        "  if (state.hidden !== undefined) {\n    if (state.element.hidden === true) state.element.hidden = state.hidden;\n    delete state.hidden;\n  }\n  if (state.ariaHidden !== undefined) {\n    if (state.element.getAttribute(\"aria-hidden\") === \"true\") {\n      if (state.ariaHidden === null) state.element.removeAttribute(\"aria-hidden\");\n      else state.element.setAttribute(\"aria-hidden\", state.ariaHidden);\n    }\n    delete state.ariaHidden;\n  }"
      ],
      [
        "    state.element.hidden = true;\n    state.element.setAttribute(\"aria-hidden\", \"true\");",
        "    if (!state.element.hidden) {\n      state.hidden = state.element.hidden;\n      state.element.hidden = true;\n    }\n    const ariaHidden = state.element.getAttribute(\"aria-hidden\");\n    if (ariaHidden !== \"true\") {\n      state.ariaHidden = ariaHidden;\n      state.element.setAttribute(\"aria-hidden\", \"true\");\n    }"
      ]
    ]
  ],
  "rFoldT": [
    "packages/renderer-extension/test/renderer-native-fit-wrapper.test.ts",
    [
      [
        "describe(\"Composer native fit-control wrapper handling\", () => {\n",
        "describe(\"Composer native fit-control wrapper handling\", () => {\n  it(\"respects Desktop visibility changes before and after a picker substitution\", () => {\n    const { control, nativeModelButton, nativePermissionButton } = mountFitComposer();\n    nativeModelButton.hidden = true;\n    nativePermissionButton.setAttribute(\"aria-hidden\", \"false\");\n    reconcileComposerNativeControls(control, true, true);\n    expect(nativePermissionButton.hidden).toBe(true);\n    expect(nativeModelButton.getAttribute(\"aria-hidden\")).toBe(\"true\");\n\n    reconcileComposerNativeControls(control, false, false);\n    expect(nativeModelButton.hidden).toBe(true);\n    expect(nativeModelButton.hasAttribute(\"aria-hidden\")).toBe(false);\n    expect(nativePermissionButton.hidden).toBe(false);\n    expect(nativePermissionButton.getAttribute(\"aria-hidden\")).toBe(\"false\");\n\n    nativeModelButton.hidden = false;\n    nativePermissionButton.hidden = true;\n    reconcileComposerNativeControls(control, false, false);\n    disposeComposerAgentControl(control);\n    expect(nativeModelButton.hidden).toBe(false);\n    expect(nativePermissionButton.hidden).toBe(true);\n  });\n\n"
      ]
    ]
  ],
  "s5Bridge": [
    "packages/host-runtime/src/shared-thread-bridge.ts",
    [
      [
        "  start(publish: (message: JsonObject) => void): void {\n    this.#publish = publish;\n    const discover = (): void => {",
        "  #pruneLists(nowMs: number): void {\n    // Each distinct search can retain a complete catalog. Drop the expired prefix even\n    // when nobody asks for the same query again. Existing callers still own their Promises.\n    for (const [key, entry] of this.#lists) {\n      const age = nowMs - entry.startedAtMs;\n      if (age >= 0 && age < SHARED_LIST_REUSE_MS) break;\n      this.#lists.delete(key);\n    }\n  }\n\n  start(publish: (message: JsonObject) => void): void {\n    this.#publish = publish;\n    const discover = (): void => {\n      if (this.#lists.size) this.#pruneLists((this.options.now ?? Date.now)());"
      ],
      [
        "    const now = this.options.now ?? Date.now;\n    try {\n      const cached = this.#lists.get(key);",
        "    try {\n      const nowMs = (this.options.now ?? Date.now)();\n      const cached = this.#lists.get(key);"
      ],
      [
        "        now() - cached.startedAtMs < SHARED_LIST_REUSE_MS &&",
        "        nowMs >= cached.startedAtMs &&\n        nowMs - cached.startedAtMs < SHARED_LIST_REUSE_MS &&"
      ],
      [
        "        // Registered before any await so concurrent pages join this walk.\n        const entry = {\n          generation: this.#listGeneration,\n          startedAtMs: now(),",
        "        this.#pruneLists(nowMs);\n        // A strict refresh must move the key to the end to preserve expiry order.\n        if (cached) this.#lists.delete(key);\n        // Registered before any await so concurrent pages join this walk.\n        const entry = {\n          generation: this.#listGeneration,\n          startedAtMs: nowMs,"
      ]
    ]
  ],
  "s5BridgeTest": [
    "packages/host-runtime/test/shared-thread-bridge-list.test.ts",
    [
      [
        "it(\"does not keep a failed walk\", async () => {",
        "it(\"does not revive expired searches after another walk and a clock correction\", async () => {\n  let now = 0;\n  const shared = fakePeer(10);\n  const bridge = bridgeFor(shared.peer, () => now);\n  const first = await bridge.list({ ...query, searchTerm: \"a\" });\n  now = 4_000;\n  const recent = await bridge.list({ ...query, searchTerm: \"ab\" });\n  now = 5_000;\n  await bridge.list({ ...query, searchTerm: \"abc\" });\n\n  now = 4_999;\n  expect(await bridge.list({ ...query, searchTerm: \"ab\" })).toBe(recent);\n  expect(await bridge.list({ ...query, searchTerm: \"a\" })).not.toBe(first);\n  bridge.close();\n});\n\nit(\"does not keep a failed walk\", async () => {"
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
