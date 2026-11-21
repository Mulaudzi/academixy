import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.APP_ENV !== 'local' || process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR, run = process.env.CHECKPOINT_RUN;
if (!out || !/^\d{8}T\d{6}Z$/.test(run ?? '')) throw Error('Run marker and artifact directory required'); await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8')), sessions = {}, results = [], evidence = {};
for (const role of ['admin', 'teacher']) { const a = actors[role]; await waitForFixtureLoginBudget(a.email); const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password }) }); assert.equal(r.status, 200); sessions[role] = (await r.json()).data; }
function sql(query, params = []) { const r = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query, params }), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).data; }
let browser, context, activeEngine;
try { for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
 activeEngine = engine; const name = 'ADB-' + run + '-' + engine + '-' + randomBytes(2).toString('hex');
 browser = await type.launch({ headless: true, ...(engine === 'chromium' ? { executablePath: '/usr/bin/chromium' } : {}) }); context = await browser.newContext();
 const errors = [], requests = [], snapshots = []; let deniedRead = false, admission;
 context.on('weberror', e => { const error = e.error(); errors.push({ message: error.message, name: error.name, stack: error.stack, url: e.page()?.url() ?? null }); });
 await context.tracing.start({ screenshots: true, snapshots: true });
 await context.addInitScript(({ session, origin }) => { if (location.origin !== origin) return; localStorage.setItem('auth_token', session.token); localStorage.setItem('academixy_user', JSON.stringify(session.user)); localStorage.setItem('academixy_school_id', String(session.user.school_id)); }, { session: sessions.admin, origin: base });
 const page = await context.newPage(); page.on('response', r => { const url = new URL(r.url()); if (url.pathname.startsWith('/api/admissions')) requests.push({ method: r.request().method(), path: url.pathname, status: r.status() }); });
 await page.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
 await page.route(base + '/api/admissions/*', async route => {
  if (!deniedRead || route.request().method() !== 'GET') { await route.continue(); return; }
  const r = await route.fetch({ headers: { ...route.request().headers(), authorization: 'Bearer ' + sessions.teacher.token } }); assert.equal(r.status(), 403); await route.fulfill({ response: r });
 });
 const dialog = () => page.getByRole('dialog'), row = () => page.locator('tbody tr').filter({ has: page.getByRole('cell', { name, exact: true }) });
 const response = (path, method) => page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === method);
 const state = () => ({ application: sql('SELECT * FROM admissions WHERE first_name=? AND school_id=?', [name, sessions.admin.user.school_id]), students: sql('SELECT * FROM students WHERE first_name=? AND school_id=?', [name, sessions.admin.user.school_id]), audit: admission ? sql("SELECT * FROM audit_logs WHERE entity_type='admissions' AND entity_id=? ORDER BY id", [admission.id]) : [] });
 async function loaded() { await page.getByRole('status').filter({ hasText: 'Loading' }).waitFor({ state: 'hidden' }); }
 async function locate() {
  await loaded(); await page.getByRole('textbox', { name: 'Search records', exact: true }).fill(name);
  for (let n = 0; n < 100 && await row().count() === 0; n++) { assert.equal(await page.getByRole('button', { name: 'Next', exact: true }).isDisabled(), false); const next = response('/api/admissions', 'GET'); await page.getByRole('button', { name: 'Next', exact: true }).click(); assert.equal((await next).status(), 200); await loaded(); }
  assert.equal(await row().count(), 1); return row();
 }
 async function review() { const r = await locate(); await r.getByRole('button', { name: 'Review', exact: true }).click(); await dialog().getByRole('heading', { name: 'Review application', exact: true }).waitFor(); }
 async function test(label, fn) {
  try { await fn(); assert.deepEqual(errors, []); results.push({ engine, name: label, status: 'PASS' }); } catch (e) { results.push({ engine, name: label, status: 'FAIL', message: e.message, errors }); }
  await page.screenshot({ path: out + '/' + engine + '-admissions-' + results.length + '.png', fullPage: true }); evidence[engine] = { fixture_name: name, requests, snapshots, errors };
  await writeFile(out + '/admissions-browser-results.json', JSON.stringify({ scope: 'Compiled admissions create/review/enrollment workflow through actual PHP/MariaDB; existing prerequisites and role denial only, no guardian/class assignment/calendar/publication policy acceptance', results, evidence }, null, 2)); assert.equal(results.at(-1).status, 'PASS', JSON.stringify(results.at(-1)));
 }
 await test('Administrator can open create; future DOB is refused without a row and correcting the same draft persists once', async () => {
  const initial = response('/api/admissions', 'GET'); await page.goto(base + '/dashboard/admissions', { waitUntil: 'domcontentloaded' }); assert.equal((await initial).status(), 200); await loaded(); await page.getByRole('button', { name: 'Add Admission', exact: true }).click();
  await dialog().getByLabel('First name', { exact: true }).fill(name); await dialog().getByLabel('Last name', { exact: true }).fill('Browser applicant'); await dialog().getByLabel('Date of birth', { exact: true }).fill('2099-01-01'); await dialog().getByLabel('Gender', { exact: true }).selectOption('other'); await dialog().getByLabel('Grade applying', { exact: true }).fill('8'); await dialog().getByLabel('Parent name', { exact: true }).fill('Synthetic parent'); await dialog().getByLabel('Parent phone', { exact: true }).fill('+27000000001');
  const rejected = response('/api/admissions', 'POST'); await dialog().getByRole('button', { name: 'Save', exact: true }).click(); assert.equal((await rejected).status(), 422); await dialog().getByRole('alert').waitFor(); assert.equal(state().application.length, 0); assert.equal(await dialog().getByLabel('First name', { exact: true }).inputValue(), name);
  await dialog().getByLabel('Date of birth', { exact: true }).fill('2012-01-01'); const saved = response('/api/admissions', 'POST'); await dialog().getByRole('button', { name: 'Save', exact: true }).click(); assert.equal((await saved).status(), 200); await dialog().waitFor({ state: 'hidden' }); await locate(); const s = state(); assert.equal(s.application.length, 1); admission = s.application[0]; assert.equal(admission.status, 'pending'); assert.equal(admission.date_of_birth, '2012-01-01'); assert.equal(s.students.length, 0); snapshots.push({ action: 'valid creation after DOB refusal', state: state() });
 });
 await test('Real lower-role detail denial keeps review disabled and an authorized retry reloads current application', async () => {
  const before = state(); deniedRead = true;
  try { await review(); await dialog().getByRole('alert').waitFor(); assert.equal(await dialog().getByRole('button', { name: 'Save review', exact: true }).isDisabled(), true); assert.deepEqual(state(), before); }
  finally { deniedRead = false; }
  await dialog().getByRole('button', { name: 'Retry', exact: true }).click(); await page.waitForFunction(() => !document.getElementById('admission-status')?.matches(':disabled')); assert.equal(await dialog().getByLabel('Status', { exact: true }).inputValue(), 'pending'); await page.keyboard.press('Escape'); await dialog().waitFor({ state: 'hidden' });
 });
 await test('Review writes one status/note/audit and reopening reads the persisted status', async () => {
  await review(); await page.waitForFunction(() => !document.getElementById('admission-status')?.matches(':disabled')); await dialog().getByLabel('Status', { exact: true }).selectOption('under_review'); await dialog().getByLabel('Notes', { exact: true }).fill('Reviewed ' + name); const saved = response('/api/admissions/' + admission.id + '/status', 'PUT'); await dialog().getByRole('button', { name: 'Save review', exact: true }).click(); assert.equal((await saved).status(), 200); await dialog().waitFor({ state: 'hidden' }); await locate(); const s = state(); assert.equal(s.application[0].status, 'under_review'); assert.equal(s.application[0].notes.split('Reviewed ' + name).length - 1, 1); assert.equal(s.audit.length, 1); assert.equal(Number(s.audit[0].school_id), Number(sessions.admin.user.school_id));
  await review(); await page.waitForFunction(() => !document.getElementById('admission-status')?.matches(':disabled')); assert.equal(await dialog().getByLabel('Status', { exact: true }).inputValue(), 'under_review'); assert.equal(await dialog().getByLabel('Notes', { exact: true }).inputValue(), ''); await page.keyboard.press('Escape'); await dialog().waitFor({ state: 'hidden' }); snapshots.push({ action: 'review persisted', state: s });
 });
 await test('Acceptance enables enrollment and persists independent decision audit without creating a learner early', async () => {
  await review(); await page.waitForFunction(() => !document.getElementById('admission-status')?.matches(':disabled')); await dialog().getByLabel('Status', { exact: true }).selectOption('accepted'); const accepted = response('/api/admissions/' + admission.id + '/status', 'PUT'); await dialog().getByRole('button', { name: 'Save review', exact: true }).click(); assert.equal((await accepted).status(), 200); await dialog().waitFor({ state: 'hidden' }); await locate(); await row().getByRole('button', { name: 'Enroll student', exact: true }).waitFor(); const s = state(); assert.equal(s.students.length, 0); assert.equal(s.application[0].status, 'accepted'); assert.equal(s.audit.length, 2); snapshots.push({ action: 'accepted pending enrollment', state: s });
 });
 await test('Enrollment creates exactly one active student and one school-scoped audit; terminal actions stay disabled', async () => {
  const enrolled = response('/api/admissions/' + admission.id + '/enroll', 'POST'); await row().getByRole('button', { name: 'Enroll student', exact: true }).click(); assert.equal((await enrolled).status(), 200); await locate(); await row().getByRole('cell', { name: 'enrolled', exact: true }).waitFor(); const s = state(); assert.equal(s.students.length, 1); assert.equal(s.students[0].date_of_birth, '2012-01-01'); assert.equal(s.students[0].status, 'active'); assert.equal(s.students[0].grade, '8'); assert.equal(s.audit.filter(a => a.action === 'admission.enrolled').length, 1); for (const a of s.audit) assert.equal(Number(a.school_id), Number(sessions.admin.user.school_id)); assert.equal(await row().getByRole('button', { name: 'Review', exact: true }).isDisabled(), true); assert.equal(await row().getByRole('button', { name: 'Enroll student', exact: true }).count(), 0); snapshots.push({ action: 'enrolled once', state: s });
 });
 await test('Browser reload retains terminal admission and the new learner is reachable through the actual Students list', async () => {
  const reloaded = response('/api/admissions', 'GET'); await page.reload(); assert.equal((await reloaded).status(), 200); await locate(); await row().getByRole('cell', { name: 'enrolled', exact: true }).waitFor(); assert.equal(await row().getByRole('button', { name: 'Review', exact: true }).isDisabled(), true); const students = response('/api/students', 'GET'); await page.goto(base + '/dashboard/students', { waitUntil: 'domcontentloaded' }); assert.equal((await students).status(), 200); await loaded(); await page.getByRole('textbox', { name: 'Search records', exact: true }).fill(name);
  const studentRow = page.locator('tbody tr').filter({ has: page.getByRole('cell', { name, exact: true }) });
  for (let i = 0; i < 100 && await studentRow.count() === 0; i++) { assert.equal(await page.getByRole('button', { name: 'Next', exact: true }).isDisabled(), false); const next = response('/api/students', 'GET'); await page.getByRole('button', { name: 'Next', exact: true }).click(); assert.equal((await next).status(), 200); await loaded(); }
  assert.equal(await studentRow.count(), 1); assert.equal(state().students.length, 1); snapshots.push({ action: 'reload and student-list readback', state: state() });
 });
 await test('An administrator explicitly places the enrolled learner in a chosen same-school class through the existing Students editor', async () => {
  const className = name + '-manual-placement';
  const created = await fetch(base + '/api/classes', { method: 'POST', headers: { Authorization: 'Bearer ' + sessions.admin.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: className, grade: '8', capacity: 20 }) });
  assert.equal(created.status, 201); const klass = (await created.json()).data;
  const studentRow = page.locator('tbody tr').filter({ has: page.getByRole('cell', { name, exact: true }) }); await studentRow.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog().getByLabel('Class', { exact: true }).locator('option[value="' + klass.id + '"]').waitFor({ state: 'attached' });
  await dialog().getByLabel('Class', { exact: true }).selectOption(String(klass.id));
  const student = state().students[0], saved = response('/api/students/' + student.id, 'PUT'); await dialog().getByRole('button', { name: 'Save', exact: true }).click(); assert.equal((await saved).status(), 200); await dialog().waitFor({ state: 'hidden' }); await loaded();
  assert.equal(Number(state().students[0].class_id), Number(klass.id)); assert.equal(state().students[0].grade, '8');
  const reload = response('/api/students', 'GET'); await page.reload(); assert.equal((await reload).status(), 200); await loaded(); await page.getByRole('textbox', { name: 'Search records', exact: true }).fill(name);
  const placed = page.locator('tbody tr').filter({ has: page.getByRole('cell', { name, exact: true }) });
  for (let i = 0; i < 100 && await placed.count() === 0; i++) { assert.equal(await page.getByRole('button', { name: 'Next', exact: true }).isDisabled(), false); const next = response('/api/students', 'GET'); await page.getByRole('button', { name: 'Next', exact: true }).click(); assert.equal((await next).status(), 200); await loaded(); }
  await placed.getByRole('cell', { name: className, exact: true }).waitFor(); snapshots.push({ action: 'explicit manual class placement', class_id: klass.id, state: state(), scope: 'User-selected existing students.update, no automatic allocation/account/guardian provisioning' });
 });
 await context.tracing.stop({ path: out + '/' + engine + '-admissions-trace.zip' }); await context.close(); context = null; await browser.close(); browser = null;
}} finally { if (context) { try { await context.tracing.stop({ path: out + '/' + activeEngine + '-admissions-failure-trace.zip' }); } finally { await context.close(); } } if (browser) await browser.close(); }
console.log(JSON.stringify({ status: 'PASS', cases: results.length }));
