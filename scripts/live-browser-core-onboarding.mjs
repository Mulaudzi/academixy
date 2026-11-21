import { chromium } from "playwright";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = "https://academixy.com";
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "").replace("Z", "Z");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-live-browser-core-onboarding`);
await mkdir(evidenceDir, { recursive: false });

const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const ownerEmail = `core-owner-${suffix}@example.test`;
const teacherEmail = `core-teacher-${suffix}@example.test`;
const studentEmail = `core-student-${suffix}@example.test`;
const password = `Cx!${randomBytes(18).toString("base64url")}`;
const schoolName = `Core Workflow School ${suffix}`;
const subjectName = `Synthetic Mathematics ${suffix}`;
const teacherName = `Synthetic Teacher ${suffix}`;
const className = `Synthetic Class ${suffix}`;
const studentName = `Synthetic Student ${suffix}`;

const report = {
  started_at: new Date().toISOString(),
  status: "STARTED",
  scope: "Hosted owner registration and enabled nonfinancial subject, teacher, class and student UI workflows",
  synthetic_records: { owner_email: ownerEmail, teacher_email: teacherEmail, student_email: studentEmail, school_name: schoolName },
  steps: [],
  responses: [],
  console_errors: [],
  failed_requests: [],
};
const step = name => report.steps.push({ name, at: new Date().toISOString() });
const expectSuccess = async (responsePromise, name) => {
  const response = await responsePromise;
  const text = await response.text();
  report.responses.push({ name, method: response.request().method(), path: new URL(response.url()).pathname, status: response.status() });
  if (!response.ok()) throw new Error(`${name} returned ${response.status()}: ${text.slice(0, 240)}`);
  return response;
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("console", message => {
  if (message.type() === "error") report.console_errors.push({ url: page.url(), message: message.text() });
});
page.on("requestfailed", request => {
  report.failed_requests.push({ method: request.method(), url: request.url(), error: request.failure()?.errorText });
});

const waitForMutation = (method, pathname) => page.waitForResponse(response => {
  const url = new URL(response.url());
  return response.request().method() === method && url.pathname === `/api${pathname}`;
});
const rowWithText = text => page.locator("tbody tr").filter({ hasText: text });

try {
  await page.goto(`${origin}/register`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Single School/ }).click();
  await page.getByRole("button", { name: "Continue to account details" }).click();
  await page.getByPlaceholder("John").fill("Core");
  await page.getByPlaceholder("Doe").fill("WorkflowOwner");
  await page.getByPlaceholder("you@school.com").fill(ownerEmail);
  await page.getByPlaceholder("+27 21 555 0100").first().fill("+27000000000");
  const registrationPasswords = page.locator('input[type="password"]');
  await registrationPasswords.nth(0).fill(password);
  await registrationPasswords.nth(1).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByPlaceholder("e.g., Stellenbosch Academy").fill(schoolName);
  await page.getByText("Select province", { exact: true }).click();
  await page.getByRole("option", { name: "Gauteng" }).click();
  await page.getByPlaceholder("e.g., Stellenbosch", { exact: true }).fill("Synthetic Test City");
  await page.getByPlaceholder("Enter full school address").fill("Synthetic hosted core workflow record");
  await page.getByPlaceholder("+27 21 555 0100").fill("+27000000000");
  await page.getByPlaceholder("Dr. Sarah van der Merwe").fill("Synthetic Principal");
  await page.getByText("Select range", { exact: true }).click();
  await page.getByRole("option", { name: "1-100 students" }).click();
  await page.getByPlaceholder("1995").fill("2026");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "Review & Subscribe" }).waitFor();
  const registrationResponse = waitForMutation("POST", "/auth/register");
  await page.getByRole("button", { name: "Create Account" }).click();
  await expectSuccess(registrationResponse, "register owner school");
  await page.getByRole("heading", { name: "Welcome to Academixy!" }).waitFor();
  step("registered a new synthetic single-school owner");

  await page.getByRole("button", { name: /Go to Login/ }).click();
  await page.getByPlaceholder("you@academixy.com").fill(ownerEmail);
  await page.locator('input[type="password"]').fill(password);
  const loginResponse = waitForMutation("POST", "/auth/login");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expectSuccess(loginResponse, "login owner");
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(evidenceDir, "01-owner-dashboard.png"), fullPage: true });
  step("owner dashboard rendered after authenticated login");

  await page.goto(`${origin}/dashboard/subjects`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Subjects", exact: true }).waitFor();
  await page.getByRole("button", { name: "Add Subject", exact: true }).click();
  await page.locator("#core-name").fill(subjectName);
  await page.locator("#core-code").fill(`M${Date.now().toString().slice(-6)}`);
  await page.locator("#core-description").fill("Synthetic hosted workflow subject");
  const subjectResponse = waitForMutation("POST", "/subjects");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expectSuccess(subjectResponse, "create subject");
  await rowWithText(subjectName).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await rowWithText(subjectName).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "02-subject.png"), fullPage: true });
  step("subject creation persisted across browser reload");

  await page.goto(`${origin}/dashboard/teachers`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Teachers", exact: true }).waitFor();
  await page.getByRole("button", { name: "Add Teacher", exact: true }).click();
  await page.locator("#core-first_name").fill("Synthetic");
  await page.locator("#core-last_name").fill(`Teacher ${suffix}`);
  await page.locator("#core-email").fill(teacherEmail);
  await page.locator("#core-phone").fill("+27000000001");
  await page.locator("#core-password").fill(password);
  await page.locator("#core-qualification").fill("Synthetic qualification");
  await page.locator("#core-specialization").fill("Mathematics");
  await page.locator("#core-experience_years").fill("5");
  await page.locator("#core-hire_date").fill("2026-01-01");
  const teacherResponse = waitForMutation("POST", "/teachers");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expectSuccess(teacherResponse, "create teacher");
  await rowWithText(teacherEmail).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await rowWithText(teacherEmail).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "03-teacher.png"), fullPage: true });
  step("teacher account creation persisted across browser reload");

  await page.goto(`${origin}/dashboard/classes`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Classes", exact: true }).waitFor();
  await page.getByRole("button", { name: /^Add Class(?:e)?$/ }).click();
  await page.locator("#core-name").fill(className);
  await page.locator("#core-grade").fill("10");
  await page.locator("#core-section").fill("A");
  await page.locator("#core-class_teacher_id").selectOption({ label: teacherName });
  await page.locator("#core-capacity").fill("40");
  await page.locator("#core-academic_year").fill("2026");
  const classResponse = waitForMutation("POST", "/classes");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expectSuccess(classResponse, "create class");
  await rowWithText(className).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await rowWithText(className).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "04-class.png"), fullPage: true });
  step("class creation with teacher reference persisted across browser reload");

  await page.goto(`${origin}/dashboard/students`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Students", exact: true }).waitFor();
  await page.getByRole("button", { name: "Add Student", exact: true }).click();
  await page.locator("#core-first_name").fill("Synthetic");
  await page.locator("#core-last_name").fill(`Student ${suffix}`);
  await page.locator("#core-email").fill(studentEmail);
  await page.locator("#core-phone").fill("+27000000002");
  await page.locator("#core-password").fill(password);
  await page.locator("#core-date_of_birth").fill("2010-01-01");
  await page.locator("#core-gender").selectOption("other");
  await page.locator("#core-grade").fill("10");
  await page.locator("#core-class_id").selectOption({ label: className });
  await page.locator("#core-address").fill("Synthetic learner address");
  await page.locator("#core-medical_info").fill("Synthetic test record only");
  await page.locator("#core-emergency_contact").fill("+27000000003");
  const studentResponse = waitForMutation("POST", "/students");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expectSuccess(studentResponse, "create student");
  await rowWithText(studentEmail).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  const studentRow = rowWithText(studentEmail);
  await studentRow.waitFor();
  await studentRow.getByRole("button", { name: "Edit", exact: true }).click();
  await page.locator("#core-phone").fill("+27000000004");
  const updateResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === "PUT" && /^\/api\/students\/\d+$/.test(url.pathname);
  });
  const updateListResponse = waitForMutation("GET", "/students");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expectSuccess(updateResponse, "update student");
  await expectSuccess(updateListResponse, "refresh students after update");
  await page.reload({ waitUntil: "networkidle" });
  await rowWithText(studentEmail).waitFor();
  await page.screenshot({ path: path.join(evidenceDir, "05-student.png"), fullPage: true });
  step("student creation, class assignment and edit persisted across browser reload");

  if (report.console_errors.length) throw new Error(`browser recorded ${report.console_errors.length} console error(s)`);
  if (report.failed_requests.length) throw new Error(`browser recorded ${report.failed_requests.length} failed request(s)`);
  report.status = "PASS";
} catch (error) {
  report.status = "FAIL";
  report.error = error instanceof Error ? error.stack : String(error);
  await page.screenshot({ path: path.join(evidenceDir, "failure.png"), fullPage: true }).catch(() => undefined);
  throw error;
} finally {
  report.completed_at = new Date().toISOString();
  // Generated passwords and session tokens are intentionally never persisted.
  await writeFile(path.join(evidenceDir, "browser-report.json"), JSON.stringify(report, null, 2));
  await context.close();
  await browser.close();
  console.log(JSON.stringify({
    evidence: evidenceDir,
    status: report.status,
    steps: report.steps.map(({ name }) => name),
    responses: report.responses,
    console_error_count: report.console_errors.length,
    failed_request_count: report.failed_requests.length,
  }, null, 2));
}
