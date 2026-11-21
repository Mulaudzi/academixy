// SOURCE ONLY: not executed. This tests client transport metadata, not database persistence.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

assert.equal(process.env.ACADEMIXY_API_HEADER_TEST_ADMISSION, 'source-reviewed-transport-only-v1',
  'Separate source review and Node execution admission required');
assert.ok(process.version.startsWith('v22.'), 'Admit and pin a Node22 runtime first');
const root = fileURLToPath(new URL('../../', import.meta.url));
const batch = path.join(root, 'storage/checkpoints/20261117T184519Z/api-headers-source-batch');
const manifest = JSON.parse(await readFile(path.join(batch, 'manifest.json'), 'utf8'));
const digest = value => createHash('sha256').update(value).digest('hex');
assert.equal(digest(await readFile(fileURLToPath(import.meta.url))), manifest.test_source_sha256);
const baseline = process.env.ACADEMIXY_API_HEADER_TEST_BASELINE === '1';
const sourcePath = baseline ? path.join(batch, 'api.before.ts') : path.join(root, 'src/lib/api.ts');
const raw = await readFile(sourcePath);
assert.equal(digest(raw), baseline ? manifest.before_sha256 : manifest.after_sha256, 'Reviewed source drift');
// Dynamic import occurs only after admission/source checks. No install or services.
const imported = await import('typescript');
const ts = imported.default ?? imported;
const compiled = ts.transpileModule(raw.toString('utf8'), {
  fileName: 'api.ts', reportDiagnostics: true,
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020,
    useDefineForClassFields: true, sourceMap: false },
});
assert.equal((compiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
assert.equal(compiled.outputText.split('import.meta.env').length - 1, 2, 'Build-time env adapter changed');
const adapted = compiled.outputText.replaceAll('import.meta.env',
  '({ VITE_API_BASE_URL: "https://api-transport.invalid/api" })');
const key = '00000000-0000-4000-8000-000000000001';
let generation = 0;
console.log(JSON.stringify({ source: baseline ? 'exact-before-backup' : 'current-after',
  sourceSha256: digest(raw), typescript: ts.version,
  adapter: 'Only Vite build-time env replaced; full real API module transpiled in memory',
  scope: 'Stubbed fetch metadata only; no server/database or network evidence' }));

async function fixture(run, { token = 'actor-token', transport } = {}) {
  const descriptors = new Map(['fetch', 'localStorage', 'window'].map(k =>
    [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const originalError = console.error;
  const storage = new Map(token === null ? [] : [['auth_token', token]]);
  const calls = [], errors = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => storage.has(k) ? storage.get(k) : null,
    setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k),
  } });
  Object.defineProperty(globalThis, 'window', { configurable: true,
    value: { location: { hostname: 'localhost', origin: 'https://api-transport.invalid' } } });
  Object.defineProperty(globalThis, 'fetch', { configurable: true, value: async (url, init) => {
    assert.ok(String(url).startsWith('https://api-transport.invalid/api/'), 'Network must stay stubbed');
    calls.push({ url, init, headers: new Headers(init.headers) });
    return transport ? transport(url, init) : new Response(JSON.stringify({ success: true, data: { saved: true } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } });
  } });
  console.error = (...args) => errors.push(args);
  try {
    const moduleSource = adapted + '\n// fresh fixture ' + (++generation);
    const { api } = await import('data:text/javascript;base64,' + Buffer.from(moduleSource).toString('base64'));
    await run({ api, calls, errors, storage });
  } finally {
    console.error = originalError;
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

// Await every top-level test: fixtures mutate globals, so there is no parallel execution.
await test('Advertised POST headers reach one request without changing JSON/auth', async () => fixture(async ({ api, calls }) => {
  const result = await api.post('/assignments', { name: 'Synthetic assignment' }, { headers: { 'Idempotency-Key': key, Accept: 'application/json' } });
  assert.equal(calls.length, 1); assert.equal(result.data.saved, true);
  assert.equal(calls[0].init.method, 'POST'); assert.equal(calls[0].init.body, '{"name":"Synthetic assignment"}');
  assert.equal(calls[0].headers.get('idempotency-key'), key);
  assert.equal(calls[0].headers.get('authorization'), 'Bearer actor-token');
  assert.equal(calls[0].headers.get('content-type'), 'application/json');
}));
await test('Mixed-case equal replay keys collapse without mutating caller options', async () => fixture(async ({ api, calls }) => {
  const headers = Object.freeze({ 'Idempotency-Key': ' ' + key + ' ', 'idempotency-key': key });
  await api.post('/uploads/batch', { synthetic: true }, Object.freeze({ headers }));
  assert.equal(calls.length, 1); assert.equal(calls[0].headers.get('idempotency-key'), key);
  assert.equal([...calls[0].headers.keys()].filter(k => k === 'idempotency-key').length, 1);
  assert.equal(headers['Idempotency-Key'], ' ' + key + ' ');
}));
await test('Conflicting replay keys reject before any POST', async () => fixture(async ({ api, calls }) => {
  await assert.rejects(api.post('/uploads/batch', {}, { headers: { 'Idempotency-Key': key, 'IDEMPOTENCY-KEY': 'different' } }),
    { message: 'Conflicting Idempotency-Key headers' });
  assert.equal(calls.length, 0);
}));
await test('Ordinary header names merge case-insensitively, last value wins', async () => fixture(async ({ api, calls }) => {
  await api.post('/tasks', {}, { headers: { 'X-Request-Id': 'first', 'x-request-id': 'second' } });
  assert.equal(calls[0].headers.get('x-request-id'), 'second');
  assert.equal([...calls[0].headers.keys()].filter(k => k === 'x-request-id').length, 1);
}));
await test('Stored bearer and server tenant authority cannot be replaced by options', async () => fixture(async ({ api, calls, storage }) => {
  await api.post('/assignments', { name: 'Scoped' }, { headers: {
    AUTHORIZATION: 'Bearer forged', 'Proxy-Authorization': 'forged',
    'X-School-ID': '999', 'x-SCHOOL-code': 'foreign', 'X-School-Group-ID': '8',
    'X-Tenant-ID': '9', 'X-Tenant-Code': 'foreign', 'X-Actor-ID': '9', 'X-User-ID': '9', 'X-Role': 'owner', 'X-Role-ID': '1',
  } });
  assert.equal(calls[0].headers.get('authorization'), 'Bearer actor-token');
  for (const name of ['proxy-authorization','x-school-id','x-school-code','x-school-group-id','x-tenant-id','x-tenant-code','x-actor-id','x-user-id','x-role','x-role-id']) assert.equal(calls[0].headers.has(name), false, name);
  assert.equal(storage.get('auth_token'), 'actor-token');
  assert.equal(calls[0].init.body, '{"name":"Scoped"}');
}));
await test('Caller options cannot inject authentication when session has no token', async () => fixture(async ({ api, calls }) => {
  await api.post('/auth/login', { synthetic: true }, { headers: { authorization: 'Bearer forged' } });
  assert.equal(calls[0].headers.has('authorization'), false);
}, { token: null }));
await test('FormData keeps browser-owned content type and replay key', async () => fixture(async ({ api, calls }) => {
  const form = new FormData(); form.append('file', new Blob(['synthetic']), 'test.txt');
  await api.post('/uploads/batch', form, { headers: { 'cOnTeNt-TyPe': 'multipart/form-data; boundary=caller', 'Idempotency-Key': key } });
  assert.equal(calls[0].init.body, form); assert.equal(calls[0].headers.has('content-type'), false);
  assert.equal(calls[0].headers.get('idempotency-key'), key);
  const wire = new Request(calls[0].url, calls[0].init);
  assert.ok(wire.headers.get('content-type').startsWith('multipart/form-data; boundary='));
  assert.equal(wire.headers.get('content-type').includes('boundary=caller'), false);
}));
await test('Explicit JSON media type is one normalized field; serialization remains JSON', async () => fixture(async ({ api, calls }) => {
  await api.post('/tasks', { title: 'Synthetic' }, { headers: { 'CONTENT-TYPE': 'application/merge-patch+json' } });
  assert.equal(calls[0].headers.get('content-type'), 'application/merge-patch+json');
  assert.equal(calls[0].init.body, '{"title":"Synthetic"}');
}));
await test('A request key never leaks into a later call without options', async () => fixture(async ({ api, calls }) => {
  await api.post('/tasks', {}, { headers: { 'Idempotency-Key': key } }); await api.post('/tasks', {});
  assert.equal(calls.length, 2); assert.equal(calls[1].headers.has('idempotency-key'), false);
}));
await test('Legacy POST without options retains JSON defaults and session token', async () => fixture(async ({ api, calls }) => {
  await api.post('/tasks', { title: 'Unchanged' });
  assert.equal(calls.length, 1); assert.equal(calls[0].headers.get('content-type'), 'application/json');
  assert.equal(calls[0].headers.get('authorization'), 'Bearer actor-token');
  assert.equal(calls[0].init.body, '{"title":"Unchanged"}');
}));
await test('Refreshed session token remains authoritative', async () => fixture(async ({ api, calls }) => {
  api.setToken('next-actor-token'); await api.post('/tasks', {}, { headers: { Authorization: 'forged' } });
  assert.equal(calls[0].headers.get('authorization'), 'Bearer next-actor-token');
}));
await test('Existing request AbortSignal and aborted-error suppression remain intact', async () => {
  const error = new DOMException('Aborted', 'AbortError'), controller = new AbortController(); controller.abort();
  await fixture(async ({ api, calls, errors }) => {
    await assert.rejects(api.request('/tasks', { method: 'POST', body: {}, signal: controller.signal, headers: { 'Idempotency-Key': key } }), e => e === error);
    assert.equal(calls.length, 1); assert.equal(calls[0].init.signal, controller.signal); assert.equal(errors.length, 0);
  }, { transport: async () => { throw error; } });
});
await test('Transport failure is rethrown once without automatic POST retry', async () => {
  const error = new TypeError('Synthetic offline');
  await fixture(async ({ api, calls, errors }) => {
    await assert.rejects(api.post('/tasks', {}, { headers: { 'Idempotency-Key': key } }), e => e === error);
    assert.equal(calls.length, 1); assert.equal(errors.length, 1);
  }, { transport: async () => { throw error; } });
});
await test('HTTP failure keeps the existing message and never retries', async () => fixture(async ({ api, calls }) => {
  await assert.rejects(api.post('/tasks', {}, { headers: { 'Idempotency-Key': key } }), { message: 'Synthetic denied' });
  assert.equal(calls.length, 1);
}, { transport: async () => new Response(JSON.stringify({ success: false, message: 'Synthetic denied' }), { status: 403 }) }));
await test('Malformed JSON keeps the existing parse failure and never retries', async () => fixture(async ({ api, calls }) => {
  await assert.rejects(api.post('/tasks', {}, { headers: { 'Idempotency-Key': key } }), SyntaxError);
  assert.equal(calls.length, 1);
}, { transport: async () => new Response('not-json', { status: 200 }) }));
await test('Existing GET signal/query serialization still works without POST options', async () => fixture(async ({ api, calls }) => {
  const controller = new AbortController();
  await api.request('/tasks', { signal: controller.signal, params: { search: 'A B', ignored: undefined } });
  assert.equal(calls.length, 1); assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.signal, controller.signal); assert.ok(calls[0].url.endsWith('?search=A+B'));
}));
