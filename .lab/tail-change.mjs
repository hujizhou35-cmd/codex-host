import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const changes={
  "swT": [
    "packages/host-runtime/src/thread-handoff.ts",
    [
      [
        "export function cutEndUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {\n  if (utf8ByteLength(text) <= maxBytes) return { text, truncated: false };\n  if (maxBytes <= 0) return { text: \"\", truncated: text.length > 0 };\n  const chars = [...text];\n",
        "export function cutEndUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {\n  if (text.length <= maxBytes && utf8ByteLength(text) <= maxBytes) return { text, truncated: false };\n  if (maxBytes <= 0) return { text: \"\", truncated: text.length > 0 };\n  // Each UTF-16 unit needs at least one UTF-8 byte. Include one extra\n  // unit so a surrogate pair at the window boundary stays intact.\n  const chars = [...text.slice(-Math.ceil(maxBytes) - 1)];\n"
      ],
      [
        "function truncateTail(text: string, maxBytes: number, notice: string): string {\n  if (utf8ByteLength(text) <= maxBytes) return text;",
        "function truncateTail(text: string, maxBytes: number, notice: string): string {\n  if (text.length <= maxBytes && utf8ByteLength(text) <= maxBytes) return text;"
      ]
    ]
  ],
  "swTt": [
    "packages/host-runtime/test/thread-handoff.test.ts",
    [
      [
        "  it(\"prefixes pendingInjectedText",
        "  it(\"keeps the exact UTF-8 suffix of a large reply across an astral boundary\", () => {\n    const prefix = \"earlier output \".repeat(10_000);\n    const reply = prefix + \"🚀终Z\";\n    expect(cutEndUtf8(reply, 8)).toEqual({ text: \"🚀终Z\", truncated: true });\n    expect(cutEndUtf8(reply, 7)).toEqual({ text: \"终Z\", truncated: true });\n    expect(cutEndUtf8(prefix + \"🚀abc\", 4)).toEqual({ text: \"abc\", truncated: true });\n    expect(cutEndUtf8(prefix + \"\\udc00abc\", 6)).toEqual({ text: \"\\udc00abc\", truncated: true });\n  });\n\n  it(\"prefixes pendingInjectedText"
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
