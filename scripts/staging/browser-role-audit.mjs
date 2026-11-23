import { chromium } from "playwright";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const state = JSON.parse(await readFile(new URL("../../config/staging.local.json", import.meta.url), "utf8"));
const origin = String(state.base_url || "https://academixy.com/staging").replace(/\/$/, "");
const accounts = Object.fromEntries(state.test_accounts.map(account => [account.role, account]));
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-path-staging-browser`);
await mkdir(evidenceDir, { recursive: false });

const routes = {
  admin: ["/dashboard", "/dashboard/students", "/dashboard/teachers", "/dashboard/parents", "/dashboard/staff", "/dashboard/admissions", "/dashboard/classes", "/dashboard/subjects", "/dashboard/timetable", "/dashboard/exams", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/library", "/dashboard/transport", "/dashboard/events", "/dashboard/health", "/dashboard/discipline", "/dashboard/tasks", "/dashboard/alumni", "/dashboard/reports", "/dashboard/analytics", "/dashboard/settings"],
  teacher: ["/dashboard", "/dashboard/students", "/dashboard/classes", "/dashboard/subjects", "/dashboard/timetable", "/dashboard/exams", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/library", "/dashboard/events", "/dashboard/teacher-profile", "/dashboard/settings"],
  student: ["/dashboard", "/dashboard/classes", "/dashboard/timetable", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/events", "/dashboard/library", "/dashboard/student-profile", "/help-center", "/dashboard/settings"],
  parent: ["/dashboard", "/dashboard/grades", "/dashboard/assignments", "/dashboard/attendance", "/dashboard/events", "/dashboard/library", "/dashboard/health", "/dashboard/parent-profile", "/dashboard/settings"],
  staff: ["/dashboard", "/dashboard/staff", "/dashboard/library", "/dashboard/transport", "/dashboard/tasks", "/dashboard/staff-profile", "/dashboard/settings"],
  driver: ["/dashboard", "/dashboard/driver-profile"],
};

const report = {
  started_at: new Date().toISOString(),
  origin,
  scope: "Isolated synthetic path-staging role login, refresh, deep-link and visible-route audit",
  credentials_persisted: false,
  journeys: [],
  console_errors: [],
  failed_requests: [],
};

const browser = await chromium.launch({ headless: true });
try {
  for (const [role, roleRoutes] of Object.entries(routes)) {
    const account = accounts[role];
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const journey = { role, login: "NOT_RUN", refresh: "NOT_RUN", styled: "NOT_RUN", routes: [] };
    const consoleErrors = [];
    const failedRequests = [];
    page.on("console", message => {
      if (message.type() === "error") consoleErrors.push({ url: page.url(), message: message.text().slice(0, 500) });
    });
    page.on("requestfailed", request => failedRequests.push({ method: request.method(), url: request.url(), error: request.failure()?.errorText }));

    try {
      if (!account) throw new Error(`No synthetic ${role} account in staging state`);
      await page.goto(`${origin}/login`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.getByPlaceholder("you@academixy.com").fill(account.email);
      await page.locator('input[type="password"]').fill(account.password);
      const loginResponse = page.waitForResponse(response => response.url().endsWith("/staging/api/auth/login") && response.request().method() === "POST", { timeout: 30000 });
      await page.getByRole("button", { name: "Sign In" }).click();
      const response = await loginResponse;
      journey.login = response.status() === 200 ? "PASS" : `FAIL_${response.status()}`;
      if (!response.ok()) throw new Error(`${role} login returned ${response.status()}`);
      await page.waitForURL(/\/staging\/dashboard(?:[/?#]|$)/, { timeout: 30000 });
      await page.locator("body").waitFor({ state: "visible" });
      await page.locator("h1").first().waitFor({ timeout: 20000 });
      await page.waitForTimeout(1500);

      const styles = await page.evaluate(() => {
        const body = getComputedStyle(document.body);
        const root = document.querySelector("#root");
        return { stylesheetCount: document.styleSheets.length, bodyFont: body.fontFamily, rootWidth: root?.getBoundingClientRect().width ?? 0 };
      });
      journey.styled = styles.stylesheetCount > 0 && styles.rootWidth > 1000 && !styles.bodyFont.includes("Times New Roman") ? "PASS" : "FAIL";
      journey.style_evidence = styles;

      await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
      await page.locator("h1").first().waitFor({ timeout: 20000 });
      await page.waitForTimeout(1500);
      journey.refresh = new URL(page.url()).pathname.startsWith("/staging/dashboard") ? "PASS" : "FAIL";
      await page.screenshot({ path: path.join(evidenceDir, `${role}-dashboard.png`), fullPage: true });

      for (const route of roleRoutes) {
        const beforeConsole = consoleErrors.length;
        const beforeFailures = failedRequests.length;
        try {
          const navigation = await page.goto(origin + route, { waitUntil: "domcontentloaded", timeout: 30000 });
          await page.locator("body").waitFor({ state: "visible", timeout: 10000 });
          await page.locator("h1").first().waitFor({ timeout: 15000 });
          await page.waitForTimeout(750);
          const finalPath = new URL(page.url()).pathname;
          const expectedPath = `/staging${route}`;
          const guarded = finalPath === "/staging/dashboard" && route !== "/dashboard";
          const leftStaging = !finalPath.startsWith("/staging/") && finalPath !== "/staging";
          journey.routes.push({
            route,
            final_path: finalPath,
            http_status: navigation?.status(),
            state: leftStaging ? "FAIL_LEFT_STAGING" : guarded ? "GUARDED" : finalPath === expectedPath ? "PASS" : "PASS_RENDERED",
            console_errors: consoleErrors.length - beforeConsole,
            failed_requests: failedRequests.length - beforeFailures,
          });
        } catch (error) {
          journey.routes.push({ route, final_path: new URL(page.url()).pathname, state: "FAIL", error: String(error).slice(0, 700), console_errors: consoleErrors.length - beforeConsole, failed_requests: failedRequests.length - beforeFailures });
        }
      }
    } catch (error) {
      journey.error = error instanceof Error ? error.stack : String(error);
      await page.screenshot({ path: path.join(evidenceDir, `${role}-failure.png`), fullPage: true }).catch(() => undefined);
    } finally {
      report.console_errors.push(...consoleErrors.map(item => ({ role, ...item })));
      report.failed_requests.push(...failedRequests.map(item => ({ role, ...item })));
      report.journeys.push(journey);
      await context.close();
    }
  }
} finally {
  await browser.close();
}

const failedRoutes = report.journeys.flatMap(journey => journey.routes.filter(route => route.state.startsWith("FAIL")).map(route => ({ role: journey.role, ...route })));
const failedLogins = report.journeys.filter(journey => journey.login !== "PASS");
const failedRefreshes = report.journeys.filter(journey => journey.refresh !== "PASS");
const failedStyles = report.journeys.filter(journey => journey.styled !== "PASS");
report.summary = {
  roles_tested: report.journeys.length,
  routes_tested: report.journeys.reduce((sum, journey) => sum + journey.routes.length, 0),
  login_failures: failedLogins.length,
  refresh_failures: failedRefreshes.length,
  style_failures: failedStyles.length,
  route_failures: failedRoutes.length,
  guarded_routes: report.journeys.reduce((sum, journey) => sum + journey.routes.filter(route => route.state === "GUARDED").length, 0),
  console_error_count: report.console_errors.length,
  failed_request_count: report.failed_requests.length,
};
report.status = failedLogins.length || failedRefreshes.length || failedStyles.length || failedRoutes.length ? "FAIL" : "PASS";
report.completed_at = new Date().toISOString();
await writeFile(path.join(evidenceDir, "role-audit.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ evidence: evidenceDir, status: report.status, summary: report.summary, failures: failedRoutes.slice(0, 20) }, null, 2));
if (report.status !== "PASS") process.exitCode = 1;
