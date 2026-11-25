import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const base = (process.env.ACADEMIXY_TEST_BASE || 'http://127.0.0.1:8090') + '/api';
const mailDirectory = process.env.ACADEMIXY_MAIL_DIR || root + 'storage/local/mail';
const results = [];
const tag = 'REG' + Date.now().toString(36);
const schoolTypes = { essential: 'primary', prestige: 'combined', legacy: 'university' };

async function post(path, body) {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function verificationToken(email) {
  const files = (await readdir(mailDirectory)).sort().reverse();
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    const message = JSON.parse(await readFile(mailDirectory + '/' + file, 'utf8'));
    if (message.to !== email || message.subject !== 'Verify your Academixy email address') continue;
    const match = message.body.match(/verify-email\?token=([^"<]+)/);
    assert.ok(match, 'Verification email must contain an activation link');
    return decodeURIComponent(match[1].replaceAll('&amp;', '&'));
  }
  throw new Error('Captured verification email was not found');
}

for (const tier of ['essential', 'prestige', 'legacy']) {
  try {
    const email = tag + tier + '@example.test';
    const password = 'LocalRegistration!42';
    const registration = {
      subscription_tier: tier, first_name: 'Synthetic', last_name: 'Registration', email, password,
      school_name: tag + tier, school_type: schoolTypes[tier], phone: '+27820000000',
      school_phone: '+27820000000', province: 'Gauteng', city: 'Test City',
      address: 'Synthetic address', principal_name: 'Synthetic Principal', student_count: '1-100',
      organization_name: tag + ' Group', number_of_schools: 2,
      group_email: tag + tier + 'group@example.test', group_phone: '+27821111111',
      group_address: 'Synthetic group address', group_city: 'Test City', group_province: 'Gauteng',
    };

    const created = await post('/auth/register', registration);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.verification_email, 'captured');

    const blocked = await post('/auth/login', { email, password });
    assert.equal(blocked.status, 403);
    assert.match(blocked.body.message, /verify/i);
    assert.equal(blocked.body.data?.token, undefined);

    const token = await verificationToken(email);
    const tamperedToken = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
    assert.equal((await post('/auth/verify-email', { token: tamperedToken })).status, 400);
    assert.equal((await post('/auth/verify-email', { token })).status, 200);
    assert.equal((await post('/auth/verify-email', { token })).status, 200, 'Replay must be harmless and idempotent');

    const login = await post('/auth/login', { email, password });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.ok(login.body.data?.token);
    const schoolResponse = await fetch(base + '/settings/school/' + login.body.data.user.school_id, {
      headers: { Authorization: `Bearer ${login.body.data.token}` },
    });
    const school = await schoolResponse.json();
    assert.equal(school.data.name, registration.school_name);
    assert.equal(school.data.school_type, registration.school_type);
    results.push({ tier, status: 'PASS' });
    console.log('PASS ' + tier + ' registration, verification gate, activation and login');
  } catch (error) {
    results.push({ tier, status: 'FAIL', message: error.message });
    console.log('FAIL ' + tier + ' ' + error.message);
  }
}

await writeFile(root + 'storage/local/core-registration.json', JSON.stringify({
  at: new Date().toISOString(),
  scope: 'Local onboarding, captured verification email, activation and trial metadata; no payments or external email',
  results,
}, null, 2));
if (results.some(result => result.status === 'FAIL')) process.exitCode = 1;
