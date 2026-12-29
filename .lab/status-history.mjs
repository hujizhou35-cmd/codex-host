import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "nHandSrc": [
    "packages/host-runtime/src/thread-handoff.ts",
    [
      [
        "  completed: boolean;",
        "  status: \"completed\" | \"failed\" | \"interrupted\" | \"inProgress\" | \"unknown\";"
      ],
      [
        "    completed: turn.status === \"completed\",",
        "    status:\n      turn.status === \"completed\" ||\n      turn.status === \"failed\" ||\n      turn.status === \"interrupted\" ||\n      turn.status === \"inProgress\"\n        ? turn.status\n        : \"unknown\","
      ],
      [
        "    if (!boundaryTurn.completed) {",
        "    if (boundaryTurn.status !== \"completed\") {"
      ],
      [
        "      if (extracted[index]?.completed) {",
        "      if (extracted[index]?.status === \"completed\") {"
      ],
      [
        "  watchSection: string,\n): string {",
        "  watchSection: string,\n  allCompleted: boolean,\n): string {"
      ],
      [
        "    boundaryTurnNumber < totalTurns",
        "    boundaryTurnNumber < totalTurns || !allCompleted"
      ],
      [
        "function formatTurnAnchor(turn: ExtractedTurn, maxBytes: number): string {\n  const heading = \"## Initial Request (Turn 1)\\n\";",
        "function statusSuffix(turn: ExtractedTurn): string {\n  return turn.status === \"completed\" ? \"\" : ` [${turn.status}]`;\n}\n\nfunction formatTurnAnchor(turn: ExtractedTurn, maxBytes: number): string {\n  const heading = `## Initial Request (Turn 1)${statusSuffix(turn)}\\n`;"
      ],
      [
        "  const sections: string[] = [`### Turn ${turn.turnNumber}`];",
        "  const sections: string[] = [`### Turn ${turn.turnNumber}${statusSuffix(turn)}`];"
      ],
      [
        "  const heading = `### Turn ${turn.turnNumber}\\n`;",
        "  const heading = `### Turn ${turn.turnNumber}${statusSuffix(turn)}\\n`;"
      ],
      [
        "    const line = `#${turn.turnNumber}: ${snippet}`;",
        "    const line = `#${turn.turnNumber}${statusSuffix(turn)}: ${snippet}`;"
      ],
      [
        "  let headerBlock = formatHeader(input, boundaryTurnNumber, totalTurns, watchSection);",
        "  const allCompleted = upToBoundary.every((turn) => turn.status === \"completed\");\n  let headerBlock = formatHeader(input, boundaryTurnNumber, totalTurns, watchSection, allCompleted);"
      ],
      [
        "  const recentHeading = \"\\n\\n## Recent Completed Turns\\n\\n\";",
        "  const recentHeading = allCompleted\n    ? \"\\n\\n## Recent Completed Turns\\n\\n\"\n    : \"\\n\\n## Recent Turns\\n\\n\";"
      ],
      [
        "      contentStart: start + \"## Initial Request (Turn 1)\\n\".length,",
        "      contentStart: start + anchorBlock.indexOf(\"\\n\") + 1,"
      ],
      [
        "    body += \"\\n\\n## Recent Completed Turns\\n\\n\";",
        "    body += recentHeading;"
      ],
      [
        "        contentStart: start + `### Turn ${turn.turnNumber}\\n`.length,",
        "        contentStart: start + block.indexOf(\"\\n\") + 1,"
      ]
    ]
  ],
  "nHandTest": [
    "packages/host-runtime/test/thread-handoff.test.ts",
    [
      [
        "    for (const badId of [\"turn-2\", \"turn-3\"]) {",
        "    const recovered = buildThreadHandoffPackage({\n      sourceThreadId: \"src\",\n      sourceHarnessId: harnessIdSchema.parse(\"pi\"),\n      targetHarnessId: harnessIdSchema.parse(\"codex\"),\n      cwd: \"/work\",\n      turns: [...turns, makeTurn(4, \"Try again\", \"Done\")],\n    });\n    expect(recovered.ok).toBe(true);\n    if (recovered.ok) {\n      const { contextText, metadata } = recovered.value;\n      expect(metadata.includedTurnNumbers).toEqual([1, 2, 3, 4]);\n      expect(contextText).not.toContain(\"Turns: 4 completed\");\n      expect(contextText).not.toContain(\"Recent Completed Turns\");\n      expect(contextText).toContain(\"### Turn 2 [failed]\");\n      expect(contextText).toContain(\"### Turn 3 [interrupted]\");\n      expect(contextText).toContain(\"### Turn 4\\n\");\n    }\n\n    for (const badId of [\"turn-2\", \"turn-3\"]) {"
      ]
    ]
  ],
  "nHandDoc": [
    "docs/architecture/cross-harness-handoff.md",
    [
      [
        "3. **尾部倒序完整轮次**：从交接边界 `K` 往前倒序装填，至少保底包含第 `K` 轮。单条消息上限 5 KB，采用非对称截断——用户输入留开头，助手回复留结尾以保留结论；最近 1–2 轮附简短 `[edited <path>]` 与 `[command: ... (ok|failed|cancelled)]` 摘要以补齐 `thread read --view messages` 不含工具记录的空白。",
        "3. **尾部倒序完整轮次**：从交接边界 `K` 往前倒序装填，至少保底包含第 `K` 轮。单条消息上限 5 KB，采用非对称截断——用户输入留开头，助手回复留结尾以保留结论；最近 1–2 轮附简短 `[edited <path>]` 与 `[command: ... (ok|failed|cancelled)]` 摘要以补齐 `thread read --view messages` 不含工具记录的空白。交接点之前如有失败、中断、仍在运行或状态不明的轮次，摘要会在保留的对应编号旁标注状态。仅在所有轮次都已完成时汇总为全部完成。"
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
