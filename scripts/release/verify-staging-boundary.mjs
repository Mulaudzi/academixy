import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const owned = mkdtempSync(join(tmpdir(), "academixy-staging-boundary-"));
const publicRoot = join(owned, "public");
const configRoot = join(publicRoot, "api", "config");
const serviceRoot = join(publicRoot, "api", "services");
const privateRoot = join(owned, "private");
const uploads = join(privateRoot, "uploads");
const mail = join(privateRoot, "mail");
const sentinel = join(privateRoot, "stage.sentinel");
const envFile = join(privateRoot, "api.env");
const pointer = join(configRoot, "environment.path");
const stagingMarker = join(configRoot, "staging.required");
const loader = join(configRoot, "environment.php");
const email = join(configRoot, "email.php");
for (const path of [configRoot, serviceRoot, uploads, mail]) mkdirSync(path, { recursive: true });
copyFileSync(join(root, "api", "config", "environment.php"), loader);
copyFileSync(join(root, "api", "config", "email.php"), email);
copyFileSync(join(root, "api", "services", "TransactionalEmail.php"), join(serviceRoot, "TransactionalEmail.php"));
writeFileSync(stagingMarker, "hosted-synthetic-staging-v1\n");
writeFileSync(sentinel, "academixy synthetic staging sentinel\n", { mode: 0o600 });
const sentinelHash = createHash("sha256").update(readFileSync(sentinel)).digest("hex");

const base = {
  APP_ENV: "staging",
  ACADEMIXY_CHECKPOINT: "hosted-synthetic-staging-v1",
  APP_URL: "https://staging.academixy.com",
  FRONTEND_URL: "https://staging.academixy.com",
  API_URL: "https://staging.academixy.com/api",
  API_MOUNT_PATH: "/api",
  MEDIA_PUBLIC_URL: "https://staging.academixy.com/api/uploads",
  DB_HOST: "127.0.0.1",
  DB_PORT: "3306",
  DB_NAME: "academixy_stage_12345678",
  DB_USERNAME: "academixy_stage_testuser",
  DB_PASSWORD: "database-only-synthetic-password-123456789",
  JWT_SECRET: "a".repeat(64),
  AUTH_FLOW_SECRET: "b".repeat(64),
  AUTH_ISSUER: "https://invoices.ieosuia.com/staging/identity",
  AUTH_CLIENT_ID: "academixy-staging-web",
  AUTH_REDIRECT_URI: "https://staging.academixy.com/api/auth/ieosuia/callback",
  INVOICES_INTEGRATION_ENABLED: "false",
  INVOICES_INTEGRATION_BASE_URL: "https://invoices.ieosuia.com/staging/api",
  INVOICES_INTEGRATION_CLIENT_ID: "",
  INVOICES_INTEGRATION_CLIENT_SECRET: "",
  INVOICES_INTEGRATION_STATE_KEY: "",
  INVOICES_INTEGRATION_CALLBACK_URI: "https://staging.academixy.com/api/integrations/invoices/callback",
  MAIL_TRANSPORT: "log",
  MAIL_CAPTURE_PATH: mail,
  SMTP_FROM_EMAIL: "noreply@academixy.com",
  SMTP_FROM_NAME: "Academixy Staging",
  PRIVATE_UPLOAD_PATH: uploads,
  ACADEMIXY_STAGE_SENTINEL_FILE: sentinel,
  ACADEMIXY_STAGE_SENTINEL_SHA256: sentinelHash,
  FINANCE_MODULE_ENABLED: "false",
  PAYROLL_MODULE_ENABLED: "false",
  MESSAGING_MODULE_ENABLED: "false",
};

const phpEnvironment = {
  PATH: process.env.PATH ?? "",
  SystemRoot: process.env.SystemRoot ?? "C:\\Windows",
  TEMP: process.env.TEMP ?? tmpdir(),
  TMP: process.env.TMP ?? tmpdir(),
  APP_ENV: "staging",
  // A conflicting process value proves the authoritative private file wins.
  DB_NAME: "academixy_production",
};
const writeEnvironment = (values = base) => {
  writeFileSync(envFile, `${Object.entries(values).map(([key, value]) => `${key}=${value}`).join("\n")}\n`, { mode: 0o600 });
  writeFileSync(pointer, `${envFile}\n`);
};
const runPhp = (source, environment = phpEnvironment) => spawnSync("php", ["-r", source], {
  cwd: publicRoot,
  env: environment,
  encoding: "utf8",
  timeout: 15000,
});
const loadCommand = `require ${JSON.stringify(loader)}; echo json_encode(['app'=>getenv('APP_URL'),'db'=>getenv('DB_NAME')]);`;
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass, detail: String(detail).trim().slice(0, 300) });
  if (!pass) process.exitCode = 1;
};
const mutationCase = (name, mutate, expected) => {
  const values = { ...base };
  mutate(values);
  writeEnvironment(values);
  const result = runPhp(loadCommand);
  check(name, result.status !== 0 && `${result.stderr}${result.stdout}`.includes(expected), `${result.stderr}${result.stdout}`);
};

