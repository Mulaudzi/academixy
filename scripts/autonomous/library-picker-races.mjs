import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1' || process.env.APP_ENV !== 'local') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR;
if (!out) throw Error('CHECKPOINT_ARTIFACT_DIR required outside container'); await mkdir(out, { recursive: true });
const fixture = JSON.parse(await readFile('/runtime/workflow5-fixtures.json', 'utf8'));
assert.ok(Array.isArray(fixture.students) && fixture.students.length >= 101, 'Existing guarded WF5 roster required; this suite never reapplies it');
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8')), sessions = {}, results = [], evidence = {};
for (const role of ['admin', 'student']) {
  const actor = actors[role]; await waitForFixtureLoginBudget(actor.email);
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: actor.email, password: actor.password }) }); assert.equal(r.status, 200); sessions[role] = (await r.json()).data;
}
function sql(query, params = []) { const r = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query, params }), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).data; }
const school = sessions.admin.user.school_id, roster = sql('SELECT id,first_name,last_name FROM students WHERE school_id=? ORDER BY last_name,first_name,id', [school]);
assert.ok(roster.length > 100); const wf5ids = new Set(fixture.students.map(Number)), target = roster.find((row, i) => i >= 100 && wf5ids.has(Number(row.id))); assert.ok(target, 'Actual WF5 borrower beyond first100 required');
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function gate(promise, name) { let timer; try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timed out waiting for ' + name)), 30000); })]); } finally { clearTimeout(timer); } }
let browser, context, activeEngine;
try {
 for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  activeEngine = engine;
  const tag = '000 AUTO PICKER RACES ' + Date.now() + ' ' + engine, books = [];
  for (const suffix of ['A', 'B', 'C']) {
   const title = tag + ' ' + suffix;
   const r = await fetch(base + '/api/library/books', { method: 'POST', headers: { Authorization: 'Bearer ' + sessions.admin.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ title, total_copies: 3, description: tag }) }); assert.equal(r.status, 200); assert.equal((await r.json()).success, true);
   const rows = sql('SELECT id,title,total_copies,available_copies FROM library_books WHERE school_id=? AND title=?', [school, title]); assert.equal(rows.length, 1); books.push(rows[0]);
  }
  const snapshot = () => books.map(book => ({ book: sql('SELECT id,total_copies,available_copies FROM library_books WHERE id=?', [book.id])[0], loans: sql('SELECT id,book_id,student_id,status,fine_amount FROM library_issues WHERE book_id=? ORDER BY id', [book.id]) }));
  browser = await type.launch({ headless: true, ...(engine === 'chromium' ? { executablePath: '/usr/bin/chromium' } : {}) }); context = await browser.newContext();
  const errors = [], plans = [], postPlans = [], reads = [], posts = [], snapshots = []; let bookReads = 0, issueRequests = 0, denyPage2 = false;
  context.on('weberror', e => { const error = e.error(); errors.push({ message: error.message, name: error.name, stack: error.stack, url: e.page()?.url() ?? null }); });
  await context.tracing.start({ screenshots: true, snapshots: true });
  await context.addInitScript(({ session, origin }) => { if (location.origin !== origin) return; localStorage.setItem('auth_token', session.token); localStorage.setItem('academixy_user', JSON.stringify(session.user)); localStorage.setItem('academixy_school_id', String(session.user.school_id)); }, { session: sessions.admin, origin: base });
  const page = await context.newPage(); page.on('request', r => { if (new URL(r.url()).pathname === '/api/library/books' && r.method() === 'GET') bookReads++; if (new URL(r.url()).pathname === '/api/library/issue' && r.method() === 'POST') issueRequests++; });
  await page.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
  await page.route(base + '/api/library/borrowers?*', async route => {
   const url = new URL(route.request().url()), pageNumber = Number(url.searchParams.get('page')), plan = plans.shift() ?? {}, role = denyPage2 && pageNumber === 2 ? 'student' : plan.role ?? 'admin';
   const r = await route.fetch({ headers: { ...route.request().headers(), authorization: 'Bearer ' + sessions[role].token } }), body = await r.json();
   if (r.status() === 200) { assert.ok(Array.isArray(body.data)); for (const row of body.data) assert.deepEqual(Object.keys(row).sort(), ['first_name', 'id', 'last_name']); }
   reads.push({ page: pageNumber, actor: role, status: r.status(), rows: Array.isArray(body.data) ? body.data.length : 0 }); plan.arrived?.resolve();
   try { if (plan.release) await gate(plan.release.promise, 'held borrower response release'); await route.fulfill({ response: r }); }
   catch (error) { if (!route.request().failure()) throw error; } finally { plan.completed?.resolve(); }
  });
  await page.route(base + '/api/library/issue', async route => {
   const plan = postPlans.shift() ?? {}, r = await route.fetch(), body = await r.json(); assert.equal(r.status(), 200); assert.equal(body.success, true);
   posts.push({ payload: route.request().postDataJSON(), status: r.status(), committed_snapshot: snapshot() }); plan.arrived?.resolve();
   try { if (plan.release) await gate(plan.release.promise, 'held issue response release'); await route.fulfill({ response: r }); }
   finally { plan.completed?.resolve(); }
  });
  const table = () => page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Available', exact: true }) });
  const dialog = () => page.getByRole('dialog'); const select = () => dialog().getByLabel('Student borrower', { exact: true });
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  async function loaded() { await page.getByRole('status').filter({ hasText: 'Loading' }).waitFor({ state: 'hidden' }); await table().waitFor(); }
  async function locate(book) {
   await loaded(); await page.getByRole('textbox', { name: 'Search records' }).fill(book.title);
   const row = table().getByRole('row').filter({ has: page.getByRole('cell', { name: book.title, exact: true }) });
   for (let n = 0; n < 100 && await row.count() === 0; n++) { assert.equal(await page.getByRole('button', { name: 'Next', exact: true }).isDisabled(), false); const r = page.waitForResponse(r => new URL(r.url()).pathname === '/api/library/books' && r.request().method() === 'GET'); await page.getByRole('button', { name: 'Next', exact: true }).click(); assert.equal((await r).status(), 200); await loaded(); }
   assert.equal(await row.count(), 1); return row;
  }
  async function show(book) { const row = await locate(book); await row.getByRole('button', { name: 'Issue', exact: true }).click(); await select().waitFor(); }
  async function ready() { await page.waitForFunction(() => { const s = document.getElementById('borrower'); return s instanceof HTMLSelectElement && !s.disabled; }); assert.equal(await select().locator('option').count(), roster.length + 1); await select().selectOption(String(target.id)); }
  async function close() { await page.keyboard.press('Escape'); await dialog().waitFor({ state: 'hidden' }); }
  async function test(name, fn) {
   try { await fn(); assert.deepEqual(errors, []); results.push({ engine, name, status: 'PASS' }); } catch (error) { results.push({ engine, name, status: 'FAIL', message: error.message, errors }); }
   await page.screenshot({ path: out + '/' + engine + '-picker-race-' + results.length + '.png', fullPage: true }); evidence[engine] = { books, borrower_target_id: target.id, reads, posts, issue_request_count: issueRequests, snapshots, final_snapshot: snapshot(), errors };
   await writeFile(out + '/library-picker-races-results.json', JSON.stringify({ scope: 'Actual compiled library picker, minimal borrower DTO, PHP/MariaDB and SQL; controlled real response delays/role denial only; no returns or overdue processing.', results, evidence }, null, 2)); assert.equal(results.at(-1).status, 'PASS', JSON.stringify(results.at(-1)));
  }
  const initial = page.waitForResponse(r => new URL(r.url()).pathname === '/api/library/books' && r.request().method() === 'GET'); await page.goto(base + '/dashboard/library', { waitUntil: 'domcontentloaded' }); assert.equal((await initial).status(), 200); await loaded();
  for (const actor of ['admin', 'student']) await test('Close/reopen fences a held older actual ' + (actor === 'admin' ? 'success' : 'denial') + ' without restoring obsolete picker state', async () => {
   const arrived = deferred(), release = deferred(), completed = deferred(); plans.push({ role: actor, arrived, release, completed });
   try { await show(books[0]); await gate(arrived.promise, 'first borrower response'); await close(); await show(books[0]); await ready(); release.resolve(); await gate(completed.promise, 'older response completion'); await settle(); assert.equal(await select().inputValue(), String(target.id)); assert.equal(await dialog().getByRole('alert').count(), 0); assert.equal(await select().locator('option').count(), roster.length + 1); await close(); } finally { release.resolve(); }
  });
  await test('Real page2 role403 clears all partial choices, disables confirmation, writes nothing and retry recovers', async () => {
   const before = snapshot(); denyPage2 = true;
   try { await show(books[0]); await dialog().getByRole('alert').waitFor(); assert.equal(await select().locator('option').count(), 1); assert.equal(await select().isDisabled(), true); assert.equal(await dialog().getByRole('button', { name: 'Confirm issue', exact: true }).isDisabled(), true); const after = snapshot(); assert.deepEqual(after, before); snapshots.push({ action: 'denied page2', before, after }); assert.ok(reads.some(row => row.page === 2 && row.actor === 'student' && row.status === 403)); }
   finally { denyPage2 = false; }
   await dialog().getByRole('button', { name: 'Retry borrowers', exact: true }).click(); await ready(); await close();
  });
  await test('Committed old issue response cannot close/reset a second picker draft or invoke stale parent refresh', async () => {
   const arrived = deferred(), release = deferred(), completed = deferred(); await show(books[0]); await ready(); postPlans.push({ arrived, release, completed });
   try { await dialog().getByRole('button', { name: 'Confirm issue', exact: true }).click(); await gate(arrived.promise, 'committed first issue'); const committed = snapshot(); assert.equal(committed[0].loans.length, 1); assert.equal(Number(committed[0].loans[0].student_id), Number(target.id)); assert.equal(Number(committed[0].book.available_copies), 2); await close(); await show(books[1]); await ready(); const beforeReads = bookReads; release.resolve(); await gate(completed.promise, 'old issue response release'); await settle(); assert.equal(await dialog().getByRole('heading', { name: 'Issue ' + books[1].title, exact: true }).count(), 1); assert.equal(await select().inputValue(), String(target.id)); assert.equal(bookReads, beforeReads, 'Old completion must not call stale changed callback'); assert.deepEqual(snapshot(), committed); snapshots.push({ action: 'old committed issue/new draft', committed }); await close(); } finally { release.resolve(); }
  });
  await test('Two submit events while a real issue response is pending dispatch one POST and commit one loan', async () => {
   const arrived = deferred(), release = deferred(), completed = deferred(); await show(books[2]); await ready(); const beforePosts = posts.length, beforeRequests = issueRequests; postPlans.push({ arrived, release, completed });
   try { await dialog().locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); }); await gate(arrived.promise, 'single committed double-submit issue'); await settle(); assert.equal(issueRequests, beforeRequests + 1); assert.equal(posts.length, beforePosts + 1); const committed = snapshot(); assert.equal(committed[2].loans.length, 1); assert.equal(Number(committed[2].book.available_copies), 2); assert.equal(Number(committed[2].loans[0].student_id), Number(target.id)); snapshots.push({ action: 'double-submit', committed }); release.resolve(); await gate(completed.promise, 'double-submit response release'); await dialog().waitFor({ state: 'hidden' }); await loaded(); assert.equal(issueRequests, beforeRequests + 1); assert.equal(posts.length, beforePosts + 1); assert.equal(snapshot()[2].loans.length, 1); } finally { release.resolve(); }
  });
  await context.tracing.stop({ path: out + '/' + engine + '-picker-races-trace.zip' }); await context.close(); context = null; await browser.close(); browser = null;
 }
} finally { if (context) { try { await context.tracing.stop({ path: out + '/' + activeEngine + '-picker-races-failure-trace.zip' }); } finally { await context.close(); } } if (browser) await browser.close(); }
console.log(JSON.stringify({ status: 'PASS', cases: results.length }, null, 2));
