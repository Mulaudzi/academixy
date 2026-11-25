import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const root = join(process.cwd(), 'dist');
const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (url.pathname === '/api/auth/ieosuia/signup-profile') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ success: true, data: { email: 'owner@verified.example', first_name: 'Verified', last_name: 'Owner' } }));
    return;
  }
  const requested = normalize(url.pathname).replace(/^[/\\]+/, '');
  let file = join(root, requested || 'index.html');
  try { if (!(await stat(file)).isFile()) file = join(root, 'index.html'); }
  catch { file = join(root, 'index.html'); }
  response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  response.end(await readFile(file));
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
assert.ok(address && typeof address === 'object');
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const external = [];
  await page.route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin === origin) return route.continue();
    external.push(target.origin);
    return route.abort();
  });
  await page.goto(`${origin}/register?central=1`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Single School' }).click();
  await page.getByRole('button', { name: 'Continue to account details' }).click();

  const email = page.getByPlaceholder('you@school.com');
  assert.equal(await email.inputValue(), 'owner@verified.example');
  assert.equal(await email.getAttribute('readonly'), '');
  const phone = page.getByPlaceholder('+27 21 555 0100');
  assert.equal(await phone.count(), 1);
  assert.equal(await page.getByPlaceholder('••••••••').count(), 0);
  assert.equal(await page.getByText('Verified by IEOSUIA Auth. To use another address, restart signup with that identity.').count(), 1);
  assert.ok((await page.locator('img[alt=""][src*="academixy-icon"]').count()) >= 1, 'Academixy identity remains visible');
  assert.deepEqual(external, []);

  await phone.fill('+27 82 555 0100');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  assert.equal(await page.getByText('School Information', { exact: true }).count(), 1);
  assert.equal(await page.getByText('School Type *', { exact: true }).count(), 1);
  assert.equal(await page.getByText('School Registration Number', { exact: true }).count(), 1);
  console.log(JSON.stringify({ ok: true, checks: 11, external_requests: external.length, account_created: false }));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
