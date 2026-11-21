import { chromium } from "playwright";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "").replace("Z", "Z");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-live-browser-group-registration`);
await mkdir(evidenceDir, { recursive: false });
const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const email = `group-browser-smoke-${suffix}@example.test`;
const password = `Gx!${randomBytes(18).toString("base64url")}`;
const report = { started_at: new Date().toISOString(), status: "STARTED", synthetic_email: email, steps: [], console_errors: [], failed_requests: [] };
const step = name => report.steps.push({ name, at: new Date().toISOString() });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("console", message => { if (message.type() === "error") report.console_errors.push(message.text()); });
page.on("requestfailed", request => report.failed_requests.push({ url: request.url(), error: request.failure()?.errorText }));

try {
  await page.goto("https://academixy.com/register", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Multi-Campus/ }).click();
  await page.getByRole("button", { name: "Continue to account details" }).click();
  await page.getByPlaceholder("John").fill("GroupBrowser");
  await page.getByPlaceholder("Doe").fill("SmokeTest");
  await page.getByPlaceholder("you@school.com").fill(email);
  await page.getByPlaceholder("+27 21 555 0100").fill("+27000000000");
  const passwords = page.locator('input[type="password"]');
  await passwords.nth(0).fill(password);
  await passwords.nth(1).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "Organization Details" }).waitFor();
  step("multi-campus account step reached organization form");

  await page.getByPlaceholder("e.g., ABC Education Trust").fill(`Synthetic Education Group ${suffix}`);
  await page.getByPlaceholder("e.g., 5").fill("2");
  await page.getByText("Select province", { exact: true }).click();
  await page.getByRole("option", { name: "Gauteng" }).click();
  await page.getByPlaceholder("e.g., Johannesburg").fill("Synthetic Test City");
  await page.getByPlaceholder("Headquarters address").fill("Synthetic group browser test record");
  await page.getByPlaceholder("+27 11 555 0200").fill("+27000000000");
  await page.getByPlaceholder("Principal or head of primary campus").fill("Synthetic Group Principal");
  await page.getByText("Select primary campus range", { exact: true }).click();
  await page.getByRole("option", { name: "101-300 students" }).click();
  await page.screenshot({ path: path.join(evidenceDir, "01-group-details.png"), fullPage: true });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "Review & Subscribe" }).waitFor();
  await page.getByText("Legacy (Multi-Campus)").waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "02-group-review.png"), fullPage: true });
  step("multi-campus review rendered with required primary-campus data");

  const registrationResponse = page.waitForResponse(response => response.url().endsWith("/api/auth/register") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create Account" }).click();
  const registration = await registrationResponse;
  if (registration.status() !== 201) throw new Error(`group registration returned ${registration.status()}: ${(await registration.text()).slice(0, 300)}`);
  await page.getByRole("heading", { name: "Welcome to Academixy!" }).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "03-group-success.png"), fullPage: true });
  step("multi-campus registration returned 201");

  await page.getByRole("button", { name: /Go to Login/ }).click();
  await page.getByPlaceholder("you@academixy.com").fill(email);
  await page.locator('input[type="password"]').fill(password);
  const loginResponse = page.waitForResponse(response => response.url().endsWith("/api/auth/login") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Sign In" }).click();
  if ((await loginResponse).status() !== 200) throw new Error("group administrator login failed");
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(evidenceDir, "04-group-dashboard.png"), fullPage: true });
  step("multi-campus administrator logged in and dashboard rendered");
  report.status = "PASS";
} catch (error) {
  report.status = "FAIL";
  report.error = error instanceof Error ? error.message : String(error);
  await page.screenshot({ path: path.join(evidenceDir, "failure.png"), fullPage: true }).catch(() => undefined);
  throw error;
} finally {
  report.completed_at = new Date().toISOString();
  await writeFile(path.join(evidenceDir, "browser-report.json"), JSON.stringify(report, null, 2));
  await context.close();
  await browser.close();
  console.log(JSON.stringify({ evidence: evidenceDir, status: report.status, synthetic_email: email, steps: report.steps, console_error_count: report.console_errors.length, failed_request_count: report.failed_requests.length }, null, 2));
}
