import { chromium } from "playwright";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = "https://academixy.com";
const apiOrigin = `${origin}/api`;
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-live-role-audit`);
await mkdir(evidenceDir, { recursive: false });

const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const password = `Ax!${randomBytes(20).toString("base64url")}`;
const accounts = {};
const report = {
  started_at: new Date().toISOString(),
  origin,
  status: "STARTED",
  scope: "Fresh synthetic school; admin, teacher, student, parent, staff and driver browser logins; visible nonfinancial routes; disabled-module boundary checks",
  synthetic_accounts: [],
  setup: [],
  journeys: [],
  disabled_boundaries: [],
  console_errors: [],
  failed_requests: [],
};

async function request(name, pathname, { token, ...options } = {}) {
  const response = await fetch(apiOrigin + pathname, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text.slice(0, 400); }
  report.setup.push({ name, method: options.method || "GET", pathname, status: response.status });
  if (!response.ok || body?.success === false) throw new Error(`${name}: ${response.status} ${body?.message || text.slice(0, 180)}`);
  return { response, body };
}

const emailFor = role => `role-audit-${role}-${suffix}@example.test`;
accounts.admin = { email: emailFor("admin"), password };
const registration = await request("register synthetic school administrator", "/auth/register", {
  method: "POST",
  body: JSON.stringify({
    ...accounts.admin,
    first_name: "RoleAudit", last_name: "Administrator", phone: "+27000000010",
    subscription_tier: "essential", school_name: `Role Audit School ${suffix}`,
    province: "Gauteng", city: "Synthetic Test City", address: "Synthetic browser audit record",
    school_phone: "+27000000011", principal_name: "Synthetic Principal", student_count: "25", year_founded: "2026",
  }),
});
const schoolId = Number(registration.body?.data?.school_id);
const adminLogin = await request("login synthetic administrator", "/auth/login", {
  method: "POST", body: JSON.stringify(accounts.admin),
});
const adminToken = adminLogin.body?.data?.token;
if (!adminToken || !schoolId) throw new Error("registration/login did not return an administrator token and school id");

async function createProfile(role, pathname, fields) {
  accounts[role] = { email: emailFor(role), password };
  const created = await request(`create synthetic ${role}`, pathname, {
    token: adminToken,
    method: "POST",
    body: JSON.stringify({
      first_name: "RoleAudit", last_name: role[0].toUpperCase() + role.slice(1),
      email: accounts[role].email, password, phone: "+27000000012", ...fields,
    }),
  });
  report.synthetic_accounts.push({ role, email: accounts[role].email, record_id: created.body?.data?.id ?? created.body?.data?.[role + "s"]?.id ?? null });
  return created.body;
}

await createProfile("teacher", "/teachers", { qualification: "Synthetic qualification", specialization: "Browser QA", experience_years: 2, hire_date: "2026-01-01" });
const parent = await createProfile("parent", "/parents", { occupation: "Synthetic", city: "Test City", address: "Synthetic record" });
const parentId = Number(parent.data?.id ?? parent.data?.parents?.id);
await createProfile("student", "/students", { date_of_birth: "2010-01-01", gender: "other", grade: "10", parent_id: parentId || undefined, address: "Synthetic record", medical_info: "Synthetic only", emergency_contact: "+27000000013" });
await createProfile("staff", "/staff", { school_id: schoolId, department: "Operations", position: "Synthetic Assistant", hire_date: "2026-01-01", address: "Synthetic record" });

accounts.driver = { email: emailFor("driver"), password };
const driverUser = await request("create synthetic driver account", "/users", {
  token: adminToken, method: "POST",
  body: JSON.stringify({ first_name: "RoleAudit", last_name: "Driver", ...accounts.driver, phone: "+27000000014", role: "driver" }),
});
const driverUserId = Number(driverUser.body?.data?.users?.id ?? driverUser.body?.data?.id);
await request("create synthetic driver profile", "/drivers", {
  token: adminToken, method: "POST",
  body: JSON.stringify({ user_id: driverUserId, license_number: `SYN-${suffix}`, license_expiry_date: "2030-12-31", license_class: "C", emergency_contact_name: "Synthetic Contact", emergency_contact_phone: "+27000000015", employment_date: "2026-01-01" }),
});
report.synthetic_accounts.unshift({ role: "admin", email: accounts.admin.email, school_id: schoolId });
report.synthetic_accounts.push({ role: "driver", email: accounts.driver.email });

const roleRoutes = {
  admin: ["/dashboard", "/dashboard/students", "/dashboard/teachers", "/dashboard/parents", "/dashboard/staff", "/dashboard/drivers", "/dashboard/admissions", "/dashboard/classes", "/dashboard/subjects", "/dashboard/timetable", "/dashboard/exams", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/library", "/dashboard/transport", "/dashboard/events", "/dashboard/health", "/dashboard/discipline", "/dashboard/tasks", "/dashboard/alumni", "/dashboard/reports", "/dashboard/analytics", "/dashboard/settings"],
  teacher: ["/dashboard", "/dashboard/students", "/dashboard/classes", "/dashboard/subjects", "/dashboard/timetable", "/dashboard/exams", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/library", "/dashboard/transport", "/dashboard/events", "/dashboard/discipline", "/dashboard/teacher-profile", "/dashboard/settings"],
  student: ["/dashboard", "/dashboard/classes", "/dashboard/timetable", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/events", "/dashboard/library", "/dashboard/transport", "/dashboard/student-profile", "/help-center", "/dashboard/settings"],
  parent: ["/dashboard", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/events", "/dashboard/library", "/dashboard/transport", "/dashboard/health", "/dashboard/parent-profile", "/dashboard/settings"],
  staff: ["/dashboard", "/dashboard/staff", "/dashboard/library", "/dashboard/transport", "/dashboard/tasks", "/dashboard/staff-profile", "/dashboard/settings"],
  driver: ["/dashboard", "/dashboard/driver-profile"],
};

const browser = await chromium.launch({ headless: true });
try {
  for (const [role, routes] of Object.entries(roleRoutes)) {
    const context = await browser.newContext({ viewport: { width: 1365, height: 900 } });
    const page = await context.newPage();
    const journey = { role, login: "NOT_RUN", routes: [] };
    const roleConsole = [];
    const roleFailures = [];
    page.on("console", message => { if (message.type() === "error") roleConsole.push({ url: page.url(), message: message.text() }); });
    page.on("requestfailed", request => roleFailures.push({ method: request.method(), url: request.url(), error: request.failure()?.errorText }));
    try {
      await page.goto(`${origin}/login`, { waitUntil: "networkidle" });
      await page.getByPlaceholder("you@academixy.com").fill(accounts[role].email);
      await page.locator('input[type="password"]').fill(accounts[role].password);
      const loginResponse = page.waitForResponse(response => response.url().endsWith("/api/auth/login") && response.request().method() === "POST");
      await page.getByRole("button", { name: "Sign In" }).click();
      const response = await loginResponse;
      journey.login = response.status() === 200 ? "PASS" : `FAIL_${response.status()}`;
      if (!response.ok()) throw new Error(`${role} browser login returned ${response.status()}`);
      await page.waitForURL("**/dashboard", { timeout: 20000 });
      await page.getByText("Loading school data…").waitFor({ state: "hidden", timeout: 20000 });
      await page.waitForTimeout(250);
      for (const route of routes) {
        const beforeConsole = roleConsole.length;
        const beforeFailures = roleFailures.length;
        try {
          const navigation = await page.goto(origin + route, { waitUntil: "networkidle", timeout: 30000 });
          await page.locator("h1").first().waitFor({ timeout: 10000 });
          const finalPath = new URL(page.url()).pathname;
          const alerts = await page.locator('[role="alert"]').allTextContents();
          const state = finalPath === "/dashboard" && route !== "/dashboard" ? "GUARDED" : "PASS";
          journey.routes.push({ route, final_path: finalPath, http_status: navigation?.status(), state, alerts, console_errors: roleConsole.length - beforeConsole, failed_requests: roleFailures.length - beforeFailures });
        } catch (error) {
          journey.routes.push({ route, final_path: new URL(page.url()).pathname, state: "FAIL", error: error instanceof Error ? error.message : String(error), console_errors: roleConsole.length - beforeConsole, failed_requests: roleFailures.length - beforeFailures });
        }
      }
      await page.screenshot({ path: path.join(evidenceDir, `${role}-final.png`), fullPage: true });
    } catch (error) {
      journey.error = error instanceof Error ? error.stack : String(error);
      await page.screenshot({ path: path.join(evidenceDir, `${role}-failure.png`), fullPage: true }).catch(() => undefined);
    } finally {
      report.console_errors.push(...roleConsole.map(item => ({ role, ...item })));
      report.failed_requests.push(...roleFailures.map(item => ({ role, ...item })));
      report.journeys.push(journey);
      await context.close();
    }
  }
} finally {
  await browser.close();
}

for (const [name, pathname] of [["finance", "/invoices"], ["payroll", "/payroll/records"], ["messaging", "/contacts"]]) {
  const response = await fetch(apiOrigin + pathname, { headers: { Accept: "application/json", Authorization: `Bearer ${adminToken}` } });
  report.disabled_boundaries.push({ module: name, pathname, status: response.status, expected: 503, state: response.status === 503 ? "PASS" : "FAIL" });
}

const failedRoutes = report.journeys.flatMap(journey => journey.routes.filter(route => route.state === "FAIL").map(route => ({ role: journey.role, ...route })));
const failedLogins = report.journeys.filter(journey => journey.login !== "PASS");
const visibleAlerts = report.journeys.flatMap(journey => journey.routes.filter(route => route.alerts?.length).map(route => ({ role: journey.role, route: route.route, alerts: route.alerts })));
report.summary = {
  accounts_created: report.synthetic_accounts.length,
  roles_tested: report.journeys.length,
  routes_tested: report.journeys.reduce((total, journey) => total + journey.routes.length, 0),
  route_failures: failedRoutes.length,
  login_failures: failedLogins.length,
  console_error_count: report.console_errors.length,
  failed_request_count: report.failed_requests.length,
  visible_alert_count: visibleAlerts.length,
};
report.status = failedRoutes.length || failedLogins.length || visibleAlerts.length || report.disabled_boundaries.some(item => item.state !== "PASS") ? "FAIL" : "PASS";
report.completed_at = new Date().toISOString();
// Generated passwords, access tokens and refresh tokens are intentionally never persisted.
await writeFile(path.join(evidenceDir, "role-audit.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ evidence: evidenceDir, status: report.status, summary: report.summary, failures: failedRoutes.slice(0, 20) }, null, 2));
if (report.status !== "PASS") process.exitCode = 1;
