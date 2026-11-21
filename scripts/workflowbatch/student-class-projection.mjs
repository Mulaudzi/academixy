// Read-only current Student list projection proof; no fixture/schema/permission mutations.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.APP_ENV !== 'local' || process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR, run = process.env.CHECKPOINT_RUN;
if (!out || !/^\d{8}T\d{6}Z$/.test(run ?? '')) throw Error('Run marker and artifact directory required'); await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8')), core = JSON.parse(await readFile('/runtime/test-accounts.json', 'utf8')), security = JSON.parse(await readFile('/runtime/security-fixtures.json', 'utf8'));
const credentials = { admin: actors.admin, teacher: core.find(a => a.role === 'teacher'), parent: core.find(a => a.role === 'parent'), student: core.find(a => a.role === 'student'), foreignAdmin: security.otherAdmin }, sessions = {}, results = [], observations = [];
for (const [role, a] of Object.entries(credentials)) { assert.ok(a, role + ' fixture required'); await waitForFixtureLoginBudget(a.email); const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password }) }); assert.equal(r.status, 200); sessions[role] = (await r.json()).data; }
function sql(query, params = []) { const r = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query, params }), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).data; }
async function get(role, path) { const r = await fetch(base + '/api' + path, { headers: { Authorization: 'Bearer ' + sessions[role].token } }); const body = await r.json(); observations.push({ actor: role, path, status: r.status, meta: body.meta, rows: Array.isArray(body.data) ? body.data.map(row => ({ id: row.id, class_id: row.class_id, class_name: row.class_name })) : undefined }); return { status: r.status, body }; }
function expected(role) {
 const user = sessions[role].user, where = ['s.school_id=?'], args = [user.school_id];
 if (role === 'teacher') { where.push('s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id=?))'); args.push(user.id); }
 if (role === 'parent') { where.push('s.id IN (SELECT student_id FROM student_parents WHERE parent_id IN (SELECT id FROM parents WHERE user_id=?))'); args.push(user.id); }
 if (role === 'student') { where.push('s.user_id=?'); args.push(user.id); }
 return sql('SELECT s.id,s.school_id,s.class_id,c.name AS class_name FROM students s LEFT JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id WHERE ' + where.join(' AND ') + ' ORDER BY s.id', args);
}
async function collection(role) {
 const all = [];
 for (let page = 1; page <= 1000; page++) {
  const r = await get(role, '/students?limit=100&page=' + page); assert.equal(r.status, 200); assert.ok(Array.isArray(r.body.data)); all.push(...r.body.data);
  const pages = Number(r.body.meta?.pages); assert.ok(Number.isSafeInteger(pages) && pages >= 0 && pages <= 1000);
  if (page >= Math.max(1, pages)) return all;
 }
 throw Error('Collection pagination exceeded supported test bound');
}
function assertRows(rows, expectedRows) {
 const byId = new Map(expectedRows.map(row => [Number(row.id), row]));
 for (const row of rows) { const match = byId.get(Number(row.id)); assert.ok(match, 'No foreign/unscoped row'); assert.equal(Number(row.school_id), Number(match.school_id)); assert.equal(Object.hasOwn(row, 'class_name'), true, 'Collection must include the existing UI class_name contract'); assert.equal(row.class_name, match.class_name); assert.equal(row.class_id == null ? null : Number(row.class_id), match.class_id == null ? null : Number(match.class_id)); }
}
const before = { students: sql('SELECT id,school_id,class_id,first_name,last_name,status FROM students ORDER BY id'), classes: sql('SELECT id,school_id,name FROM classes ORDER BY id') };
async function test(name, fn) { try { const evidence = await fn(); results.push({ name, status: 'PASS', evidence }); } catch (error) { results.push({ name, status: 'FAIL', message: error.message }); } await writeFile(out + '/student-class-projection-results.json', JSON.stringify({ scope: 'Read-only real Student collection class_name projection; existing current school/role predicates, count/filter/pagination and unchanged SQL data. No history/placement/guardian/publication policy change.', results, observations }, null, 2)); }
for (const role of Object.keys(credentials)) await test(role + ' list preserves exact existing role/school row set and class labels across all pages', async () => {
 const rows = expected(role); assert.ok(rows.length > 0, role + ' existing synthetic visible student required'); const all = [], pages = Math.max(1, Math.ceil(rows.length / 100));
 for (let page = 1; page <= pages; page++) { const r = await get(role, '/students?limit=100&page=' + page); assert.equal(r.status, 200); assert.equal(r.body.success, true); assert.deepEqual(r.body.meta, { total: rows.length, page, limit: 100, pages: Math.ceil(rows.length / 100) }); assertRows(r.body.data, rows); all.push(...r.body.data); }
 assert.equal(new Set(all.map(row => Number(row.id))).size, all.length); assert.deepEqual(all.map(row => Number(row.id)).sort((a,b) => a-b), rows.map(row => Number(row.id)).sort((a,b) => a-b)); return { school_id: sessions[role].user.school_id, visible_students: rows.length, pages, projection: 'existing student fields plus class_name' };
});
await test('Unassigned student remains visible with explicit null class_name rather than being dropped by the join', async () => {
 const row = sql('SELECT id,first_name FROM students WHERE school_id=? AND class_id IS NULL ORDER BY id LIMIT 1', [sessions.admin.user.school_id])[0]; assert.ok(row, 'Existing unassigned synthetic learner required'); const found = (await collection('admin')).find(s => Number(s.id) === Number(row.id)); assert.ok(found); assert.equal(Object.hasOwn(found, 'class_name'), true); assert.equal(found.class_name, null); return { id: row.id, class_name: found.class_name };
});
await test('Actual browser-enrolled manually placed learner exposes its persisted chosen class after list reload', async () => {
 const row = sql("SELECT s.id,s.first_name,s.class_id,c.name AS class_name FROM students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id WHERE s.school_id=? AND s.first_name LIKE ? AND c.name=CONCAT(s.first_name,'-manual-placement') ORDER BY s.id LIMIT 1", [sessions.admin.user.school_id, 'ADB-' + run + '-%'])[0]; assert.ok(row, 'Existing manual-placement browser fixture required; do not fabricate a replacement'); const found = (await collection('admin')).find(s => Number(s.id) === Number(row.id)); assert.ok(found); assert.equal(found.class_name, row.class_name); assert.equal(Number(found.class_id), Number(row.class_id)); return row;
});
await test('Foreign row IDs and forged school query remain denied without exposing another school class label', async () => {
 const own = expected('admin')[0], foreign = expected('foreignAdmin')[0]; assert.notEqual(Number(own.school_id), Number(foreign.school_id)); assert.equal((await get('admin', '/students/' + foreign.id)).status, 404); assert.equal((await get('foreignAdmin', '/students/' + own.id)).status, 404); assert.equal((await get('admin', '/students?school_id=' + foreign.school_id)).status, 403); return { primary_school: own.school_id, foreign_school: foreign.school_id, refusals: [404,404,403] };
});
await test('Small class-filtered pages retain original total/page metadata and do not duplicate/drop students', async () => {
 const klass = sql('SELECT class_id FROM students WHERE school_id=? AND class_id IS NOT NULL GROUP BY class_id ORDER BY class_id LIMIT 1', [sessions.admin.user.school_id])[0]; assert.ok(klass); const rows = expected('admin').filter(row => Number(row.class_id) === Number(klass.class_id)), all = [], pages = Math.max(1, Math.ceil(rows.length / 2));
 for (let page=1; page<=pages; page++) { const r=await get('admin','/students?limit=2&page='+page+'&class_id='+klass.class_id); assert.equal(r.status,200); assert.deepEqual(r.body.meta,{total:rows.length,page,limit:2,pages:Math.ceil(rows.length/2)}); assertRows(r.body.data,rows); all.push(...r.body.data); }
 assert.equal(new Set(all.map(row=>Number(row.id))).size,rows.length); assert.deepEqual(all.map(row=>Number(row.id)).sort((a,b)=>a-b),rows.map(row=>Number(row.id)).sort((a,b)=>a-b)); return { class_id:klass.class_id,total:rows.length,pages };
});
await test('Projection reads do not modify any persisted student/class ownership, placement or labels', async () => {
 const after={students:sql('SELECT id,school_id,class_id,first_name,last_name,status FROM students ORDER BY id'),classes:sql('SELECT id,school_id,name FROM classes ORDER BY id')}; assert.deepEqual(after,before); await writeFile(out+'/student-class-projection-readback.json',JSON.stringify({before,after},null,2),{flag:'wx'}); return {student_rows:after.students.length,class_rows:after.classes.length};
});
assert.equal(results.filter(row=>row.status!=='PASS').length,0,JSON.stringify(results.filter(row=>row.status!=='PASS'))); console.log(JSON.stringify({status:'PASS',cases:results.length}));
