import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = "https://academixy.com";
const api = `${origin}/api`;
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "").replace("Z", "Z");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-live-smoke`);
await mkdir(evidenceDir, { recursive: false });

const report = { started_at: new Date().toISOString(), origin, checks: [], synthetic_account: null };
const record = (name, response, body) => {
  report.checks.push({ name, status: response.status, content_type: response.headers.get("content-type"), body });
};
const request = async (name, pathname, options = {}) => {
  const response = await fetch(api + pathname, {
    ...options,
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text.slice(0, 400); }
  record(name, response, body);
  return { response, body };
};

const expectations = [
  ["health", "/health", 200],
  ["unauthenticated_me", "/auth/me", 401],
  ["production_test_blocked", "/test", 404],
  ["production_setup_blocked", "/setup/health", 404],
  ["finance_disabled", "/invoices", 503],
  ["payroll_disabled", "/payroll/records", 503],
  ["messaging_disabled", "/contacts", 503],
];
for (const [name, pathname, expected] of expectations) {
  const { response } = await request(name, pathname);
  if (response.status !== expected) throw new Error(`${name}: expected ${expected}, received ${response.status}`);
}

const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const email = `launch-smoke-${suffix}@example.test`;
const password = `Ax!${randomBytes(18).toString("base64url")}`;
const registration = await request("register_synthetic_school", "/auth/register", {
  method: "POST",
  body: JSON.stringify({
    email, password, first_name: "Launch", last_name: "SmokeTest", phone: "+27000000000",
    subscription_tier: "essential", school_name: `Academixy Synthetic ${suffix}`,
    province: "Gauteng", city: "Synthetic Test City", address: "Synthetic test record",
    school_phone: "+27000000000", principal_name: "Synthetic Principal", student_count: "25",
    year_founded: "2026",
  }),
});
if (registration.response.status !== 201 || !registration.body?.success) {
  report.status = "FAIL";
  report.completed_at = new Date().toISOString();
  await writeFile(path.join(evidenceDir, "live-smoke.json"), JSON.stringify(report, null, 2));
  console.error(JSON.stringify({ evidence: evidenceDir, registration: registration.body }, null, 2));
  throw new Error(`registration failed with ${registration.response.status}`);
}
report.synthetic_account = {
  email,
  purpose: "Clearly synthetic launch smoke account; no real person or deliverable mailbox",
  user_id: registration.body?.data?.user_id,
  school_id: registration.body?.data?.school_id,
};

const login = await request("login_synthetic_school", "/auth/login", {
  method: "POST", body: JSON.stringify({ email, password }),
});
if (login.response.status !== 200 || !login.body?.data?.token) throw new Error("login did not return an access token");
const token = login.body.data.token;
const refreshToken = login.body.data.refresh_token;

const me = await request("authenticated_me", "/auth/me", { headers: { Authorization: `Bearer ${token}` } });
if (me.response.status !== 200 || !me.body?.success) throw new Error("authenticated identity check failed");

const logout = await request("logout", "/auth/logout", {
  method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ refresh_token: refreshToken }),
});
if (logout.response.status !== 200 || !logout.body?.success) throw new Error("logout failed");
const revoked = await request("revoked_token_rejected", "/auth/me", { headers: { Authorization: `Bearer ${token}` } });
if (revoked.response.status !== 401) throw new Error("revoked access token remained usable");

report.completed_at = new Date().toISOString();
report.status = "PASS";
// Tokens and the generated password are intentionally never persisted.
await writeFile(path.join(evidenceDir, "live-smoke.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ evidence: evidenceDir, status: report.status, checks: report.checks.map(({ name, status }) => ({ name, status })), synthetic_account: report.synthetic_account }, null, 2));
