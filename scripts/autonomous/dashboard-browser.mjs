import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR;
if (!out) throw Error('CHECKPOINT_ARTIFACT_DIR required outside container');
await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8'));
const schools = JSON.parse(await readFile('/runtime/checkpoint3-schools.json', 'utf8'));
const results = [], readbacks = [];
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function login(role) {
  const credentials = actors[role]; await waitForFixtureLoginBudget(credentials.email);
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: credentials.email, password: credentials.password }) });
  assert.equal(response.status, 200); return (await response.json()).data;
}
const sessions = { student: await login('student'), teacher: await login('teacher') };
function countStudents(school) {
  const result = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query: "SELECT COUNT(*) AS total FROM students WHERE school_id=? AND status='active'", params: [school] }), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); const count = Number(JSON.parse(result.stdout).data[0].total); readbacks.push({ school, active_students: count }); return count;
}
let browser, context, activeEngine;
try {
  for (const [engine, type] of Object.entries({ chromium, firefox, webkit }).filter(([name]) => !process.env.DASHBOARD_TEST_ENGINES || process.env.DASHBOARD_TEST_ENGINES.split(',').includes(name))) {
    activeEngine = engine;
    // Logout is a real server operation; each engine gets its own fresh session.
    const developer = await login('developer');
    browser = await type.launch({ headless: true, ...(engine === 'chromium' ? { executablePath: '/usr/bin/chromium' } : {}) });
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    context.on('weberror', webError => {
      const error = webError.error();
      errors.push({ message: error.message, name: error.name, stack: error.stack, document_url: webError.page()?.url() ?? null });
    });
    await context.tracing.start({ screenshots: true, snapshots: true });
    await context.addInitScript(({ session, origin }) => {
      if (location.origin !== origin) return;
      if (sessionStorage.getItem('autonomous-dashboard-seeded')) return;
      sessionStorage.setItem('autonomous-dashboard-seeded', '1');
      localStorage.setItem('auth_token', session.token);
      localStorage.setItem('academixy_user', JSON.stringify(session.user));
      localStorage.setItem('academixy_school_id', String(session.user.school_id));
      localStorage.setItem('academixy_view_role', 'developer');
    }, { session: developer, origin: base });
    const page = await context.newPage(), observations = [], plans = [], networkFailures = [], consoleErrors = [];
    let deny = false, refuseSwitch = false;
    page.on('requestfailed', request => networkFailures.push({ url: request.url(), error: request.failure()?.errorText, resource_type: request.resourceType(), navigation: request.isNavigationRequest(), document_url: page.url() }));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push({ text: message.text(), location: message.location(), document_url: page.url() }); });
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.route(base + '/api/reports/core', async route => {
      const plan = plans.shift() ?? {}, role = deny ? 'student' : plan.role;
      const response = await route.fetch(role ? { headers: { ...route.request().headers(), authorization: 'Bearer ' + sessions[role].token } } : {});
      observations.push({ role: role ?? 'current-real-developer-session', status: response.status() });
      plan.arrived?.resolve();
      if (plan.release) await plan.release.promise;
      try { await route.fulfill({ response }); } catch (error) { if (!route.request().failure()) throw error; }
      finally { plan.completed?.resolve(); }
    });
    await page.route(base + '/api/auth/switch-school', async route => {
      if (!refuseSwitch) { await route.continue(); return; }
      // Forward an unlinked-school request to the real controller. The returned
      // 403 is server-generated, not a fabricated successful/failed response.
      const response = await route.fetch({ postData: JSON.stringify({ school_id: schools.unlinked }) });
      observations.push({ role: 'real-developer-unlinked-switch', status: response.status() });
      assert.equal(response.status(), 403);
      await route.fulfill({ response });
    });
    const cards = () => page.locator('div.p-5.border.rounded-lg');
    const students = () => cards().filter({ has: page.getByText('students', { exact: true }) }).locator('strong');
    async function chooseRole(label) {
      await page.getByRole('button', { name: /DEV MODE/ }).click();
      await page.getByRole('menuitem').filter({ has: page.getByText(label, { exact: true }) }).click();
    }
    async function test(name, fn) {
      try { await fn(); assert.deepEqual(errors, []); results.push({ engine, name, status: 'PASS' }); }
      catch (error) { results.push({ engine, name, status: 'FAIL', message: error.message, errors }); }
      await page.screenshot({ path: out + '/' + engine + '-dashboard-' + results.length + '.png', fullPage: true });
      await writeFile(out + '/dashboard-results.json', JSON.stringify({ scope: 'Compiled dashboard; actual school switch/logout, real role-authenticated PHP/MariaDB responses, independent read-only SQL; controlled scheduling, no persistence mock.', results, readbacks, observed_http: observations, network_failures: networkFailures, console_errors: consoleErrors }, null, 2));
      assert.equal(results.at(-1).status, 'PASS', JSON.stringify(results.at(-1)));
    }
    await test('Current-school dashboard count agrees with independent MariaDB readback', async () => {
      await page.goto(base + '/dashboard', { waitUntil: 'domcontentloaded' });
      await students().waitFor();
      assert.equal(Number(await students().textContent()), countStudents(developer.user.school_id));
      await page.getByRole('combobox', { name: 'Current school', exact: true }).waitFor();
    });
    await test('Real unlinked-school switch denial restores the original claims, counts and usable school selector', async () => {
      const before = await page.evaluate(() => ({ token: localStorage.getItem('auth_token'), refresh: localStorage.getItem('refresh_token'), school: localStorage.getItem('academixy_school_id'), user: localStorage.getItem('academixy_user') }));
      refuseSwitch = true;
      try {
        const denied = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/switch-school');
        await page.getByRole('combobox', { name: 'Current school', exact: true }).selectOption(String(schools.linked));
        assert.equal((await denied).status(), 403);
        await page.getByText('School access denied', { exact: true }).waitFor();
        await students().waitFor();
        assert.equal(Number(await students().textContent()), countStudents(developer.user.school_id));
        assert.equal(await page.getByRole('combobox', { name: 'Current school', exact: true }).inputValue(), String(developer.user.school_id));
        assert.equal(page.url(), base + '/dashboard');
        const after = await page.evaluate(() => ({ token: localStorage.getItem('auth_token'), refresh: localStorage.getItem('refresh_token'), school: localStorage.getItem('academixy_school_id'), user: localStorage.getItem('academixy_user') }));
        for (const key of ['token', 'refresh', 'school', 'user']) assert.equal(after[key] === before[key], true, key + ' changed after denied school switch');
        assert.equal(await page.getByText('School switched', { exact: true }).count(), 0);
      } finally { refuseSwitch = false; }
    });
    await test('Actual linked-school switch with a real report denial cannot retain earlier school counts', async () => {
      deny = true;
      const switched = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/switch-school');
      await page.getByRole('combobox', { name: 'Current school', exact: true }).selectOption(String(schools.linked));
      assert.equal((await switched).status(), 200);
      await page.getByRole('alert').filter({ hasText: 'Insufficient permissions' }).waitFor();
      assert.equal(await cards().count(), 0);
      assert.equal(await page.getByRole('combobox', { name: 'Current school', exact: true }).inputValue(), String(schools.linked));
      assert.ok(observations.some(row => row.status === 403));
    });
    await test('Actual switch back reloads current counts instead of retaining a failed or foreign-school view', async () => {
      deny = false;
      const switched = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/switch-school');
      await page.getByRole('combobox', { name: 'Current school', exact: true }).selectOption(String(developer.user.school_id));
      assert.equal((await switched).status(), 200);
      await students().waitFor();
      assert.equal(Number(await students().textContent()), countStudents(developer.user.school_id));
    });
    await test('In-document role scope change clears counts and late prior success cannot replace the new real result', async () => {
      const arrived = deferred(), release = deferred(), completed = deferred();
      plans.push({ role: 'teacher', arrived, release, completed });
      await chooseRole('Teacher');
      await arrived.promise;
      assert.equal(await cards().count(), 0);
      await chooseRole('Admin');
      await students().waitFor();
      assert.equal(Number(await students().textContent()), countStudents(developer.user.school_id));
      release.resolve(); await completed.promise;
      assert.equal(Number(await students().textContent()), countStudents(developer.user.school_id));
    });
    await test('Real logout while a report is held clears the dashboard and a late response cannot restore it', async () => {
      const arrived = deferred(), release = deferred(), completed = deferred();
      plans.push({ role: 'teacher', arrived, release, completed });
      await chooseRole('Staff'); await arrived.promise;
      await page.getByRole('button', { name: 'Logout', exact: true }).click();
      await page.waitForURL(base + '/login');
      release.resolve(); await completed.promise;
      assert.equal(await cards().count(), 0);
      assert.equal(await page.getByRole('heading', { name: 'Dashboard', exact: true }).count(), 0);
      assert.equal(await page.evaluate(() => localStorage.getItem('auth_token')), null);
    });
    await context.tracing.stop({ path: out + '/' + engine + '-dashboard-trace.zip' });
    await context.close(); context = null; await browser.close(); browser = null;
  }
} finally {
  if (context) {
    try { await context.tracing.stop({ path: out + '/' + activeEngine + '-dashboard-failure-trace.zip' }); }
    finally { await context.close(); }
  }
  if (browser) await browser.close();
}
console.log(JSON.stringify({ status: 'PASS', browser_cases: results.length, results }, null, 2));
