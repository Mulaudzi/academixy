import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { guardStagingHtaccess, STAGING_HOST_GUARD } from "./staging-host-guard.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const rootSource = readFileSync(resolve(root, "public", ".htaccess"), "utf8");
const apiSource = readFileSync(resolve(root, "api", ".htaccess"), "utf8");
const rootGuarded = guardStagingHtaccess(rootSource);
const apiGuarded = guardStagingHtaccess(apiSource, { api: true });
const results = [];
const check = (name, pass) => {
  results.push({ name, pass });
  if (!pass) process.exitCode = 1;
};

check("root guard is first", rootGuarded.startsWith(STAGING_HOST_GUARD));
check("API guard is first", apiGuarded.startsWith(STAGING_HOST_GUARD));
check("API unconditional method grant removed", !/<Limit[\s>]/i.test(apiGuarded));
check("production root source unchanged", readFileSync(resolve(root, "public", ".htaccess"), "utf8") === rootSource);
check("production API source unchanged", readFileSync(resolve(root, "api", ".htaccess"), "utf8") === apiSource);
try {
  guardStagingHtaccess(rootGuarded);
  check("duplicate guard rejected", false);
} catch {
  check("duplicate guard rejected", true);
}
try {
  guardStagingHtaccess(apiSource.replace(/<Limit GET POST PUT DELETE PATCH OPTIONS>[\s\S]*?<\/Limit>\r?\n?/, ""), { api: true });
  check("missing API grant fails closed", false);
} catch {
  check("missing API grant fails closed", true);
}

console.log(JSON.stringify({ passed: results.filter((item) => item.pass).length, total: results.length, results }, null, 2));
