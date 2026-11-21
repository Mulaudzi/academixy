import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR;
if (!out) throw Error('CHECKPOINT_ARTIFACT_DIR required outside container');
await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8')), sessions = {}, results = [], evidence = {};
for (const role of ['admin', 'student']) {
  const credentials = actors[role]; await waitForFixtureLoginBudget(credentials.email);
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: credentials.email, password: credentials.password }) });
  assert.equal(response.status, 200); sessions[role] = (await response.json()).data;
}
const school = sessions.admin.user.school_id;
function databaseRows() {
  const response = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query: 'SELECT id,application_number FROM admissions WHERE school_id=? ORDER BY created_at DESC LIMIT 50', params: [school] }), encoding: 'utf8' });
  assert.equal(response.status, 0, response.stderr);
  const rows = JSON.parse(response.stdout).data;
  assert.ok(rows.length > 0, 'A synthetic existing admission is required; this read-only suite does not create or reset fixtures');
  return rows;
}
function admissionSnapshot() {
  const response = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query: 'SELECT * FROM admissions WHERE school_id=? ORDER BY id', params: [school] }), encoding: 'utf8' });
  assert.equal(response.status, 0, response.stderr);
  const rows = JSON.parse(response.stdout).data;
  return { rows: rows.length, sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') };
}
const sqlRows = databaseRows();
function responseRows(body) { let data = body; while (data && !Array.isArray(data) && data.data) data = data.data; return Array.isArray(data) ? data : data?.admissions ?? []; }
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function gate(promise, name) { let timer; try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timed out waiting for ' + name)), 30000); })]); } finally { clearTimeout(timer); } }
let browser, context, activeEngine;
try {
  for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
    activeEngine = engine;
    browser = await type.launch({ headless: true, ...(engine === 'chromium' ? { executablePath: '/usr/bin/chromium' } : {}) });
    context = await browser.newContext();
    const errors = [], observations = [], plans = [], snapshots = [];
    context.on('weberror', webError => { const error = webError.error(); errors.push({ message: error.message, name: error.name, stack: error.stack, document_url: webError.page()?.url() ?? null }); });
    await context.tracing.start({ screenshots: true, snapshots: true });
    await context.addInitScript(({ session, origin }) => {
      if (location.origin !== origin) return;
      localStorage.setItem('auth_token', session.token);
      localStorage.setItem('academixy_user', JSON.stringify(session.user));
      localStorage.setItem('academixy_school_id', String(session.user.school_id));
    }, { session: sessions.admin, origin: base });
    const page = await context.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.route(base + '/api/admissions?*', async route => {
      const plan = plans.shift() ?? {}, role = plan.role ?? 'admin';
      // Actual PHP/MariaDB response. Only authenticated actor and response timing
      // are controlled; no fixture write, fake persistence or fabricated denial.
      const response = await route.fetch({ headers: { ...route.request().headers(), authorization: 'Bearer ' + sessions[role].token } });
      const body = await response.json();
      observations.push({ role, status: response.status(), row_ids: responseRows(body).map(row => row.id), message: body.message });
      plan.arrived?.resolve();
      try {
        if (plan.release) await gate(plan.release.promise, 'held admission response release');
        await route.fulfill({ response });
      } catch (error) { if (!route.request().failure()) throw error; }
      finally { plan.completed?.resolve(); }
    });
    await page.route(base + '/api/admissions/*', async route => {
      if (route.request().method() !== 'DELETE') { await route.continue(); return; }
      // The real server denies this student-authenticated write before mutation.
      // No fake response and no fixture deletion is used to test recovery.
      const response = await route.fetch({ headers: { ...route.request().headers(), authorization: 'Bearer ' + sessions.student.token } });
      const body = await response.json();
      observations.push({ role: 'student', method: 'DELETE', status: response.status(), message: body.message });
      assert.equal(response.status(), 403);
      await route.fulfill({ response });
    });
    const rows = () => page.locator('tbody tr');
    async function populated() {
      await rows().first().waitFor();
      assert.equal(await rows().count(), sqlRows.length);
      for (const row of sqlRows) await page.getByRole('cell', { name: String(row.application_number), exact: true }).waitFor();
    }
    async function noCachedRows() {
      await page.getByRole('alert').waitFor();
      assert.equal(await rows().count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Review', exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Delete', exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Enroll student', exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Next', exact: true }).isDisabled(), true);
    }
    async function test(name, fn) {
      try { await fn(); assert.deepEqual(errors, []); results.push({ engine, name, status: 'PASS' }); }
      catch (error) { results.push({ engine, name, status: 'FAIL', message: error.message, errors }); }
      await page.screenshot({ path: out + '/' + engine + '-resource-' + results.length + '.png', fullPage: true });
      evidence[engine] = { observed_http: observations, sql_denial_snapshots: snapshots, errors };
      await writeFile(out + '/resource-privacy-results.json', JSON.stringify({ scope: 'Compiled admissions read/error recovery; real PHP/MariaDB reads and server-denied DELETE, independent SQL snapshots; controlled response scheduling only, no persisted fixture mutation.', results, sql_rows: sqlRows.map(row => ({ id: row.id, application_number: row.application_number })), evidence }, null, 2));
      assert.equal(results.at(-1).status, 'PASS', JSON.stringify(results.at(-1)));
    }
    await test('Initial actual admin list displays existing persisted admissions', async () => {
      await page.goto(base + '/dashboard/admissions', { waitUntil: 'domcontentloaded' });
      await populated();
    });
    await test('Actual403 DELETE leaves authorized read rows visible and persisted admissions unchanged', async () => {
      const before = admissionSnapshot();
      page.once('dialog', dialog => dialog.accept());
      const denied = page.waitForResponse(response => response.request().method() === 'DELETE' && new URL(response.url()).pathname.startsWith('/api/admissions/'));
      await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
      assert.equal((await denied).status(), 403);
      await page.getByRole('alert').waitFor();
      await populated();
      assert.equal(await page.getByRole('button', { name: 'Delete', exact: true }).count(), sqlRows.length);
      const after = admissionSnapshot(); snapshots.push({ operation: 'server-denied DELETE', before, after });
      assert.deepEqual(after, before);
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await populated();
      assert.equal(await page.getByRole('alert').count(), 0);
    });
    await test('Actual student403 refresh removes cached rows, row actions and next-page availability', async () => {
      plans.push({ role: 'student' });
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await noCachedRows();
      assert.equal(observations.at(-1).status, 403);
    });
    await test('An authorized retry reloads actual admissions after a refused refresh', async () => {
      await page.getByRole('button', { name: 'Refresh', exact: true }).click();
      await populated();
      assert.equal(observations.at(-1).status, 200);
      assert.equal(await page.getByRole('alert').count(), 0);
    });
    await test('A delayed older real success cannot repopulate rows after a newer actual403', async () => {
      const arrived = deferred(), release = deferred(), completed = deferred();
      plans.push({ role: 'admin', arrived, release, completed });
      try {
        await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await gate(arrived.promise, 'older real success');
        plans.push({ role: 'student' });
        await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await noCachedRows();
        release.resolve(); await gate(completed.promise, 'older success completion'); await noCachedRows();
      } finally { release.resolve(); }
    });
    await test('A delayed older actual403 cannot erase a newer authorized successful retry', async () => {
      const arrived = deferred(), release = deferred(), completed = deferred();
      plans.push({ role: 'student', arrived, release, completed });
      try {
        await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await gate(arrived.promise, 'older real denial');
        await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await populated();
        release.resolve(); await gate(completed.promise, 'older denial completion'); await populated();
        assert.equal(await page.getByRole('alert').count(), 0);
      } finally { release.resolve(); }
    });
    await context.tracing.stop({ path: out + '/' + engine + '-resource-privacy-trace.zip' });
    await context.close(); context = null; await browser.close(); browser = null;
  }
} finally {
  if (context) { try { await context.tracing.stop({ path: out + '/' + activeEngine + '-resource-privacy-failure-trace.zip' }); } finally { await context.close(); } }
  if (browser) await browser.close();
}
console.log(JSON.stringify({ status: 'PASS', browser_cases: results.length, results }, null, 2));
