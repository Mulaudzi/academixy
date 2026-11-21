import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");

function git(args, options = {}) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: options.encoding ?? "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
}

function normalizePath(filePath) {
  return filePath.split(sep).join("/");
}

function classify(filePath) {
  const path = normalizePath(filePath);
  const lower = path.toLowerCase();
  const basename = lower.split("/").at(-1) ?? lower;

  const isExampleEnvironment = basename.includes(".env") && basename.endsWith(".example");
  const isPrivate =
    (!isExampleEnvironment && /(^|\/)\.env($|\.)/.test(lower)) ||
    /(^|\/)(config\/.*local.*\.json|.*credentials?.*\.(json|txt|ini|ya?ml)|.*secrets?.*\.(json|txt|ini|ya?ml)|admin-access.*|.*\.pem|.*\.key)$/.test(
      lower,
    );

  if (isPrivate) return { category: "local_private", release: "exclude" };
  if (lower === "storage/.htaccess" || lower === "storage/.gitignore") {
    return { category: "repository_configuration", release: "review" };
  }
  if (
    lower.startsWith("api/vendor/") ||
    lower.startsWith("node_modules/") ||
    lower.startsWith("dist/") ||
    lower.includes("/__pycache__/") ||
    lower.endsWith(".pyc")
  ) {
    return { category: "generated_dependency", release: "exclude" };
  }
  if (
    lower.startsWith("storage/checkpoints/") ||
    lower.startsWith("storage/deployments/") ||
    lower.startsWith("storage/browser-audits/") ||
    lower.startsWith("docs/audits/") ||
    lower.startsWith("test-results/") ||
    lower.startsWith("playwright-report/")
  ) {
    return { category: "historical_evidence", release: "exclude" };
  }
  if (lower.startsWith("scripts/private-docs/")) {
    return { category: "historical_evidence", release: "exclude" };
  }
  if (
    /scripts\/(autonomous|avatar-recovery|checkpoint[^/]*|continuation|legacy-upload-recovery|manual-dashboard|profile-scope|ref100[^/]*|resource-mutation|resource-save|socket-recovery|storage-recovery|upload-replay|workflowbatch)\//.test(
      lower,
    )
  ) {
    return { category: "regression_support", release: "review" };
  }
  if (lower.startsWith("tests/private-docs/")) {
    return { category: "historical_evidence", release: "exclude" };
  }
  if (lower.startsWith("tests/") || lower.startsWith("scripts/") || lower.startsWith("docker/")) {
    return { category: "test_and_tooling", release: "review" };
  }
  if (lower.startsWith("docs/")) return { category: "documentation", release: "review" };
  if (lower.startsWith("src/") || lower.startsWith("public/")) {
    return { category: "application_source", release: "review" };
  }
  if (lower.startsWith("api/")) return { category: "application_source", release: "review" };
  if (
    [
      ".dockerignore",
      ".env.example",
      ".gitattributes",
      ".gitignore",
      "eslint.config.js",
      "index.html",
      "package-lock.json",
      "package.json",
      "playwright.config.ts",
      "postcss.config.js",
      "tailwind.config.ts",
      "tsconfig.app.json",
      "tsconfig.checkpoint.json",
      "tsconfig.json",
      "tsconfig.node.json",
      "vite.config.ts",
    ].includes(lower)
  ) {
    return { category: "repository_configuration", release: "review" };
  }
  if (lower.startsWith("storage/")) return { category: "runtime_storage", release: "exclude" };
  return { category: "unclassified", release: "block" };
}

