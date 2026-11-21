import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.APP_ENV !== 'local' || process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const run = process.env.CHECKPOINT_RUN, base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR;
if (!/^\d{8}T\d{6}Z$/.test(run ?? '') || !out) throw Error('Run marker and artifact directory required'); await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8')), schools = JSON.parse(await readFile('/runtime/checkpoint3-schools.json', 'utf8')), sessions = {}, results = [], requests = [], snapshots = [];
for (const role of ['admin', 'developer', 'teacher', 'student', 'parent', 'staff']) {
 const actor = actors[role]; await waitForFixtureLoginBudget(actor.email);
 const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: actor.email, password: actor.password }) }); assert.equal(r.status, 200); sessions[role] = (await r.json()).data;
}
const tag = 'ADB-' + run + '-' + randomBytes(3).toString('hex');
async function call(actor, method, path, body) {
 const r = await fetch(base + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: 'Bearer ' + sessions[actor].token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
 const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
 requests.push({ actor, method, path, status: r.status, message: data.message ?? 'Non-JSON response' }); return { status: r.status, body: data };
}
async function ok(actor, method, path, body, expectedStatus = 200) { const r = await call(actor, method, path, body); assert.equal(r.status, expectedStatus, path + ' ' + r.body.message); assert.equal(r.body.success, true); return r.body.data; }
function sql(query, params = []) { const r = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query, params }), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).data; }
function payload(name, more = {}) { return { first_name: tag + '-' + name, last_name: 'Applicant', date_of_birth: '2012-01-01', gender: 'other', grade_applying: '8', parent_name: 'Synthetic parent', parent_phone: '+27000000001', ...more }; }
async function create(name, more = {}, actor = 'admin') { return ok(actor, 'POST', '/admissions', payload(name, more)); }
function state(a) { return { admission: sql('SELECT * FROM admissions WHERE id=?', [a.id]), students: sql('SELECT * FROM students WHERE first_name=? AND last_name=? AND school_id=? ORDER BY id', [a.first_name, a.last_name, a.school_id]), audit: sql("SELECT * FROM audit_logs WHERE entity_type='admissions' AND entity_id=? ORDER BY id", [a.id]) }; }
async function test(name, fn) { try { await fn(); results.push({ name, status: 'PASS' }); } catch (e) { results.push({ name, status: 'FAIL', message: e.message }); } await writeFile(out + '/admission-contracts-results.json', JSON.stringify({ scope: 'Actual PHP/Apache/MariaDB current-contract admissions, no guardian/class assignment/calendar/publication policy changes', tag, results, requests, snapshots }, null, 2)); }
await test('Valid admission creation persists and numeric/code detail reads agree', async () => {
 const a = await create('valid'); const rows = sql('SELECT * FROM admissions WHERE id=?', [a.id]); assert.equal(rows.length, 1); assert.equal(rows[0].date_of_birth, '2012-01-01'); assert.equal(rows[0].status, 'pending');
 assert.equal((await ok('admin', 'GET', '/admissions/' + a.id)).id, a.id); assert.equal((await ok('admin', 'GET', '/admissions/' + rows[0].admission_code)).id, a.id); snapshots.push({ name: 'valid create', state: state(a) });
});
await test('Malformed, impossible, future and non-string nonempty DOB refuse creation without a row', async () => {
 const vectors = [];
 for (const [i, dob] of ['2026-02-30', '2099-01-01', 'not-a-date', true, []].entries()) {
  const p = payload('bad-dob-' + i, { date_of_birth: dob }); const r = await call('admin', 'POST', '/admissions', p); const rows = sql('SELECT id,date_of_birth FROM admissions WHERE first_name=?', [p.first_name]); vectors.push({ index: i, status: r.status, rows });
 }
 snapshots.push({ name: 'invalid DOB vectors', vectors }); assert.ok(vectors.every(v => v.status === 422 && v.rows.length === 0), JSON.stringify(vectors));
});
await test('Omitted and empty optional DOB remain nullable; enrollment still refuses missing prerequisite without mutation', async () => {
 const a = await create('missing-dob', { date_of_birth: undefined }); assert.equal(a.date_of_birth, null);
 await ok('admin', 'PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }); const before = state(a), r = await call('admin', 'POST', '/admissions/' + a.id + '/enroll', {}); assert.equal(r.status, 400); assert.match(r.body.message, /Date of birth is required/); assert.deepEqual(state(a), before); snapshots.push({ name: 'missing DOB refused', before, after: state(a) });
 const empty = await create('empty-dob', { date_of_birth: '' }); assert.equal(empty.date_of_birth, null);
});
await test('Ordinary roles and foreign school cannot read, review, enroll or delete another admission', async () => {
 const a = await create('denials'); const before = state(a);
 for (const role of ['teacher', 'student', 'parent', 'staff']) for (const [method, path, body] of [['GET', '/admissions/' + a.id], ['PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }], ['POST', '/admissions/' + a.id + '/enroll', {}], ['DELETE', '/admissions/' + a.id]]) assert.equal((await call(role, method, path, body)).status, 403);
 const switched = await ok('developer', 'POST', '/auth/switch-school', { school_id: schools.linked }); sessions.foreign = { token: switched.token, user: { ...sessions.developer.user, school_id: schools.linked } };
 for (const [method, path, body] of [['GET', '/admissions/' + a.id], ['PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }], ['POST', '/admissions/' + a.id + '/enroll', {}], ['DELETE', '/admissions/' + a.id]]) assert.equal((await call('foreign', method, path, body)).status, 404);
 assert.deepEqual(state(a), before);
});
await test('Secondary-school review/enrollment audits belong to that school and do not leak into primary activity', async () => {
 const a = await create('secondary', {}, 'foreign'); await ok('foreign', 'PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }); await ok('foreign', 'POST', '/admissions/' + a.id + '/enroll', {});
 const s = state(a); assert.equal(s.students.length, 1); assert.equal(s.audit.length, 2);
 const ids = new Set(s.audit.map(row => Number(row.id))), primary = await ok('developer', 'GET', '/dashboard/activity?limit=100'), secondary = await ok('foreign', 'GET', '/dashboard/activity?limit=100'); const activity = { primary_ids: primary.filter(row => ids.has(Number(row.id))).map(row => row.id), secondary_ids: secondary.filter(row => ids.has(Number(row.id))).map(row => row.id) }; snapshots.push({ name: 'secondary audit scope', state: s, activity });
 for (const row of s.audit) assert.equal(Number(row.school_id), Number(schools.linked)); assert.equal(activity.primary_ids.length, 0); assert.equal(activity.secondary_ids.length, 2);
});
await test('Deterministic audit failure rolls back enrollment completely; owned trigger cleanup permits one deliberate retry', async () => {
 const a = await create('audit-fault'); await ok('admin', 'PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }); const before = state(a); const decision = before.audit.find(row => row.action === 'admission.status_changed'); assert.ok(decision);
 let installed = false, installProof;
 function helper(mode) {
  const command = ['scripts/workflowbatch/admissions-fault.php', mode, String(a.id), String(decision.id)], r = spawnSync('php', command, { encoding: 'utf8' });
  return { command: ['php', ...command], exit_code: r.status, stdout: r.stdout, stderr: r.stderr };
 }
 try {
  const receipt = helper('install'); if (receipt.exit_code === 0) { installed = true; installProof = JSON.parse(receipt.stdout); }
  await writeFile(out + '/admission-audit-fault-install.json', JSON.stringify(receipt, null, 2), { flag: 'wx' }); assert.equal(receipt.exit_code, 0, receipt.stderr);
  const r = await call('admin', 'POST', '/admissions/' + a.id + '/enroll', {}), after = state(a); snapshots.push({ name: 'audit failure atomicity', before, after, http_status: r.status }); await writeFile(out + '/admission-audit-fault-state.json', JSON.stringify({ before, after, http_status: r.status }, null, 2), { flag: 'wx' }); assert.equal(r.status, 500); assert.deepEqual(after, before);
 } finally {
  if (installed) { const receipt = helper('remove'); await writeFile(out + '/admission-audit-fault-remove.json', JSON.stringify(receipt, null, 2), { flag: 'wx' }); assert.equal(receipt.exit_code, 0, receipt.stderr); const removed = JSON.parse(receipt.stdout); if (installProof) assert.equal(removed.after_schema, installProof.before_schema, 'Only owned fault trigger removed; original schema restored'); }
 }
 await ok('admin', 'POST', '/admissions/' + a.id + '/enroll', {}); const after = state(a); assert.equal(after.admission[0].status, 'enrolled'); assert.equal(after.students.length, 1); assert.equal(after.audit.filter(row => row.action === 'admission.enrolled').length, 1); snapshots.push({ name: 'audit failure intentional retry', after });
});
await test('Existing capacity prerequisite refusal preserves application and recovers after explicit capacity increase', async () => {
 const grade = 'T' + randomBytes(3).toString('hex'), c = await ok('admin', 'POST', '/classes', { name: tag + '-capacity', grade, capacity: 1 }, 201); await ok('admin', 'POST', '/students', { first_name: tag + '-capacity-existing', last_name: 'Student', grade, class_id: c.id }, 201);
 const a = await create('capacity', { grade_applying: grade }); await ok('admin', 'PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }); const before = state(a), r = await call('admin', 'POST', '/admissions/' + a.id + '/enroll', {}); assert.equal(r.status, 400); assert.match(r.body.message, /Grade capacity reached/); assert.deepEqual(state(a), before);
 await ok('admin', 'PUT', '/classes/' + c.id, { capacity: 2 }); await ok('admin', 'POST', '/admissions/' + a.id + '/enroll', {}); assert.equal(state(a).students.length, 1); snapshots.push({ name: 'capacity prerequisite recovered', before, after: state(a) });
});
await test('Concurrent same-application enrollment creates one student and one audit; terminal review stays refused', async () => {
 const a = await create('concurrent'); await ok('admin', 'PUT', '/admissions/' + a.id + '/status', { status: 'accepted' }); const responses = await Promise.all([call('admin', 'POST', '/admissions/' + a.id + '/enroll', {}), call('admin', 'POST', '/admissions/' + a.id + '/enroll', {})]); assert.equal(responses.filter(r => r.status === 200).length, 1); assert.ok(responses.every(r => [200,400,404,422].includes(r.status)));
 const before = state(a); assert.equal(before.students.length, 1); assert.equal(before.audit.filter(row => row.action === 'admission.enrolled').length, 1); assert.equal((await call('admin', 'PUT', '/admissions/' + a.id + '/status', { status: 'pending' })).status, 409); assert.deepEqual(state(a), before); snapshots.push({ name: 'concurrent enrollment', responses: responses.map(r => r.status), state: before });
});

async function raceEnroll(a, b, label) {
 const args = ['scripts/workflowbatch/admissions-lock.php', 'hold', String(a.id), String(b.id), tag];
 const child = spawn('php', args, { stdio: ['pipe','pipe','pipe'] }); let stdout = '', stderr = ''; let readyResolve, readyReject;
 const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
 const exited = new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', (code, signal) => { if (!stdout.includes('LOCKED')) readyReject(Error('Barrier exited before lock: ' + code)); resolve({ code, signal }); }); });
 child.stdout.on('data', chunk => { stdout += chunk; if (stdout.includes('LOCKED\n')) readyResolve(); }); child.stderr.on('data', chunk => { stderr += chunk; }); child.stdin.on('error', error => { stderr += 'Barrier stdin: ' + error.message; });
 let tasks = [], observed = [], responses, exit;
 try {
  let timer; try { await Promise.race([ready, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('School barrier lock timed out')), 15000); })]); } finally { clearTimeout(timer); }
  tasks = [call('admin', 'POST', '/admissions/' + a.id + '/enroll', {}), call('admin', 'POST', '/admissions/' + b.id + '/enroll', {})];
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
   const r = spawnSync('php', ['scripts/workflowbatch/admissions-lock.php','observe',String(a.id),String(b.id),tag], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); observed = JSON.parse(r.stdout);
   if (observed.length === 2) break; await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(observed.length, 2, 'Both actual HTTP requests must reach blocked SQL before releasing school barrier');
 } finally {
  // Release the known row lock even on an observer/assertion failure; finish
  // both already-dispatched writes before returning control to another case.
  if (!child.stdin.destroyed) child.stdin.end('release\n');
  exit = await exited;
  responses = await Promise.allSettled(tasks);
  await writeFile(out + '/admission-' + label + '-barrier.json', JSON.stringify({ command: ['php',...args], stdout, stderr, exit, observed_sql: observed, response_statuses: responses.map(r => r.status === 'fulfilled' ? r.value.status : r.reason.message), settled_state: { a: state(a), b: state(b) } }, null, 2), { flag: 'wx' });
 }
 assert.equal(exit.code, 0);
 assert.ok(responses.every(r => r.status === 'fulfilled'));
 return { responses: responses.map(r => r.value), observed };
}
await test('Different accepted applications for the same existing identity serialize to one student and one enrollment audit', async () => {
 const a = await create('same-person'), b = await create('same-person'); await ok('admin','PUT','/admissions/'+a.id+'/status',{status:'accepted'}); await ok('admin','PUT','/admissions/'+b.id+'/status',{status:'accepted'});
 const proof = await raceEnroll(a,b,'duplicate-identity'), after = { a: state(a), b: state(b) }; snapshots.push({ name:'different applications/same identity', proof, after });
 assert.equal(proof.responses.filter(r=>r.status===200).length,1); assert.ok(proof.responses.every(r=>[200,400,404,409,422].includes(r.status))); assert.equal(after.a.students.length,1); assert.equal(after.b.students.length,1);
 const states=[after.a.admission[0].status,after.b.admission[0].status]; assert.deepEqual(states.sort(),['accepted','enrolled']); assert.equal([...after.a.audit,...after.b.audit].filter(row=>row.action==='admission.enrolled').length,1);
});
await test('Two distinct admissions for the last existing grade capacity slot serialize to one enrollment', async () => {
 const grade='R'+randomBytes(3).toString('hex'); await ok('admin','POST','/classes',{name:tag+'-last-slot',grade,capacity:1},201);
 const a=await create('last-slot-A',{grade_applying:grade}),b=await create('last-slot-B',{grade_applying:grade}); await ok('admin','PUT','/admissions/'+a.id+'/status',{status:'accepted'}); await ok('admin','PUT','/admissions/'+b.id+'/status',{status:'accepted'});
 const proof=await raceEnroll(a,b,'last-capacity-slot'),after={a:state(a),b:state(b),students:sql('SELECT id,first_name,grade FROM students WHERE school_id=1 AND grade=? ORDER BY id',[grade])}; snapshots.push({name:'last capacity slot',proof,after});
 assert.equal(proof.responses.filter(r=>r.status===200).length,1); assert.ok(proof.responses.every(r=>[200,400,404,409,422].includes(r.status))); assert.equal(after.students.length,1); assert.deepEqual([after.a.admission[0].status,after.b.admission[0].status].sort(),['accepted','enrolled']); assert.equal([...after.a.audit,...after.b.audit].filter(row=>row.action==='admission.enrolled').length,1);
});

assert.equal(results.filter(r => r.status !== 'PASS').length, 0, JSON.stringify(results.filter(r => r.status !== 'PASS'))); console.log(JSON.stringify({ status: 'PASS', cases: results.length, tag }));
