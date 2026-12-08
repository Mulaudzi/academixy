import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const base = process.argv[2];
const accounts = JSON.parse(await readFile(process.argv[3], 'utf8'));
const account = accounts.find(item => item.role === 'master');
assert.ok(base && account, 'Synthetic checkpoint URL and promoted owner fixture are required');

async function request(method, path, body, token) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  return { response, payload };
}

const login = await request('POST', '/api/auth/login', { email: account.email, password: account.password });
assert.equal(login.response.status, 200, login.payload.message);
assert.equal(login.payload.data.user.role, 'owner');
const token = login.payload.data.token;

let state = await request('GET', '/api/school-governance', undefined, token);
assert.equal(state.response.status, 200, state.payload.message);
assert.equal(state.payload.data.owner, true);
assert.ok(state.payload.data.setup_areas.length >= 4);
assert.deepEqual(state.payload.data.completed_setup_areas, []);

for (const area of state.payload.data.setup_areas) {
  const update = await request('PUT', '/api/school-governance/setup-area', { area, completed: true }, token);
  assert.equal(update.response.status, 200, update.payload.message);
}
const finish = await request('POST', '/api/school-governance/complete', {}, token);
assert.equal(finish.response.status, 200, finish.payload.message);
state = await request('GET', '/api/school-governance', undefined, token);
assert.equal(state.payload.data.completed, true);

const reopen = await request('PUT', '/api/school-governance/setup-area', { area: state.payload.data.setup_areas.at(-1), completed: false }, token);
assert.equal(reopen.response.status, 200, reopen.payload.message);
state = await request('GET', '/api/school-governance', undefined, token);
assert.equal(state.payload.data.completed, false);
assert.equal(state.payload.data.completed_setup_areas.length, state.payload.data.setup_areas.length - 1);

console.log(JSON.stringify({ ok: true, areas: state.payload.data.setup_areas.length, completion_reopens: true }));