function sha256(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function parseStatus() {
  const raw = git(["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
  const records = raw.split("\0").filter(Boolean);
  const files = [];

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const status = record.slice(0, 2);
    const path = normalizePath(record.slice(3));
    const renamed = status.includes("R") || status.includes("C");
    const originalPath = renamed ? normalizePath(records[++index] ?? "") : null;
    files.push({ status, path, originalPath });
  }
  return files;
}

function countBy(items, field) {
  return Object.fromEntries(
    [...new Set(items.map((item) => item[field]))]
      .sort()
      .map((value) => [value, items.filter((item) => item[field] === value).length]),
  );
}

const now = new Date();
const timestamp = now.toISOString().replaceAll(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const outputDirectory = join(root, "storage", "checkpoints", `${timestamp}-source-reconciliation`);
mkdirSync(outputDirectory, { recursive: true });

const statusFiles = parseStatus();
const inventory = statusFiles.map((entry) => {
  const absolutePath = join(root, ...entry.path.split("/"));
  const classification = classify(entry.path);
  const present = existsSync(absolutePath) && statSync(absolutePath).isFile();
  const privateFile = classification.category === "local_private";
  return {
    ...entry,
    ...classification,
    present,
    bytes: present ? statSync(absolutePath).size : null,
    sha256: present && !privateFile ? sha256(absolutePath) : null,
    hashOmitted: privateFile,
  };
});

const hostedManifestPath = join(
  root,
  "storage",
  "deployments",
  "20261121T091623Z-people-import-delta",
  "manifest.json",
);
let hostedComparison = [];
if (existsSync(hostedManifestPath)) {
  const manifest = JSON.parse(readFileSync(hostedManifestPath, "utf8"));
  hostedComparison = Object.entries(manifest).map(([hostedPath, metadata]) => {
    const localPath = hostedPath.startsWith("assets/") || hostedPath === "index.html" ? `dist/${hostedPath}` : hostedPath;
    const absolutePath = join(root, ...localPath.split("/"));
    const present = existsSync(absolutePath) && statSync(absolutePath).isFile();
    const localHash = present ? sha256(absolutePath) : null;
    return {
      hostedPath,
      localPath,
      expectedHostedSha256: metadata.after_sha256,
      localSha256: localHash,
      localPresent: present,
      matches: localHash === metadata.after_sha256,
    };
  });
}

const head = git(["rev-parse", "HEAD"]).trim();
const upstream = git(["rev-parse", "@{upstream}"]).trim();
const report = {
  schemaVersion: 1,
  generatedAt: now.toISOString(),
  repository: root,
  head,
  upstream,
  headMatchesUpstream: head === upstream,
  branch: git(["branch", "--show-current"]).trim(),
  totals: {
    changedFiles: inventory.length,
    byCategory: countBy(inventory, "category"),
    byReleaseDisposition: countBy(inventory, "release"),
    byStatus: countBy(inventory, "status"),
  },
  releaseGate: {
    result: inventory.some((item) => item.release === "block") ? "BLOCKED_UNCLASSIFIED" : "REVIEW_REQUIRED",
    explanation:
      "This inventory is read-only evidence for a source baseline. Review-disposition files are candidates, not an approved deployment manifest. Excluded files must not enter the source baseline.",
  },
  hostedManifest: existsSync(hostedManifestPath) ? normalizePath(relative(root, hostedManifestPath)) : null,
  hostedComparison,
  files: inventory,
};

writeFileSync(join(outputDirectory, "inventory.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
writeFileSync(
  join(outputDirectory, "source-baseline-allowlist.txt"),
  `${inventory.filter((item) => item.release === "review").map((item) => item.path).sort().join("\n")}\n`,
  "utf8",
);
writeFileSync(
  join(outputDirectory, "candidate-allowlist.txt"),
  "Deprecated alias; use source-baseline-allowlist.txt. This is not a webroot deployment manifest.\n",
  "utf8",
);
writeFileSync(
  join(outputDirectory, "excluded-paths.txt"),
  `${inventory.filter((item) => item.release === "exclude").map((item) => `${item.category}\t${item.path}`).sort().join("\n")}\n`,
  "utf8",
);

const summary = [
  "# Academixy source reconciliation",
  "",
  `Generated: ${report.generatedAt}`,
  `Branch: \`${report.branch}\``,
  `HEAD/upstream: \`${head}\` / \`${upstream}\` (${report.headMatchesUpstream ? "match" : "diverged"})`,
  `Changed files: ${report.totals.changedFiles}`,
  `Gate: **${report.releaseGate.result}**`,
  "",
  "## Classification",
  "",
  ...Object.entries(report.totals.byCategory).map(([name, count]) => `- ${name}: ${count}`),
  "",
  "## Release disposition",
  "",
  ...Object.entries(report.totals.byReleaseDisposition).map(([name, count]) => `- ${name}: ${count}`),
  "",
  "## Hosted manifest comparison",
  "",
  ...(hostedComparison.length
    ? hostedComparison.map(
        (item) =>
          `- ${item.hostedPath}: ${item.matches ? "MATCH" : item.localPresent ? "DIFFERS" : "LOCAL FILE ABSENT"}`,
      )
    : ["- No preserved hosted manifest was found."]),
  "",
  "The JSON inventory is authoritative. This is a source-baseline candidate, not a webroot deployment manifest. Review candidates are not approved for commit or deployment until independently reviewed.",
  "",
].join("\n");

writeFileSync(join(outputDirectory, "SUMMARY.md"), summary, "utf8");
console.log(JSON.stringify({ outputDirectory, ...report.totals, gate: report.releaseGate.result, hostedComparison }, null, 2));
