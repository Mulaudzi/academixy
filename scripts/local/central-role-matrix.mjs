import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const leadership = new Set(['owner', 'master', 'admin', 'developer']);
const people = new Set(['teacher', 'staff', 'driver', 'student', 'parent']);

export async function checkRole(context, page, academy, role, session, fixture) {
  const checks = [];
  const token = await page.evaluate(() => localStorage.getItem('auth_token'));
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Johannesburg', dateStyle: 'short' }).format(new Date());
  assert(token, 'Academixy session missing after Central sign-in');
  const skipTour = page.getByRole('button', { name: 'Not now', exact: true });
  const invited = await skipTour.waitFor({ timeout: 2500 }).then(() => true, () => false);
  if (invited) {
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/tutorials/progress'
        && response.request().method() === 'PUT'),
      skipTour.click(),
    ]);
  }

  async function check(name, action) {
    try {
      await action();
      checks.push({ name, pass: true });
    } catch (error) {
      checks.push({ name, pass: false, detail: error.message.replace(/Bearer [A-Za-z0-9._-]+/g, '[redacted]').slice(0, 320) });
    }
  }

  async function api(path, { method = 'GET', body, status = 200, headers = {}, sessionToken = token } = {}) {
    const response = await context.request.fetch(academy + '/api' + path, {
      method, data: body, maxRedirects: 0, headers: { ...headers, Authorization: 'Bearer ' + sessionToken },
    });
    const actual = response.status();
    const expected = Array.isArray(status) ? status : [status];
    const json = await response.json();
    assert(expected.includes(actual), `${method} ${path}: expected ${expected.join(' or ')}, got ${actual} (${json.message ?? json.code})`);
    assert.equal(json.success, actual < 400, `${method} ${path}: ${json.message}`);
    return json;
  }

  await check('Dashboard renders the authenticated role and school', async () => {
    await page.getByRole('heading', { name: /Welcome back/ }).waitFor();
    await page.getByText('Academixy QA School', { exact: true }).first().waitFor();
  });
  await check('Unauthenticated API request is denied', async () => {
    const response = await context.request.get(academy + '/api/reports/core');
    assert.equal(response.status(), 401);
  });
  if (role !== 'developer') {
    await check('Developer tools page and metrics are denied', async () => {
      await page.goto(academy + '/dashboard/developer');
      await page.waitForURL(academy + '/dashboard');
      await api('/dashboard/developer/metrics', { status: 403 });
    });
  } else {
    await check('Developer tools page renders', async () => {
      await page.goto(academy + '/dashboard/developer');
      await page.getByRole('heading', { name: 'Core verification', exact: true }).waitFor();
    });
  }

  if (leadership.has(role)) {
    await check('School-wide directory and report are scoped to the selected school', async () => {
      assert.equal((await api('/students')).meta.total, 48);
      assert.equal((await api('/reports/core')).data.counts.students, 48);
      const schools = (await api('/schools')).data;
      assert(schools.every(school => school.name !== 'Unassigned Fixture School'));
      await api('/schools/' + fixture.otherSchool, { status: [403, 404] });
    });
    await check('Can create a school event', () => api('/events', {
      method: 'POST', body: { title: `QA ${role} planning meeting`, start_date: today, event_type: 'meeting', is_public: false },
      status: [200, 201],
    }));
    if (role !== 'admin') {
      await check('Elevated metrics stay scoped to the selected school', async () => {
        const metrics = (await api('/dashboard/' + role + '/metrics')).data;
        assert.equal(metrics.scope, 'Current school');
        assert.equal(metrics.counts.students, 48);
        assert(!JSON.stringify(metrics).includes('Unassigned Fixture School'));
      });
    }
    await check('School settings changes require the expected authority', () => api('/schools/' + session.school_id, {
      method: 'PUT', body: { address: 'QA fixture address' }, status: ['owner', 'master', 'developer'].includes(role) ? 200 : 403,
    }));
    if (role === 'master') {
      await check('Master can create a school through the form and see it in their directory', async () => {
        await page.goto(academy + '/dashboard/schools');
        await page.getByRole('button', { name: 'Add School', exact: true }).click();
        const form = page.getByRole('dialog', { name: 'Add School', exact: true });
        await form.locator('#core-school_type').selectOption('primary');
        for (const [field, value] of Object.entries({
          name: 'QA Master Created School', email: 'new-school@academy.test', phone: '0000000000',
          address: 'Fixture Street', city: 'Fixture City', state: 'Gauteng', postal_code: '0001',
        })) {
          await form.locator('#core-' + field).fill(value);
        }
        await form.getByRole('button', { name: 'Save', exact: true }).click();
        await page.getByRole('row', { name: /QA Master Created School/ }).waitFor();
        assert((await api('/schools')).data.some(school => school.name === 'QA Master Created School'));
      });
    } else if (role === 'owner' || role === 'admin') {
      await check('School creation is restricted to Master and Developer', () => api('/schools', {
        method: 'POST', body: {}, status: 403,
      }));
    }
    if (role === 'admin' && fixture.secondarySchool) {
      await check('Billing lists load with finance enabled in the disposable school', async () => {
        await api('/invoices');
        await api('/payments');
        if (fixture.financePilot) {
          const { data } = await api('/auth/me');
          assert.equal(data.finance_pilot, true);
          await api('/fee-structures', { status: 503 });
          await api('/payments/0/refund', { method: 'POST', body: {}, status: 503 });
        }
      });
      await check('Billing can create and read back a synthetic invoice', async () => {
        const { data } = await api('/invoices', { method: 'POST', status: 201, body: {
          student_id: fixture.ownStudent, due_date: today, vat_rate: 0,
          items: [{ description: 'Fixture books', quantity: 2, unit_price: '12.50' }],
        } });
        const { data: invoice } = await api('/invoices/' + data.id);
        assert(invoice.student_name.trim(), 'Invoice detail exposes the learner name');
        const { data: invoices } = await api('/invoices');
        assert.equal(invoices.find(entry => entry.invoice_number === invoice.invoice_number)?.student_name, invoice.student_name);
        assert.equal(Number(invoice.total_amount), 25);
        assert.equal(Number(invoice.balance), 25, 'A new draft should start with its full balance due');
        await api('/invoices/' + data.id + '/issue', { method: 'POST', body: {} });
        const record = (amount, status = 201) => api('/payments', { method: 'POST', status, body: {
          student_id: fixture.ownStudent, invoice_id: data.id, amount,
          payment_date: today, payment_method: 'cash', reference: 'QA invoice only',
        } });
        const { data: payment } = await record('10.00');
        const { data: receipt } = await api('/payments/' + payment.id);
        assert.equal(Number(receipt.amount), 10);
        assert.equal(receipt.receipt_number, payment.payment_number);
        assert.equal(receipt.invoice_number, invoice.invoice_number);
        const receiptUrl = academy + '/api/payments/' + payment.id;
        const pdf = await context.request.get(receiptUrl, {
          maxRedirects: 0,
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/pdf' },
        });
        assert.equal(pdf.status(), 200);
        assert.equal(pdf.headers()['content-type'], 'application/pdf');
        assert.match(pdf.headers()['content-disposition'], /^attachment; filename="receipt-/);
        assert.equal((await pdf.body()).subarray(0, 5).toString(), '%PDF-');
        const anonymous = await context.request.get(receiptUrl, {
          maxRedirects: 0, headers: { Accept: 'application/pdf' },
        });
        assert.equal(anonymous.status(), 401);
        const { data: payments } = await api('/payments');
        assert.equal(payments.payments.find(entry => entry.payment_number === payment.payment_number)?.receipt_number, payment.payment_number);
        const { data: partial } = await api('/invoices/' + data.id);
        assert.equal(partial.status, 'partial');
        assert.equal(Number(partial.balance), 15);
        await record('15.01', 422);
        await api('/payments', { method: 'POST', status: 201, body: {
          invoice_number: invoice.invoice_number, amount: '15.00', payment_method: 'eft',
        } });
        const { data: paid } = await api('/invoices/' + data.id);
        assert.equal(paid.status, 'paid');
        assert.equal(Number(paid.balance), 0);
      });
      await check('A local manual payment can be recorded and read back', async () => {
        const { data } = await api('/payments', { method: 'POST', status: [200, 201], body: {
          student_id: fixture.ownStudent, school_id: session.school_id, amount: '10.00',
          payment_date: today, payment_method: 'cash', reference: 'QA only',
        } });
        assert.equal(Number(data.amount), 10);
      });
      if (process.env.ACADEMIXY_QA_BILLING_FORM === '1') {
        await check('Invoice form uses actual school learners and creates a draft without sending', async () => {
          await page.goto(academy + '/dashboard/invoices');
          await page.getByRole('button', { name: 'Create Invoice', exact: true }).click();
          const form = page.getByRole('dialog', { name: 'Create New Invoice' });
          await form.getByRole('combobox').click();
          assert.equal(await page.getByRole('option', { name: /Sarah Johnson|Thabo Molefe/ }).count(), 0);
          await page.getByRole('option').first().click();
          await form.getByPlaceholder('Description').fill('Browser fixture supplies');
          await form.getByPlaceholder('Amount').fill('12.50');
          const saved = page.waitForResponse(response =>
            new URL(response.url()).pathname === '/api/invoices' && response.request().method() === 'POST');
          await form.getByRole('button', { name: 'Create draft' }).click();
          const response = await saved;
          assert.equal(response.status(), 201);
          const { data } = await response.json();
          const { data: draft } = await api('/invoices/' + data.id);
          assert.equal(draft.status, 'draft');
          await api('/invoices/' + data.id + '/issue', { method: 'POST', body: {} });
          await page.goto(academy + '/dashboard/payments');
          await page.getByRole('button', { name: 'Record Payment', exact: true }).click();
          const paymentForm = page.getByRole('dialog', { name: 'Record New Payment' });
          await paymentForm.getByPlaceholder('Invoice number').fill(draft.invoice_number);
          await paymentForm.getByRole('spinbutton').fill('1.00');
          const recorded = page.waitForResponse(response =>
            new URL(response.url()).pathname === '/api/payments' && response.request().method() === 'POST');
          await paymentForm.getByRole('button', { name: 'Record Payment', exact: true }).click();
          const receiptResponse = await recorded;
          assert.equal(receiptResponse.status(), 201);
          const { data: receipt } = await receiptResponse.json();
          assert.equal(Number((await api('/payments/' + receipt.id)).data.amount), 1);

          const actions = page.getByRole('button', { name: 'Actions for ' + receipt.payment_number, exact: true });
          await actions.click();
          await page.getByRole('menuitem', { name: 'View Details', exact: true }).click();
          const details = page.getByRole('dialog', { name: 'Payment details', exact: true });
          await details.getByText(receipt.payment_number, { exact: true }).waitFor();
          await details.getByText(draft.invoice_number, { exact: true }).waitFor();
          await details.getByRole('button', { name: 'Close', exact: true }).click();
          await actions.click();
          const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('menuitem', { name: 'Download Receipt', exact: true }).click(),
          ]);
          assert.equal(download.suggestedFilename(), 'receipt-' + receipt.payment_number + '.pdf');
          assert.equal((await readFile(await download.path())).subarray(0, 5).toString(), '%PDF-');
        });
      }
      await check('Messaging templates work while real delivery stays off', async () => {
        const { data } = await api('/communication/delivery-status');
        assert.equal(data.mode, 'draft_only');
        assert.deepEqual(data.channels, { sms: false, email: false });
        await api('/templates');
        await api('/campaigns/1/send', { method: 'POST', body: {}, status: 503 });
      });
      await check('Switching to an unassigned school is blocked', () => api('/auth/switch-school', {
        method: 'POST', body: { school_id: fixture.otherSchool }, status: 403,
      }));
      let second;
      await check('Can switch to the assigned second school', async () => {
        second = (await api('/auth/switch-school', { method: 'POST', body: { school_id: fixture.secondarySchool } })).data;
        const { data } = await api('/auth/me', { sessionToken: second.token });
        assert.equal(Number(data.school_id), fixture.secondarySchool);
      });
      if (second) {
        await check('Second school applies its narrower Staff role', async () => {
          const { data } = await api('/auth/me', { sessionToken: second.token });
          assert.equal(data.role, 'staff', 'Session uses a different role from the secondary membership');
          if (fixture.financePilot) {
            assert.equal(data.finance_pilot, false);
            await api('/invoices', { status: 503, sessionToken: second.token });
            await api('/payments', { status: 503, sessionToken: second.token });
          }
        await api('/reports/core', { status: 403, sessionToken: second.token });
        });
      await check('Refreshing a secondary-school session preserves its Staff authority', async () => {
        const refreshed = (await api('/auth/refresh', { method: 'POST', body: { refresh_token: second.refresh_token } })).data;
        const { data } = await api('/auth/me', { sessionToken: refreshed.token });
        assert.equal(data.role, 'staff');
        assert.equal(Number(data.school_id), fixture.secondarySchool);
      });
        await check('View-only membership blocks school data writes', () => api('/events', {
          method: 'POST', body: { title: 'QA view-only check', event_type: 'meeting', start_date: today }, status: 403,
          sessionToken: second.token,
        }));
        await check('Switching back restores the primary school role', async () => {
          const back = (await api('/auth/switch-school', {
            method: 'POST', body: { school_id: session.school_id }, sessionToken: second.token,
          })).data;
          const { data } = await api('/auth/me', { sessionToken: back.token });
          assert.equal(Number(data.school_id), Number(session.school_id));
          assert.equal(data.role, 'admin');
        });
      }
    }
    return checks;
  }

  if (people.has(role)) {
    await check('Own linked profile opens', async () => {
      const { data } = await api('/auth/profile-entity?type=' + role);
      assert(data.id && data.path.startsWith('/dashboard/'));
      await page.goto(academy + '/dashboard/' + role + '-profile');
      await page.waitForURL(academy + data.path);
      const name = { teacher: 'Literacy Fixture', student: 'Learner 0-0 Fixture', staff: 'Staff Fixture', parent: 'Parent Fixture' }[role];
      try {
        if (name) await page.getByRole('heading', { name, exact: true }).waitFor();
        else await page.getByRole('heading', { level: 1 }).first().waitFor();
      } catch (error) {
        const headings = (await page.locator('h1,h2,[role=alert]').allTextContents()).slice(0, 8);
        throw new Error(`Profile did not render ${name ?? role}. Visible headings: ${headings.join(', ')}. ${error.message}`);
      }
      assert.equal(await page.getByRole('button', { name: /^(Edit Profile|Edit|Delete)$/i }).count(), 0);
    });
  }
  await check('Admissions page and user directory are leadership-only', async () => {
    await page.goto(academy + '/dashboard/admissions');
    await page.waitForURL(academy + '/dashboard');
    await api('/admissions', { status: 403 });
    await api('/users', { status: 403 });
  });
  if (['teacher', 'student', 'parent'].includes(role)) {
    await check('Student and class lists match the role’s assignments or relationships', async () => {
      const expected = { teacher: [12, 1], student: [1, 1], parent: [2, 2] }[role];
      assert.equal((await api('/students')).meta.total, expected[0]);
      const classes = (await api('/classes')).data;
      assert.equal(classes.meta.total, expected[1]);
      await api('/students/' + fixture.ownStudent);
      await api('/students/' + fixture.unrelatedStudent, { status: [403, 404] });
      const ownClass = (await api('/students/' + fixture.ownStudent)).data.class_id;
      const classDetails = (await api('/classes/' + ownClass)).data;
      assert.equal(classDetails.students.length, role === 'teacher' ? 12 : 1);
      await api('/classes/' + ownClass + '/associations', { status: 403 });
    });
  }
  if (role === 'teacher') {
    await check('Teacher can record attendance and sees assigned-class report totals', async () => {
      assert.equal((await api('/reports/core')).data.counts.classes, 1);
      await api('/attendance', { method: 'POST', body: { student_id: fixture.ownStudent, date: today, status: 'present' }, status: [200, 201] });
    });
  }
  if (role === 'staff') {
    await check('Staff can create a task and open the library catalogue', async () => {
      await api('/tasks', { method: 'POST', body: { title: 'QA library inventory check' }, status: [200, 201] });
      await api('/library/books');
      await api('/students', { status: 403 });
    });
  }
  if (role === 'driver') {
    await check('Driver sees only their profile and can access transport', async () => {
      await api('/drivers/' + fixture.driverProfile);
      assert.equal((await api('/drivers')).meta.total, 1);
      if (fixture.otherDriver) await api('/drivers/' + fixture.otherDriver, { status: [403, 404] });
      assert.equal((await api('/dashboard/driver/metrics')).data.profile_count, 1);
      await api('/transport/routes');
      await api('/transport/routes', { method: 'POST', body: { route_name: 'QA Forbidden' }, status: 403 });
    });
  }
  if (role === 'student') {
    await check('Student can submit their own published assignment', () => api('/assignments/' + fixture.assignment + '/submit', {
      method: 'POST', body: { student_id: fixture.ownStudent, submission_text: 'QA role acceptance' }, status: [200, 201],
    }));
  }
  if (role === 'student' || role === 'parent') {
    await check('Learner and parent can read linked attendance but cannot change it', async () => {
      await api('/attendance?student_id=' + fixture.ownStudent);
      await api('/attendance', { method: 'POST', body: { student_id: fixture.ownStudent, date: today, status: 'absent' }, status: 403 });
    });
  }
  return checks;
}
