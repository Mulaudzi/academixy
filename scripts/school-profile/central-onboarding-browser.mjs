import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] ?? 'dist');
const registrations = [];
const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (url.pathname === '/api/auth/ieosuia/signup-profile') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ success: true, data: { email: 'owner@verified.example', first_name: 'Verified', last_name: 'Owner' } }));
    return;
  }
  const school = { nat_emis: '700400001', official_name: 'Fictional Academy', province: 'Gauteng', district: 'Fixture District', sector: 'Independent', phase: 'Primary School', street_address: '12 Fixture Road', town_city: 'Pretoria', postal_code: '0002', telephone: '+27 12 555 0100' };
  if (url.pathname === '/api/schools/search' || url.pathname === '/api/schools/validate/700400001') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ success: true, data: url.pathname === '/api/schools/search' ? [school] : school }));
    return;
  }
  if (['/api/auth/register','/api/institutions/register'].includes(url.pathname) && request.method === 'POST') {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    registrations.push(JSON.parse(Buffer.concat(chunks)));
    response.writeHead(201, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ success: true, data: { verification_email: 'verified_by_central_identity' } }));
    return;
  }
  if (url.pathname === '/api/auth/ieosuia/start') {
    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('IEOSUIA sign-in handoff');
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
  await page.getByPlaceholder('Enter at least 3 characters').fill('Fictional Academy');
  await page.getByRole('button', { name: /Fictional Academy/ }).click();
  await page.getByText('Matched to the DBE masterlist').waitFor();
  await page.getByText('Select school type', { exact: true }).click();
  await page.getByRole('option', { name: 'Primary school', exact: true }).click();
  await page.getByPlaceholder('Dr. Sarah van der Merwe').fill('Sarah Example');
  await page.getByText('Select range', { exact: true }).click();
  await page.getByRole('option', { name: '1-100 students', exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('heading', { name: 'Choose your setup plan' }).waitFor();
  await page.getByLabel(/Communications/).uncheck();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('heading', { name: 'Review & Subscribe' }).waitFor();
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await page.getByRole('heading', { name: 'Your school is ready' }).waitFor();
  assert.equal(await page.getByText('Check your email').count(), 0);
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].email, 'owner@verified.example');
  assert.equal(Object.hasOwn(registrations[0], 'password'), false);
  assert.deepEqual(registrations[0].setup_areas, ['school_profile','roles_permissions','people','approval_rules','academics','attendance','finance','campus_life','reports']);
  await page.getByRole('link', { name: 'Continue with IEOSUIA' }).click();
  assert.equal(new URL(page.url()).pathname, '/api/auth/ieosuia/start');
  assert.deepEqual(external, []);
  console.log(JSON.stringify({ ok: true, external_requests: external.length, simulated_registration: true }));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
