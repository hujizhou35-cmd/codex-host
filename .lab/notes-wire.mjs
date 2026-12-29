import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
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
