import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';

if (process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095';
const out = process.env.CHECKPOINT_ARTIFACT_DIR;
if (!out) throw Error('CHECKPOINT_ARTIFACT_DIR required outside the container');
await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8'));
const sessions = {};
for (const role of ['admin', 'teacher', 'student']) {
  const credentials = actors[role];
  await waitForFixtureLoginBudget(credentials.email);
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: credentials.email, password: credentials.password }) });
  assert.equal(response.status, 200);
  sessions[role] = (await response.json()).data;
}
const results = [];
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
let browser, context, activeEngine;
try {
  for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
    activeEngine = engine;
    browser = await type.launch({ headless: true, ...(engine === 'chromium' ? { executablePath: '/usr/bin/chromium' } : {}) });
    context = await browser.newContext({ acceptDownloads: true });
    const errors = [];
    context.on('weberror', webError => {
      const error = webError.error();
      errors.push({ message: error.message, name: error.name, stack: error.stack, document_url: webError.page()?.url() ?? null });
    });
    await context.tracing.start({ screenshots: true, snapshots: true });
    await context.addInitScript(({ session, origin }) => {
      if (location.origin !== origin) return;
      localStorage.setItem('auth_token', session.token);
      localStorage.setItem('academixy_user', JSON.stringify(session.user));
      localStorage.setItem('academixy_school_id', String(session.user.school_id));
    }, { session: sessions.admin, origin: base });
    const page = await context.newPage();
    const downloads = [], observations = [], plans = [];
    page.on('download', download => downloads.push(download));
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.route(base + '/api/reports/core', async route => {
      const plan = plans.shift() ?? {};
      const role = plan.role ?? 'admin';
      // All payloads and denials come from the real PHP/MariaDB endpoint.
      // The test changes only the authenticated actor and response scheduling.
      const response = await route.fetch({ headers: { ...route.request().headers(), authorization: 'Bearer ' + sessions[role].token } });
      const body = await response.json();
      observations.push({ role, status: response.status(), body });
      plan.arrived?.resolve();
      if (plan.release) await plan.release.promise;
      try { await route.fulfill({ response }); }
      catch (error) { if (!route.request().failure()) throw error; }
      finally { plan.completed?.resolve(); }
    });
    const reportText = () => page.getByText(/(?:Current school|Assigned classes) · Updated/);
    async function open() {
      await page.goto(base + '/dashboard/reports', { waitUntil: 'domcontentloaded' });
      await reportText().waitFor();
      await page.getByRole('button', { name: 'Export report', exact: true }).waitFor();
    }
    async function test(name, fn) {
      try {
        await fn();
        assert.deepEqual(errors, []);
        results.push({ engine, name, status: 'PASS' });
      } catch (error) {
        results.push({ engine, name, status: 'FAIL', message: error.message, errors });
      }
      await page.screenshot({ path: out + '/' + engine + '-reports-' + results.length + '.png', fullPage: true });
      await writeFile(out + '/reports-results.json', JSON.stringify({ scope: 'Real PHP/Apache/MariaDB report reads; controlled real-actor denials and response delays; no persistence mocking. Publication policy is unchanged.', results, observed_http: observations.map(({ role, status }) => ({ role, status })) }, null, 2));
      assert.equal(results.at(-1).status, 'PASS', JSON.stringify(results.at(-1)));
    }
    await test('Successful report export makes a new authorized request and downloads that exact server summary', async () => {
      await open();
      const before = observations.length;
      const downloaded = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export report', exact: true }).click();
      const file = await downloaded;
      assert.equal(observations.length, before + 1);
      const response = observations.at(-1);
      assert.equal(response.status, 200);
      assert.deepEqual(JSON.parse(await readFile(await file.path(), 'utf8')), response.body.data);
      assert.equal(file.suggestedFilename(), 'academixy-core-report.json');
    });
    await test('Real learner authorization denial on refresh removes prior report and disables export', async () => {
      plans.push({ role: 'student' });
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await page.getByRole('alert').waitFor();
      assert.equal(observations.at(-1).status, 403);
      assert.equal(await reportText().count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Export report', exact: true }).isDisabled(), true);
    });
    await test('Export reauthorization denial never downloads the formerly authorized cached JSON', async () => {
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await reportText().waitFor();
      const before = downloads.length;
      plans.push({ role: 'student' });
      await page.getByRole('button', { name: 'Export report', exact: true }).click();
      await page.getByRole('alert').waitFor();
      assert.equal(observations.at(-1).status, 403);
      assert.equal(downloads.length, before);
      assert.equal(await reportText().count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Export report', exact: true }).isDisabled(), true);
    });
    await test('A delayed real success cannot restore a report after a newer real denial', async () => {
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await reportText().waitFor();
      const arrived = deferred(), release = deferred(), completed = deferred();
      plans.push({ role: 'teacher', arrived, release, completed });
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await arrived.promise;
      plans.push({ role: 'student' });
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await page.getByRole('alert').waitFor();
      release.resolve();
      await completed.promise;
      await page.getByRole('alert').waitFor();
      assert.equal(await reportText().count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Export report', exact: true }).isDisabled(), true);
    });
    await test('A newer real admin refresh wins over a delayed real teacher refresh', async () => {
      const arrived = deferred(), release = deferred(), completed = deferred();
      plans.push({ role: 'teacher', arrived, release, completed });
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await arrived.promise;
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await page.getByText(/Current school · Updated/).waitFor();
      release.resolve();
      await completed.promise;
      assert.equal(await page.getByText(/Assigned classes · Updated/).count(), 0);
      await page.getByText(/Current school · Updated/).waitFor();
    });
    await context.tracing.stop({ path: out + '/' + engine + '-reports-trace.zip' });
    await context.close(); context = null;
    await browser.close(); browser = null;
  }
} finally {
  if (context) {
    try { await context.tracing.stop({ path: out + '/' + activeEngine + '-reports-failure-trace.zip' }); }
    finally { await context.close(); }
  }
  if (browser) await browser.close();
}
assert.equal(results.filter(result => result.status !== 'PASS').length, 0);
console.log(JSON.stringify({ status: 'PASS', browser_cases: results.length, results }, null, 2));
