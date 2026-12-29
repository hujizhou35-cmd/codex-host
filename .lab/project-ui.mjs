import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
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
        "export interface ProjectNote {\n  readonly id: string;\n  readonly text: string;\n  readonly kind: \"decision\" | \"summary\";\n  readonly savedAt: number;\n}\n\nexport interface ProjectNotesPage {\n  readonly items: readonly ProjectNote[];\n  readonly before?: string;\n}\n\nexport interface NoteSource {\n  readonly workspaceId: string;\n  readonly threadId: string;\n}\n\nconst notesMethod = \"codexhost/projectNotes\";\nexport const projectNotesApi = {\n  list: (scope: NoteSource, sourceThreadId: string, signal: AbortSignal, before?: string) =>\n    call<ProjectNotesPage>(notesMethod, { ...scope, op: \"list\", sourceThreadId, before }, { signal }),\n  save: (scope: NoteSource, note: Omit<ProjectNote, \"savedAt\">, signal: AbortSignal) =>\n    call<{ saved: boolean }>(notesMethod, { ...scope, ...note, op: \"save\", confirmed: true }, { signal }),\n  delete: (scope: NoteSource, id: string, signal: AbortSignal) =>\n    call<{ deleted: boolean }>(notesMethod, { ...scope, id, op: \"delete\", confirmed: true }, { signal }),\n};\n\nexport const realtimeVoiceApi = {"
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
