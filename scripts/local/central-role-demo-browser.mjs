import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { checkRole } from './central-role-matrix.mjs';

const { academy, auth, mail, roles, authRoles, matrix } = JSON.parse(await readFile(process.argv[2], 'utf8'));
const password = process.env.ACADEMIXY_DEMO_PASSWORD;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  args: ['--disable-background-networking'],
});
const origins = new Set([academy, auth]);
const results = [];
const verifyEmails = process.argv[3] === 'verify';
async function checkSchoolInvitation() {
  async function login(context, start, email, complete = true) {
    const page = await context.newPage();
    await page.goto(start, { waitUntil: 'domcontentloaded' });
    if (new URL(page.url()).pathname === '/join-school') {
      await page.getByRole('button', { name: 'Sign in and join' }).click();
    }
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    const destination = page.waitForURL(complete ? academy + '/dashboard' : '**/login?sso=failed&reason=invitation_invalid');
    const profile = complete ? page.waitForResponse(response =>
      response.url() === academy + '/api/auth/me' && response.status() === 200) : Promise.resolve();
    await page.locator('form.customer-form button[type="submit"], form.customer-form button:not([type])').click();
    await Promise.all([destination, profile]);
    if (complete) await page.getByRole('navigation').first().waitFor();
    return page;
  }

  const admin = await browser.newContext();
  const outsider = await browser.newContext();
  const student = await browser.newContext();
  const returning = await browser.newContext();
  try {
    for (const context of [admin, outsider, student, returning]) {
      await context.route('**/*', route => origins.has(new URL(route.request().url()).origin)
        ? route.continue() : route.abort());
    }
    const start = academy + '/api/auth/ieosuia/start?prompt=login';
    const page = await login(admin, start, 'admin@academy.test');
    await page.getByRole('link', { name: 'Settings', exact: true }).first().click();
    await page.getByRole('button', { name: 'Users', exact: true }).click();
    await page.locator('#invite-email').fill('student@academy.test');
    await page.locator('#invite-role').selectOption('student');
    await page.getByRole('button', { name: 'Send invitation', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Invitation captured for testing.' }).waitFor();
    const message = await admin.request.get(mail + '/school-invitation');
    assert.equal(message.status(), 200);
    const { link } = await message.json();
    const invitation = new URL(link);
    assert.equal(invitation.origin, academy);
    assert.equal(invitation.pathname, '/join-school');
    await login(outsider, link, 'staff@academy.test', false);
    const school = await login(student, link, 'student@academy.test');
    await school.getByText('Academixy QA School', { exact: true }).first().waitFor();
    await school.getByRole('link', { name: 'Settings', exact: true }).first().click();
    await school.getByRole('button', { name: 'Set Academixy QA School as default' }).click();
    await school.getByRole('button', { name: 'Current school is your default' }).waitFor();
    const next = await login(returning, start, 'student@academy.test');
    await next.getByText('Academixy QA School', { exact: true }).first().waitFor();
    await next.goto(link);
    await next.getByRole('button', { name: 'Sign in and join' }).click();
    await next.waitForURL('**/login?sso=failed&reason=invitation_invalid');
    return { synthetic_email: true, wrong_account_denied: true, existing_user_joined_second_school: true,
      saved_default_restored_at_sign_in: true, replay_denied: true };
  } finally {
    await Promise.all([admin.close(), outsider.close(), student.close(), returning.close()]);
  }
}

async function checkTestRoles() {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await context.route('**/*', route => origins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort());
    const page = await context.newPage();
    const start = academy + '/api/auth/ieosuia/start?prompt=login';
    await page.goto(start, { waitUntil: 'domcontentloaded' });
    await page.locator('input[name="email"]').fill('admin@academy.test');
    await page.locator('input[name="password"]').fill(password);
    const startingProfile = page.waitForResponse(response => response.url() === academy + '/api/auth/me' && response.status() === 200);
    await page.locator('form.customer-form button[type="submit"], form.customer-form button:not([type])').click();
    await page.waitForURL(academy + '/dashboard');
    const { data: owner } = await (await startingProfile).json();
    assert.deepEqual(owner.school_test_roles, roles, 'The original session must offer all nine test roles');
    const skipTour = page.getByRole('button', { name: 'Not now', exact: true });
    if (await skipTour.waitFor({ timeout: 3500 }).then(() => true, () => false)) {
      await Promise.all([
        page.waitForResponse(response => response.url() === academy + '/api/tutorials/progress'
          && response.request().method() === 'PUT'),
        skipTour.click(),
      ]);
    }
    const picker = page.getByRole('button', { name: 'Test role', exact: true });
    await picker.waitFor();
    const checks = [];
    for (const role of roles) {
      const next = page.waitForResponse(response => response.url() === academy + '/api/auth/me').catch(() => null);
      const started = page.waitForResponse(response => response.url() === academy + '/api/auth/test-role').catch(() => null);
      await picker.click();
      await page.getByRole('menuitem', { name: new RegExp('^' + role, 'i') }).click();
      const issued = await started;
      assert(issued, 'No issuance request after selecting ' + role);
      assert.equal(issued.status(), 200, 'Issuing role ' + role);
      const profile = await next;
      assert(profile, 'No profile response after switching to ' + role);
      assert.equal(profile.status(), 200, 'Reading profile for role ' + role);
      const { data } = await profile.json();
      assert.equal(data.role, role);
      assert.equal(data.email, 'qa-' + role + '@academixy.invalid');
      assert.equal(data.school_test_role_active, true);
      await page.getByText(/^Read-only school test role/).waitFor();
      const token = await page.evaluate(() => sessionStorage.getItem('academixy_school_test_token'));
      const headers = { Authorization: 'Bearer ' + token };
      for (const endpoint of ['/api/auth/switch-school', '/api/auth/test-role', '/api/events']) {
        const response = await context.request.post(academy + endpoint, { headers, data: {} });
        assert.equal(response.status(), 403, endpoint);
      }
      const messaging = await context.request.post(academy + '/api/communication/bulk-send', { headers, data: {} });
      assert.equal(messaging.status(), 503, 'The disposable server blocks provider sends before API dispatch');
      const crossSchool = await context.request.get(academy + '/api/students?school_id=9999', { headers });
      assert.equal(crossSchool.status(), 403);
      checks.push({ role, read_only: true, school_override_denied: true });
    }
    const separateTab = await context.newPage();
    const separateProfile = separateTab.waitForResponse(response => response.url() === academy + '/api/auth/me' && response.status() === 200);
    await separateTab.goto(academy + '/dashboard');
    assert.equal((await (await separateProfile).json()).data.email, 'admin@academy.test');
    const [profile] = await Promise.all([
      page.waitForResponse(response => response.url() === academy + '/api/auth/me' && response.status() === 200),
      page.getByRole('button', { name: 'Exit test role', exact: true }).click(),
    ]);
    assert.equal((await profile.json()).data.email, 'admin@academy.test');
    return { checks, original_sign_in_restored: true, other_tab_kept_original_sign_in: true };
  } finally {
    await context.close();
  }
}

try {
  if (process.argv[3] === 'membership') results.push(await checkSchoolInvitation());
  if (process.argv[3] === 'test_roles') results.push(await checkTestRoles());
  for (const role of ['membership', 'test_roles'].includes(process.argv[3]) ? [] : (authRoles ?? roles)) {
    const email = role + '@academy.test';
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const pageErrors = [];
    try {
      await context.route('**/*', route => origins.has(new URL(route.request().url()).origin)
        ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => pageErrors.push(error.message.slice(0, 300)));
      page.on('response', response => {
        const url = new URL(response.url());
        if (origins.has(url.origin) && (response.status() >= 400 || url.pathname === '/api/auth/me')) {
          pageErrors.push(url.pathname + ' ' + response.status());
        }
      });
      if (!verifyEmails) {
        await page.goto(academy + '/api/auth/ieosuia/start?prompt=login', { waitUntil: 'domcontentloaded' });
        assert.equal(new URL(page.url()).origin, auth);
        await page.locator('input[name="email"]').fill(email);
        await page.locator('input[name="password"]').fill(password);
        const [session] = await Promise.all([
          page.waitForResponse(response =>
            new URL(response.url()).origin === academy && new URL(response.url()).pathname === '/api/auth/me'
            && response.status() === 200),
          page.locator('form.customer-form button[type="submit"], form.customer-form button:not([type])').click(),
        ]);
        await page.waitForURL(academy + '/dashboard');
        const { data } = await session.json();
        assert.equal(data.role, role);
        assert.equal(data.email, email);
        assert.equal(data.school_name, 'Academixy QA School');
        await page.getByRole('navigation').first().waitFor();
        const checks = matrix ? await checkRole(context, page, academy, role, data, matrix) : [];
        results.push({ role, sign_in: 'passed', matrix_passed: checks.every(check => check.pass), checks });
        continue;
      }
      await page.goto(academy + '/api/auth/ieosuia/start?screen_hint=signup', { waitUntil: 'domcontentloaded' });
      assert.equal(new URL(page.url()).origin, auth);
      await page.locator('input[name="name"]').fill(role + ' Fixture');
      await page.locator('input[name="email"]').fill(email);
      await page.locator('input[name="password"]').fill(password);
      await page.locator('input[name="password_confirmation"]').fill(password);
      await page.locator('input[name="terms"]').check();
      await page.locator('form.customer-form button[type="submit"], form.customer-form button:not([type])').click();
      await page.getByRole('heading', { name: 'Check your inbox' }).waitFor();
      const response = await context.request.get(mail + '/verification?email=' + encodeURIComponent(email));
      assert.equal(response.status(), 200, `SMTP verification message missing for ${role}`);
      const { link } = await response.json();
      const verify = new URL(link);
      assert.equal(verify.origin, auth);
      assert.equal(verify.pathname, '/verify-email');
      await page.goto(link);
      await page.getByRole('heading', { name: 'Your email has been verified' }).waitFor();
      results.push({ role, verification: 'passed' });
    } catch (error) {
      const diagnostic = (await context.pages()[0]?.locator('h1, h2, .auth-alert, [role="alert"]').allTextContents().catch(() => []) ?? []).slice(0, 5);
      console.error(JSON.stringify({ role, step: verifyEmails ? 'verify' : 'signin', diagnostic,
        route: new URL(context.pages()[0]?.url() ?? academy).pathname, pageErrors: pageErrors.slice(0, 10) }));
      throw error;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results));
