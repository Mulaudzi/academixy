import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..", "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("A clean committed worktree is required");

const commit = git("rev-parse", "HEAD");
const short = commit.slice(0, 8);
const stamp = new Date().toISOString().replaceAll(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const output = join(root, "storage", "releases", `${stamp}-${short}-staging`);
const webroot = join(output, "package", "public_html");
mkdirSync(webroot, { recursive: true });

const dist = join(root, "dist");
if (!statSync(join(dist, "index.html")).isFile() || !statSync(join(dist, ".htaccess")).isFile()) {
  throw new Error("A complete production build is required");
}
for (const entry of readdirSync(dist, { withFileTypes: true })) {
  if (entry.name === "uploads") continue;
  cpSync(join(dist, entry.name), join(webroot, entry.name), { recursive: true });
}

const allowedApi = (path) =>
  ["api/.htaccess", "api/index.php", "api/health.php", "api/composer.json", "api/composer.lock"].includes(path)
  || ["config", "controllers", "database", "middleware", "routes", "services", "vendor"]
    .some((directory) => path.startsWith(`api/${directory}/`));
const trackedApi = git("ls-files", "api").split(/\r?\n/).filter(Boolean).filter(allowedApi);
if (!trackedApi.length) throw new Error("No API release files were selected");
for (const tracked of trackedApi) {
  if (/(^|\/)\.env(?:\.|$)|\.local(?:\.|$)|(^|\/)desktop\.ini$/i.test(tracked)) {
    throw new Error(`Private API path selected: ${tracked}`);
  }
  const destination = join(webroot, ...tracked.split("/"));
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(join(root, ...tracked.split("/")), destination);
}

const files = [];
const walk = (directory) => {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) files.push(path);
  }
};
walk(webroot);

const manifest = {};
for (const path of files.sort()) {
  const name = relative(webroot, path).split(sep).join("/");
  if (/(^|\/)(?:storage|test-accounts|ftp\.local|cpanel\.local)(?:\/|\.|$)|(^|\/)\.env(?:\.|$)|\.log$/i.test(name)) {
    throw new Error(`Forbidden release path: ${name}`);
  }
  const bytes = readFileSync(path);
  const text = bytes.includes(0) ? "" : bytes.toString("utf8");
  if (/(?:api[_-]?token|private[_-]?key|password)\s*[:=]\s*["'][^"']{8,}["']/i.test(text)) {
    throw new Error(`Possible embedded credential in release file: ${name}`);
  }
  manifest[name] = { bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}

const configuration = {
  scope: "Staging values must be supplied outside the document root; no values are included.",
  required: [
    "APP_ENV", "APP_URL", "API_MOUNT_PATH", "DB_HOST", "DB_PORT", "DB_NAME", "DB_USERNAME", "DB_PASSWORD",
    "JWT_SECRET", "PRIVATE_UPLOAD_PATH", "PUBLIC_MEDIA_ROOT",
    "FINANCE_MODULE_ENABLED", "PAYROLL_MODULE_ENABLED", "MESSAGING_MODULE_ENABLED",
  ],
  requiredValues: {
    APP_ENV: "staging",
    API_MOUNT_PATH: "/staging/api",
    FINANCE_MODULE_ENABLED: "false",
    PAYROLL_MODULE_ENABLED: "false",
    MESSAGING_MODULE_ENABLED: "false",
  },
};
writeFileSync(join(output, "staging-required-configuration.json"), `${JSON.stringify(configuration, null, 2)}\n`);
writeFileSync(join(output, "manifest.json"), `${JSON.stringify({ commit, generatedAt: new Date().toISOString(), files: manifest }, null, 2)}\n`);
writeFileSync(join(output, "release.json"), `${JSON.stringify({
  status: "STAGED_LOCALLY_NOT_ACTIVATED",
  commit,
  frontendFiles: Object.keys(manifest).filter((path) => !path.startsWith("api/")).length,
  apiFiles: Object.keys(manifest).filter((path) => path.startsWith("api/")).length,
  excluded: ["credentials", "environment files", "runtime uploads", "test accounts", "logs", "checkpoint evidence", "legacy upload scaffolding"],
  productionChanged: false,
}, null, 2)}\n`);
console.log(JSON.stringify({ output, commit, files: Object.keys(manifest).length, status: "STAGED_LOCALLY_NOT_ACTIVATED" }, null, 2));
