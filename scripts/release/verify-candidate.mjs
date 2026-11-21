import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const now = new Date();
const timestamp = now.toISOString().replaceAll(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const outputDirectory = join(root, "storage", "checkpoints", `${timestamp}-release-candidate-verification`);
mkdirSync(outputDirectory, { recursive: true });

function run(name, command, args) {
  const startedAt = new Date();
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    shell: false,
  });
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  writeFileSync(join(outputDirectory, `${name}.stdout.log`), stdout, "utf8");
  writeFileSync(join(outputDirectory, `${name}.stderr.log`), stderr, "utf8");
  return {
    name,
    command: [command, ...args],
    startedAt: startedAt.toISOString(),
    durationMs: Date.now() - startedAt.getTime(),
    exitCode: result.status,
    signal: result.signal,
    error: result.error?.message ?? null,
    stdoutLog: `${name}.stdout.log`,
    stderrLog: `${name}.stderr.log`,
    warningCount: (stdout + stderr).match(/\bwarning\b/gi)?.length ?? 0,
  };
}

function runNpm(name, args) {
  const commandProcessor = process.env.ComSpec ?? "C:\\Windows\\System32\\cmd.exe";
  return run(name, commandProcessor, ["/d", "/s", "/c", "npm.cmd", ...args]);
}

function phpFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "vendor") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...phpFiles(path));
    else if (entry.isFile() && entry.name.endsWith(".php")) files.push(path);
  }
  return files;
}

const checks = [
  runNpm("typecheck", ["run", "typecheck"]),
  runNpm("lint", ["run", "lint"]),
  runNpm("recommended-features", ["run", "verify:recommended-features"]),
  runNpm("build", ["run", "build"]),
  runNpm("npm-audit", ["audit", "--audit-level=moderate"]),
];

const phpStartedAt = new Date();
const syntaxFailures = [];
const syntaxFiles = phpFiles(join(root, "api"));
const phpLog = [];
for (const file of syntaxFiles) {
  const result = spawnSync("php", ["-l", file], { cwd: root, encoding: "utf8", shell: false });
  phpLog.push(result.stdout ?? "", result.stderr ?? "");
  if (result.status !== 0) syntaxFailures.push({ file, exitCode: result.status });
}
writeFileSync(join(outputDirectory, "php-syntax.stdout.log"), phpLog.join(""), "utf8");
writeFileSync(join(outputDirectory, "php-syntax.stderr.log"), "", "utf8");
checks.push({
  name: "php-syntax",
  command: ["php", "-l", "api/**/*.php (excluding api/vendor)"],
  startedAt: phpStartedAt.toISOString(),
  durationMs: Date.now() - phpStartedAt.getTime(),
  exitCode: syntaxFailures.length ? 1 : 0,
  signal: null,
  error: null,
  stdoutLog: "php-syntax.stdout.log",
  stderrLog: "php-syntax.stderr.log",
  warningCount: 0,
  filesChecked: syntaxFiles.length,
  failures: syntaxFailures,
});

const failures = checks.filter((check) => check.exitCode !== 0);
const warnings = checks.reduce((sum, check) => sum + check.warningCount, 0);
const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  repository: root,
  result: failures.length ? "FAIL" : warnings ? "PASS_WITH_WARNINGS" : "PASS",
  note: "Static, recommended-feature contract, dependency, syntax and production-build verification only. This is not database, API, browser, provider or production acceptance.",
  checks,
  failedChecks: failures.map((check) => check.name),
};
writeFileSync(join(outputDirectory, "verification.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ outputDirectory, result: report.result, checks }, null, 2));
process.exitCode = failures.length ? 1 : 0;