try {
  writeEnvironment();
  let result = runPhp(loadCommand);
  check("valid isolated staging environment", result.status === 0 && result.stdout.includes("academixy_stage_12345678"), result.stderr || result.stdout);

  result = runPhp(`require ${JSON.stringify(loader)}; assertAcademixyStagingRequestHost('academixy.com');`);
  check("main-origin shadow path rejected by PHP bootstrap guard", result.status !== 0 && `${result.stderr}${result.stdout}`.includes("request host is not authorized"), result.stderr || result.stdout);
  for (const [name, host] of [
    ["www shadow host", "www.academixy.com"],
    ["staging host with port", "staging.academixy.com:443"],
    ["staging lookalike", "staging.academixy.com.evil.invalid"],
    ["missing host", ""],
  ]) {
    result = runPhp(`require ${JSON.stringify(loader)}; assertAcademixyStagingRequestHost(${JSON.stringify(host)});`);
    check(`${name} rejected by PHP bootstrap guard`, result.status !== 0 && `${result.stderr}${result.stdout}`.includes("request host is not authorized"), result.stderr || result.stdout);
  }
  result = runPhp(`require ${JSON.stringify(loader)}; assertAcademixyStagingRequestHost('STAGING.ACADEMIXY.COM'); echo 'allowed';`);
  check("dedicated staging host accepted case-insensitively", result.status === 0 && result.stdout === "allowed", result.stderr || result.stdout);

  rmSync(pointer);
  result = runPhp(loadCommand);
  check("missing environment pointer fails closed", result.status !== 0 && `${result.stderr}${result.stdout}`.includes("explicit private environment path pointer"), result.stderr || result.stdout);

  const defaultPrivate = join(owned, "academixy-private-config");
  mkdirSync(defaultPrivate, { recursive: true });
  writeFileSync(join(defaultPrivate, "api.env"), "APP_ENV=production\nDB_NAME=academixy\n");
  const noMode = { ...phpEnvironment };
  delete noMode.APP_ENV;
  result = runPhp(loadCommand, noMode);
  check("package marker blocks production fallback without process mode", result.status !== 0 && `${result.stderr}${result.stdout}`.includes("explicit private environment path pointer"), result.stderr || result.stdout);

  mutationCase("production origin rejected", (v) => { v.APP_URL = "https://academixy.com"; }, "APP_URL");
  mutationCase("production-style database rejected", (v) => { v.DB_NAME = "academixy"; }, "dedicated synthetic database");
  mutationCase("wrong identity issuer rejected", (v) => { v.AUTH_ISSUER = "https://auth.ieosuia.com"; }, "AUTH_ISSUER");
  mutationCase("wrong callback rejected", (v) => { v.AUTH_REDIRECT_URI = "https://academixy.com/api/auth/ieosuia/callback"; }, "AUTH_REDIRECT_URI");
  mutationCase("production media origin rejected", (v) => { v.MEDIA_PUBLIC_URL = "https://media.academixy.com"; }, "MEDIA_PUBLIC_URL");
  mutationCase("external SMTP transport rejected", (v) => { v.MAIL_TRANSPORT = "smtp"; }, "MAIL_TRANSPORT");
  mutationCase("excluded module rejected", (v) => { v.MESSAGING_MODULE_ENABLED = "true"; }, "MESSAGING_MODULE_ENABLED");
  mutationCase("weak database credential rejected", (v) => { v.DB_PASSWORD = "short"; }, "strong database credential");
  mutationCase("wrong sentinel rejected", (v) => { v.ACADEMIXY_STAGE_SENTINEL_SHA256 = "0".repeat(64); }, "sentinel verification failed");
  mutationCase("private upload inside public root rejected", (v) => {
    const unsafe = join(publicRoot, "uploads");
    mkdirSync(unsafe, { recursive: true });
    v.PRIVATE_UPLOAD_PATH = unsafe;
  }, "inside the public root");
  mutationCase("enabled connector needs isolated credentials", (v) => { v.INVOICES_INTEGRATION_ENABLED = "true"; }, "isolated confidential credentials");

  const invalidWithoutProcessStage = { ...base, DB_NAME: "academixy_production" };
  writeEnvironment(invalidWithoutProcessStage);
  const noProcessStage = { ...phpEnvironment };
  delete noProcessStage.APP_ENV;
  result = runPhp(loadCommand, noProcessStage);
  check("effective staging mode cannot skip validation", result.status !== 0 && `${result.stderr}${result.stdout}`.includes("dedicated synthetic database"), result.stderr || result.stdout);

  const missingJwt = { ...base };
  delete missingJwt.JWT_SECRET;
  writeEnvironment(missingJwt);
  result = runPhp(loadCommand, { ...phpEnvironment, JWT_SECRET: "p".repeat(96) });
  check("private staging file cannot inherit process secrets", result.status !== 0 && `${result.stderr}${result.stdout}`.includes("missing required keys: JWT_SECRET"), result.stderr || result.stdout);

  writeEnvironment();
  result = runPhp(`require ${JSON.stringify(email)}; echo json_encode(EmailService::getInstance()->send('synthetic@example.invalid','Staging capture','No provider contact'));`);
  const captures = readdirSync(mail).filter((name) => name.endsWith(".json"));
  check("staging mail is captured outside public root", result.status === 0 && result.stdout.includes('"delivered":false') && captures.length === 1, result.stderr || result.stdout);
  if (captures.length === 1) {
    const captured = JSON.parse(readFileSync(join(mail, captures[0]), "utf8"));
    check("mail capture is explicitly synthetic", captured.transport === "synthetic-log" && captured.to === "synthetic@example.invalid");
  }
} finally {
  rmSync(owned, { recursive: true, force: true });
}

console.log(JSON.stringify({ passed: results.filter((r) => r.pass).length, total: results.length, results }, null, 2));
