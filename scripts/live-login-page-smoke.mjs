import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "").replace("Z", "Z");
const evidenceDir = path.resolve("storage", "deployments", `${stamp}-live-login-page`);
await mkdir(evidenceDir, { recursive: false });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
try {
  await page.goto("https://academixy.com/login", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Welcome back" }).waitFor();
  const body = await page.locator("body").innerText();
  if (body.includes("Demo Credentials") || body.includes("Test@123")) throw new Error("Legacy demo credentials remain visible");
  await page.screenshot({ path: path.join(evidenceDir, "login-page.png"), fullPage: true });
  const report = { status: "PASS", url: page.url(), demo_credentials_absent: true, console_errors: errors };
  await writeFile(path.join(evidenceDir, "login-page.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ evidence: evidenceDir, ...report }, null, 2));
} finally {
  await browser.close();
}
