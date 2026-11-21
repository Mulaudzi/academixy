import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR;
if (!out) throw Error('CHECKPOINT_ARTIFACT_DIR required outside container');
await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json', 'utf8')), sessions = {}, results = [];
for (const role of ['admin', 'student', 'teacher', 'foreign']) {
  const actor = actors[role]; await waitForFixtureLoginBudget(actor.email);
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: actor.email, password: actor.password }) });
  assert.equal(response.status, 200); sessions[role] = (await response.json()).data;
}
const tag = 'CSV' + Date.now().toString(36) + randomBytes(2).toString('hex');
const fixtures = [
  { title: '=1+2', author: '+1+2', publisher: '-1+2', category: '@1+2', location: '\t=1+2' },
  { title: '  =1+2', author: '\r\n=1+2', publisher: '＝1+2', category: '＋1+2', location: '－1+2' },
  { title: '＠1+2', author: 'Backslash\\",=1+2', publisher: 'Quote " and comma,\nline café', category: 'Ordinary', location: '-123.50' },
  { title: 'Ordinary CSV café', author: '-12.50', publisher: '+42', category: '00123', location: '1e3' },
  { title: '=1+2" ,=1+2', author: 'safe",=1+2', publisher: 'plain\n=1+2', category: "'\t=1+2", location: ' ordinary' },
  { title: '\t-123.50', author: '-0.5e2', publisher: '123.00', category: '+123', location: '-0.001' },
].map((fields, index) => ({ ...fields, isbn: tag + String(index).padStart(2, '0'), total_copies: 2, publication_year: 2026, description: tag + ' benign arithmetic CSV transport test only' }));
async function create(role, book) {
  const response = await fetch(base + '/api/library/books', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessions[role].token }, body: JSON.stringify(book) });
  const body = await response.json(); assert.equal(response.status, 200); assert.equal(body.success, true);
}
for (const book of fixtures) await create('admin', book);
const foreign = { title: 'Foreign CSV ' + tag, author: 'Other school', isbn: tag + 'F', total_copies: 1, description: tag };
await create('foreign', foreign);
const sql = (query, params = []) => {
  const result = spawnSync('php', ['scripts/checkpoint3/db-read.php'], { input: JSON.stringify({ query, params }), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); return JSON.parse(result.stdout).data;
};
const snapshot = () => sql('SELECT id,school_id,isbn,title,author,publisher,category,total_copies,available_copies,location,description FROM library_books WHERE isbn LIKE ? ORDER BY id', [tag + '%']);
const before = snapshot(); assert.equal(before.length, fixtures.length + 1);
for (const book of fixtures) {
  const row = before.find(row => row.isbn === book.isbn); assert.ok(row);
  for (const key of ['title', 'author', 'publisher', 'category', 'location']) assert.equal(row[key], book[key]);
}
const response = await fetch(base + '/api/export/library/csv', { headers: { Authorization: 'Bearer ' + sessions.admin.token } });
assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /^text\/csv/);
const bytes = Buffer.from(await response.arrayBuffer()), text = bytes.toString('utf8');
await writeFile(out + '/authorized-library.csv', bytes, { flag: 'wx' });
await writeFile(out + '/csv-fixtures.json', JSON.stringify({ tag, school: sessions.admin.user.school_id, foreign_school: sessions.foreign.user.school_id, fixtures, before }, null, 2), { flag: 'wx' });
function parseCSV(value) {
  const rows = [], row = []; let cell = '', quoted = false, closed = false;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (quoted) { if (char === '"') { if (value[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; closed = true; } } else cell += char; continue; }
    if (char === '"') { assert.equal(cell, '', 'Unescaped quote in CSV cell'); assert.equal(closed, false); quoted = true; continue; }
    if (char === ',' || char === '\n' || char === '\r') {
      row.push(cell); cell = ''; closed = false;
      if (char !== ',') { if (char === '\r' && value[i + 1] === '\n') i++; rows.push([...row]); row.length = 0; }
    } else { assert.equal(closed, false, 'Bytes after closing CSV quote'); cell += char; }
  }
  assert.equal(quoted, false, 'Unclosed CSV quoted cell'); if (cell !== '' || row.length) { row.push(cell); rows.push(row); } return rows;
}
const headers = ['Isbn', 'Title', 'Author', 'Publisher', 'Category', 'Total Copies', 'Available Copies', 'Location'];
const expectedValues = [
  ["'=1+2", "'+1+2", "'-1+2", "'@1+2", "'\t=1+2"],
  ["'  =1+2", "'\r\n=1+2", "'＝1+2", "'＋1+2", "'－1+2"],
  ["'＠1+2", 'Backslash\\",=1+2', 'Quote " and comma,\nline café', 'Ordinary', '-123.50'],
  ['Ordinary CSV café', '-12.50', '+42', '00123', '1e3'],
  ["'=1+2\" ,=1+2", 'safe",=1+2', 'plain\n=1+2', "'\t=1+2", "' ordinary"],
  ['\t-123.50', '-0.5e2', '123.00', '+123', '-0.001'],
];
let parsed;
async function test(name, fn) {
  try { await fn(); results.push({ name, status: 'PASS' }); } catch (error) { results.push({ name, status: 'FAIL', message: error.message }); }
  await writeFile(out + '/csv-safety-results.json', JSON.stringify({ scope: 'Actual PHP/Apache/MariaDB library CSV bytes and role/school guards plus isolated encoder unit vectors; no spreadsheet interoperability claim.', tag, csv_sha256: createHash('sha256').update(bytes).digest('hex'), results }, null, 2));
}
await test('Persisted leading formula text receives a literal prefix in actual authorized CSV bytes', async () => {
  assert.ok(text.includes(fixtures[0].isbn + ",'=1+2,"), 'Raw saved formula-leading title is still emitted without a literal prefix');
});
await test('RFC CSV roundtrip preserves field boundaries, Unicode, quotes, commas and embedded linebreaks', async () => {
  parsed = parseCSV(text.replace(/^\uFEFF/, '')); assert.deepEqual(parsed[0], headers); assert.ok(parsed.slice(1).every(row => row.length === headers.length));
  for (let i = 0; i < fixtures.length; i++) {
    const row = parsed.find(row => row[0] === fixtures[i].isbn); assert.ok(row);
    assert.deepEqual([row[1], row[2], row[3], row[4], row[7]], expectedValues[i]); assert.equal(row[5], '2'); assert.equal(row[6], '2');
  }
});
await test('Ordinary headers, UTF8 BOM, numeric-string signs/precision and integer copy values remain unchanged', async () => {
  assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
  assert.ok(text.startsWith('\uFEFFIsbn,Title,Author,Publisher,Category,"Total Copies","Available Copies",Location\n'));
  const rows = parsed ?? parseCSV(text.replace(/^\uFEFF/, ''));
  const numeric = rows.find(row => row[0] === fixtures[3].isbn); assert.deepEqual([numeric[2], numeric[3], numeric[4], numeric[7]], ['-12.50', '+42', '00123', '1e3']);
});
await test('Library source text remains unchanged and foreign-school fixture is excluded', async () => {
  assert.deepEqual(snapshot(), before); assert.equal(text.includes(foreign.isbn), false); assert.equal(text.includes(foreign.title), false);
  await writeFile(out + '/csv-db-readback.json', JSON.stringify({ before_sha256: createHash('sha256').update(JSON.stringify(before)).digest('hex'), after_sha256: createHash('sha256').update(JSON.stringify(snapshot())).digest('hex'), row_count: before.length }, null, 2), { flag: 'wx' });
});
await test('Existing role, anonymous and forged-school export guards still deny actual HTTP requests', async () => {
  const denials = [];
  for (const role of ['student', 'teacher', 'foreign']) {
    const denied = await fetch(base + '/api/export/library/csv', { headers: { Authorization: 'Bearer ' + sessions[role].token } }); assert.equal(denied.status, 403); denials.push({ actor: role, status: denied.status });
  }
  const anonymous = await fetch(base + '/api/export/library/csv'); assert.equal(anonymous.status, 401); denials.push({ actor: 'anonymous', status: anonymous.status });
  const foreignSchool = await fetch(base + '/api/export/library/csv?school_id=' + sessions.foreign.user.school_id, { headers: { Authorization: 'Bearer ' + sessions.admin.token } }); assert.equal(foreignSchool.status, 403); denials.push({ actor: 'admin-forged-school', status: foreignSchool.status });
  await writeFile(out + '/csv-role-denials.json', JSON.stringify(denials, null, 2), { flag: 'wx' });
});
await test('Actual private encoder preserves numeric PHP types and protects text after array joining', async () => {
  const vectors = [-12, -1.25, '-123.50', '+42', '00123', '1e3', '=1+2', ['=1+2', 'plain'], [-12], ['safe', '=1+2'], '\t=1+2', '＠1+2', '2026-11-13', null, true, false, ''];
  const php = `require 'api/controllers/ExportController.php'; $r=new ReflectionClass('ExportController'); $c=$r->newInstanceWithoutConstructor(); $m=$r->getMethod('csvCellValue'); $m->setAccessible(true); $values=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR); $out=[]; foreach($values as $value)$out[]=$m->invoke($c,$value); echo json_encode($out,JSON_THROW_ON_ERROR);`;
  const result = spawnSync('php', ['-r', php], { input: JSON.stringify(vectors), encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr); const values = JSON.parse(result.stdout);
  assert.deepEqual(values, [-12, -1.25, '-123.50', '+42', '00123', '1e3', "'=1+2", "'=1+2; plain", '-12', 'safe; =1+2', "'\t=1+2", "'＠1+2", '2026-11-13', null, true, false, '']);
  await writeFile(out + '/csv-encoder-unit-vectors.json', JSON.stringify({ vectors, values, scope: 'Direct encoder unit checks only; database acceptance uses actual persisted HTTP fixture above' }, null, 2), { flag: 'wx' });
});
await test('Repeated authorized export is byte-stable and does not mutate tagged database rows', async () => {
  const next = await fetch(base + '/api/export/library/csv', { headers: { Authorization: 'Bearer ' + sessions.admin.token } }); assert.equal(next.status, 200); assert.deepEqual(Buffer.from(await next.arrayBuffer()), bytes); assert.deepEqual(snapshot(), before);
});
assert.equal(results.filter(row => row.status !== 'PASS').length, 0, JSON.stringify(results.filter(row => row.status !== 'PASS')));
console.log(JSON.stringify({ status: 'PASS', cases: results.length, tag }, null, 2));
