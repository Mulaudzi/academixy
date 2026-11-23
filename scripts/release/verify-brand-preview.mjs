import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = (process.argv[2] || "http://127.0.0.1:4173").replace(/\/$/, "");
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "");
const evidence = path.resolve("storage", "checkpoints", `${stamp}-brand-preview`);
await mkdir(evidence, { recursive: false });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("console", message => {
  if (message.type() === "error") errors.push(message.text());
});

try {
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const nav = await page.locator('nav img[src*="academixy-icon"]').first().evaluate(element => ({
    source: element.getAttribute("src"),
    naturalWidth: element.naturalWidth,
    naturalHeight: element.naturalHeight,
    displayWidth: element.getBoundingClientRect().width,
    displayHeight: element.getBoundingClientRect().height,
  }));
  await page.screenshot({ path: path.join(evidence, "home.png") });

  await page.goto(`${origin}/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const loginLogos = await page.locator('img[src*="academixy"]').evaluateAll(elements => elements.map(element => ({
    source: element.getAttribute("src"),
    naturalWidth: element.naturalWidth,
    naturalHeight: element.naturalHeight,
    displayWidth: element.getBoundingClientRect().width,
    displayHeight: element.getBoundingClientRect().height,
  })));
  await page.screenshot({ path: path.join(evidence, "login.png") });

  const favicon = await page.request.get(`${origin}/branding/academixy-icon-32.png`);
  const report = {
    status: errors.length || !nav.naturalWidth || loginLogos.some(item => !item.naturalWidth) || favicon.status() !== 200 ? "FAIL" : "PASS",
    origin,
    nav,
    loginLogos,
    faviconStatus: favicon.status(),
    consoleErrors: errors,
  };
  await writeFile(path.join(evidence, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ evidence, ...report }, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
} finally {
  await browser.close();
}
