import { chromium } from "playwright";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "").replace("Z", "Z");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-live-browser-registration`);
await mkdir(evidenceDir, { recursive: false });
const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const email = `browser-smoke-${suffix}@example.test`;
const password = `Bx!${randomBytes(18).toString("base64url")}`;
const report = { started_at: new Date().toISOString(), status: "STARTED", synthetic_email: email, steps: [], console_errors: [], failed_requests: [] };
const step = (name) => report.steps.push({ name, at: new Date().toISOString() });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("console", message => { if (message.type() === "error") report.console_errors.push(message.text()); });
page.on("requestfailed", request => report.failed_requests.push({ url: request.url(), error: request.failure()?.errorText }));

try {
  await page.goto("https://academixy.com/register", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Get Started" }).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "01-register-type.png"), fullPage: true });
  step("registration page rendered");

  await page.getByRole("button", { name: /Single School/ }).click();
  await page.getByRole("button", { name: "Continue to account details" }).click();
  await page.getByPlaceholder("John").fill("Browser");
  await page.getByPlaceholder("Doe").fill("SmokeTest");
  await page.getByPlaceholder("you@school.com").fill(email);
  await page.getByPlaceholder("+27 21 555 0100").first().fill("+27000000000");
  const passwords = page.locator('input[type="password"]');
  await passwords.nth(0).fill("Abc123!");
  await passwords.nth(1).fill("Abc123!");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Use 8 to 1024 characters with at least one letter and one number").waitFor();
  step("browser rejected seven-character password");
  await passwords.nth(0).fill(password);
  await passwords.nth(1).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByPlaceholder("e.g., Stellenbosch Academy").fill(`Browser Synthetic School ${suffix}`);
  await page.getByText("Select province", { exact: true }).click();
  await page.getByRole("option", { name: "Gauteng" }).click();
  await page.getByPlaceholder("e.g., Stellenbosch", { exact: true }).fill("Synthetic Test City");
  await page.getByPlaceholder("Enter full school address").fill("Synthetic browser test record");
  await page.getByPlaceholder("+27 21 555 0100").fill("+27000000000");
  await page.getByPlaceholder("Dr. Sarah van der Merwe").fill("Synthetic Principal");
  await page.getByText("Select range", { exact: true }).click();
  await page.getByRole("option", { name: "1-100 students" }).click();
  await page.getByPlaceholder("1995").fill("2026");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "Review & Subscribe" }).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "02-register-review.png"), fullPage: true });
  step("review rendered with synthetic school data");

  const registrationResponse = page.waitForResponse(response => response.url().endsWith("/api/auth/register") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create Account" }).click();
  const response = await registrationResponse;
  if (response.status() !== 201) throw new Error(`browser registration returned ${response.status()}`);
  await page.getByRole("heading", { name: "Welcome to Academixy!" }).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "03-register-success.png"), fullPage: true });
  step("browser registration returned 201 and success view rendered");

  await page.getByRole("button", { name: /Go to Login/ }).click();
  await page.getByPlaceholder("you@academixy.com").fill(email);
  await page.locator('input[type="password"]').fill(password);
  const loginResponse = page.waitForResponse(response => response.url().endsWith("/api/auth/login") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Sign In" }).click();
  const login = await loginResponse;
  if (login.status() !== 200) throw new Error(`browser login returned ${login.status()}`);
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  if (!(await page.evaluate(() => Boolean(localStorage.getItem("auth_token"))))) throw new Error("browser session token was not stored");
  await page.screenshot({ path: path.join(evidenceDir, "04-dashboard.png"), fullPage: true });
  step("browser login returned 200 and dashboard rendered");

  await page.goto("https://academixy.com/dashboard/students", { waitUntil: "networkidle" });
  if (page.url().includes("/login")) throw new Error("authenticated students page redirected to login");
  await page.screenshot({ path: path.join(evidenceDir, "05-students.png"), fullPage: true });
  step("authenticated students page rendered");

  report.status = "PASS";
} catch (error) {
  report.status = "FAIL";
  report.error = error instanceof Error ? error.message : String(error);
  await page.screenshot({ path: path.join(evidenceDir, "failure.png"), fullPage: true }).catch(() => undefined);
  throw error;
} finally {
  report.completed_at = new Date().toISOString();
  // The generated password and session tokens are intentionally never persisted.
  await writeFile(path.join(evidenceDir, "browser-report.json"), JSON.stringify(report, null, 2));
  await context.close();
  await browser.close();
  console.log(JSON.stringify({ evidence: evidenceDir, status: report.status, synthetic_email: email, steps: report.steps, console_error_count: report.console_errors.length, failed_request_count: report.failed_requests.length }, null, 2));
}
