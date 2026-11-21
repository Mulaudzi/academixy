import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const root = realpathSync(resolve(import.meta.dirname, "..", ".."));
const paths = process.argv.slice(2);
if (!paths.length) throw new Error("Provide at least one repository-relative text path.");

for (const input of paths) {
  const path = realpathSync(resolve(root, input));
  const relation = relative(root, path);
  if (relation.startsWith("..") || relation === "") throw new Error(`Path is outside the repository: ${input}`);
  const original = readFileSync(path, "utf8");
  const normalized = `${original.replaceAll("\r\n", "\n").trimEnd()}\n`;
  writeFileSync(path, normalized, "utf8");
  console.log(`${relation}: ${Buffer.byteLength(original)} -> ${Buffer.byteLength(normalized)} bytes`);
}
