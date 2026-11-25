import assert from 'node:assert/strict';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const base = process.env.ACADEMIXY_TEST_BASE || 'http://127.0.0.1:8090';
const results = [];
async function check(name, action) {
  try { await action(); results.push({ name, status: 'PASS' }); }
  catch (error) { results.push({ name, status: 'FAIL', message: error.message }); }
}
const request = (path, options = {}) => fetch(base + path, { ...options, signal: AbortSignal.timeout(10000) });
await check('API health through frontend proxy', async () => {
  const response = await request('/api/health');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data?.checks?.database?.status ?? body.checks?.database?.status, 'pass');
});
await check('Anonymous private records refused', async () => {
  assert.equal((await request('/api/students')).status, 401);
});
await check('Private files and maintenance scripts refused', async () => {
  for (const path of ['/api/.env', '/api/.env.local', '/api/setup/seed.php?action=clear', '/storage/local/test-accounts.json', '/config/ftp.local.json', '/.env.local']) {
    const response = await request(path);
    assert.ok([403, 404].includes(response.status), `Unexpected status ${response.status} for ${path}`);
  }
});
await check('External bulk messaging disabled', async () => {
  assert.equal((await request('/api/messaging/send', { method: 'POST' })).status, 503);
});
const accounts = JSON.parse(await readFile(root + 'storage/local/test-accounts.json', 'utf8'));
const admin = accounts.find(account => account.role === 'admin');
await check('Synthetic account login and authenticated session readback', async () => {
  const response = await request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(admin) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.user.email, admin.email);
  const me = await request('/api/auth/me', { headers: { Authorization: `Bearer ${body.data.token}` } });
  const user = await me.json();
  assert.equal(me.status, 200);
  assert.equal(user.data.email, admin.email);
});
await check('Local mail captured without provider delivery', async () => {
  // The CLI capture check creates a harmless test message before this test runs.
  const files = await readdir(root + 'storage/local/mail');
  assert.ok(files.some(file => file.endsWith('.json')));
});
await check('Public signup entry points use Central Auth', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.goto(base + '/');
    assert.ok(await page.locator('a[href="/api/auth/ieosuia/start?screen_hint=signup"]').count() >= 2);
    await page.goto(base + '/login');
    assert.equal(await page.getByRole('link', { name: 'Sign up here', exact: true }).getAttribute('href'), '/api/auth/ieosuia/start?screen_hint=signup');
    const centralStart = page.waitForRequest(request => new URL(request.url()).pathname === '/api/auth/ieosuia/start' && new URL(request.url()).searchParams.get('screen_hint') === 'signup');
    await page.goto(base + '/register').catch(() => {});
    await centralStart;
  } finally { await browser.close(); }
});
await check('Browser login through local API and proxy', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const external = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) {
        if (['fetch', 'xhr', 'websocket'].includes(route.request().resourceType())) external.push(url.origin);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(base + '/login');
    await page.locator('input[type=email]').fill(admin.email);
    await page.locator('input[type=password]').fill(admin.password);
    await page.locator('button[type=submit]').click();
    await page.waitForURL(base + '/dashboard', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    assert.equal(new URL(page.url()).pathname, '/dashboard');
    assert.equal(external.length, 0, 'Browser attempted an external request: ' + external.join(', '));
  } finally { await browser.close(); }
});
await writeFile(root + 'storage/local/smoke-results.json', JSON.stringify({ checked_at: new Date().toISOString(), scope: 'Local baseline environment; not full feature acceptance', results }, null, 2));
for (const result of results) console.log(`${result.status}: ${result.name}${result.message ? ': ' + result.message : ''}`);
if (results.some(result => result.status !== 'PASS')) process.exitCode = 1;
