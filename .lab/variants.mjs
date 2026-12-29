import {readFileSync,writeFileSync} from 'node:fs'
const changes={
  "gstores": [
    "apps/web-ui/packages/client/ui-codexhost/src/client/desktop-surfaces/stores.ts",
    "    selectGroupPanel: () => {\n      const activeId = groupStore.store.getSnapshot().activeRoomId;",
    "    selectGroupPanel: () => {\n      // The mounted panel shares this store. Opening it again re-enters openRoom.\n      if (groupPanelActive) return;\n      const activeId = groupStore.store.getSnapshot().activeRoomId;"
  ],
  "own": [
    "packages/host-runtime/src/codex-runtime/official-runtime-owner.ts",
    "method === \"thread/resume\" ? params.excludeTurns !== true : params.includeTurns !== false,",
    "method === \"thread/resume\" ? params.excludeTurns !== true : params.includeTurns === true,"
  ],
  "ownall": [
    "packages/host-runtime/test/official-runtime-owner.test.ts",
    "      await client.request(\"thread/read\", { threadId, includeTurns: false });\n      expect(f.owner.hasLiveActiveTurn(threadId)).toBe(true);",
    "      await client.request(\"thread/read\", { threadId, includeTurns: false });\n      expect(f.owner.hasLiveActiveTurn(threadId)).toBe(true);\n\n      // Omitting includeTurns requests the same lightweight snapshot.\n      await client.request(\"thread/read\", { threadId });\n      expect(f.owner.hasLiveActiveTurn(threadId)).toBe(true);"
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
