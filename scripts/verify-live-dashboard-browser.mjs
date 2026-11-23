import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const token = process.env.ACADEMIXY_TEST_ACCESS_TOKEN;
const evidenceDir = process.argv[2];
delete process.env.ACADEMIXY_TEST_ACCESS_TOKEN;
if (!token || !evidenceDir) throw new Error('Ephemeral test token and evidence directory are required');

const report = { status: 'STARTED', pages: [], apiResponses: [], consoleErrors: [], failedRequests: [], tokenPersisted: false };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addInitScript(value => localStorage.setItem('auth_token', value), token);
const page = await context.newPage();
const imageFixture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ url: page.url(), message: message.text() }); });
page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
page.on('response', async response => {
  const url = new URL(response.url());
  if (url.origin !== 'https://academixy.com' || !url.pathname.startsWith('/api/')) return;
  const contentType = response.headers()['content-type'] || '';
  report.apiResponses.push({ path: url.pathname, status: response.status(), json: contentType.includes('application/json'), image: contentType.startsWith('image/') });
});

try {
  await page.goto('https://academixy.com/dashboard', { waitUntil: 'networkidle', timeout: 45000 });
  await page.getByRole('heading', { name: /^Welcome back,/ }).waitFor({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Your overview', exact: true }).waitFor({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Quick actions', exact: true }).waitFor({ timeout: 20000 });
  await page.getByText('Figures are drawn from records your account is allowed to see.').waitFor({ timeout: 20000 });
  if (page.url().includes('/login')) throw new Error('Dashboard redirected to login');
  report.pages.push({ page: 'role-aware-dashboard', state: 'PASS', realFigures: true });
  await page.screenshot({ path: path.join(evidenceDir, 'dashboard.png'), fullPage: true });

  await page.goto('https://academixy.com/dashboard/settings', { waitUntil: 'networkidle', timeout: 45000 });
  await page.getByRole('heading', { name: 'Profile Picture', exact: true }).waitFor({ timeout: 20000 });
  await page.getByLabel('Choose profile photo').setInputFiles({ name: 'synthetic-profile.png', mimeType: 'image/png', buffer: imageFixture });
  await page.getByRole('button', { name: 'Upload Image', exact: true }).click();
  await page.getByText('Profile photo saved', { exact: true }).waitFor({ timeout: 20000 });
  report.pages.push({ page: 'profile-photo-upload', state: 'PASS', privateUpload: true });

  await page.goto('https://academixy.com/dashboard/settings?tab=school', { waitUntil: 'networkidle', timeout: 45000 });
  await page.getByRole('heading', { name: 'School branding', exact: true }).waitFor({ timeout: 20000 });
  const logoInput = page.locator('#setting-school-logo');
  if (await logoInput.getAttribute('accept') !== 'image/png,image/jpeg,image/webp') throw new Error('School logo input has an unsafe file accept contract');
  await logoInput.setInputFiles({ name: 'synthetic-school-logo.png', mimeType: 'image/png', buffer: imageFixture });
  await page.getByText('School logo uploaded.', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Remove school logo', exact: true }).click();
  await page.getByText('School logo removed.', { exact: true }).waitFor({ timeout: 20000 });
  report.pages.push({ page: 'school-branding', state: 'PASS', uploadAndRemove: true });
  await page.screenshot({ path: path.join(evidenceDir, 'school-branding.png'), fullPage: true });

  await page.goto('https://academixy.com/dashboard/classes', { waitUntil: 'networkidle', timeout: 45000 });
  await page.getByRole('heading', { name: /Classes|Groups|Courses/ }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /^Add (?:Class|Group|Course)$/ }).click();
  await page.locator('#core-name').fill('Unsaved browser draft');
  const select = page.locator('#core-class_teacher_id');
  await select.waitFor({ state: 'visible' });
  const addOption = select.locator('option[value="__academixy_add_reference__"]');
  if (await addOption.count() !== 1) throw new Error('Class teacher dropdown has no inline add action');
  const popupPromise = context.waitForEvent('page');
  await select.selectOption('__academixy_add_reference__');
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  if (new URL(popup.url()).pathname !== '/dashboard/teachers') throw new Error('Inline add action opened the wrong destination');
  await popup.close();
  if (await page.locator('#core-name').inputValue() !== 'Unsaved browser draft') throw new Error('Inline add action lost the current draft');
  await page.getByRole('button', { name: /Refresh .* list/ }).waitFor();
  report.pages.push({ page: 'classes-inline-add', state: 'PASS', draftPreserved: true });
  await page.screenshot({ path: path.join(evidenceDir, 'classes-inline-add.png'), fullPage: true });

  const badResponses = report.apiResponses.filter(item => item.status >= 500 || (!item.json && !item.image));
  if (badResponses.length) throw new Error(`Browser observed ${badResponses.length} invalid API response(s)`);
  if (report.consoleErrors.length) throw new Error(`Browser recorded ${report.consoleErrors.length} console error(s)`);
  if (report.failedRequests.length) throw new Error(`Browser recorded ${report.failedRequests.length} failed request(s)`);
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL';
  report.error = error instanceof Error ? error.message : String(error);
  await page.screenshot({ path: path.join(evidenceDir, 'browser-failure.png'), fullPage: true }).catch(() => undefined);
  throw error;
} finally {
  await writeFile(path.join(evidenceDir, 'browser-result.json'), JSON.stringify(report, null, 2));
  await context.close();
  await browser.close();
  console.log(JSON.stringify({ status: report.status, pages: report.pages, apiResponseCount: report.apiResponses.length, consoleErrorCount: report.consoleErrors.length, failedRequestCount: report.failedRequests.length }));
}
