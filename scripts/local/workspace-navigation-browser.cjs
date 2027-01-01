const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const { base, tokens, access, outsideSchool, outsideStudent, testOnly, transitionsOnly, writeRoles } = JSON.parse(fs.readFileSync(0, 'utf8'));
const tokenByRole = {
  owner: 'owner', master: 'governanceMaster', admin: 'facilitator', developer: 'navigationDeveloper',
  teacher: 'assignedTeacher', staff: 'navigationStaff', driver: 'navigationDriver', student: 'learner', parent: 'guardian',
};
const app = fs.readFileSync(path.resolve(__dirname, '../../src/App.tsx'), 'utf8');
const routes = [...app.matchAll(/<Route path="(\/(?:dashboard|communications)[^"]*)"/g)].map(match => match[1]);
assert.equal(new Set(routes).size, routes.length);

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] });
  const counts = { sessions: 0, sidebar_links: 0, direct_routes: 0, test_switches: 0, refreshes: 0 };
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    const nav = page.getByRole('navigation', { name: 'School workspace navigation' });
    const unexpected = [];
    page.on('pageerror', error => unexpected.push(error.message));
    const sessionResponses = [];
    page.on('response', response => {
      if (response.url().startsWith(base + '/api/auth/me')) sessionResponses.push(response.status());
    });
    async function waitForWorkspace() {
      try { await nav.waitFor(); }
      catch (error) {
        const location = new URL(page.url());
        console.error(JSON.stringify({ path: location.pathname, profileResponses: sessionResponses.slice(-4),
          headings: await page.getByRole('heading').allTextContents(), errors: unexpected.slice(-4) }));
        throw error;
      }
    }

    async function session(token) {
      await page.goto(base + '/login?sso=failed&reason=flow_expired', { waitUntil: 'domcontentloaded' });
      await page.evaluate(value => {
        localStorage.setItem('auth_token', value);
        localStorage.setItem('academixy_user', JSON.stringify({
          id: 1, role: 'owner', school_id: 1, navigation: { version: 1, role: 'owner', school_id: 1,
            test_role: false, pages: ['/dashboard/developer'], actions: ['create:/events'] },
        }));
        sessionStorage.removeItem('academixy_school_test_token');
        for (let id = 1; id <= 40; id++) sessionStorage.setItem('academixy-school-setup-deferred:' + id + ':1', 'true');
      }, token);
      await dismissTutorials(token);
      await page.goto(base + '/dashboard', { waitUntil: 'domcontentloaded' });
      await waitForWorkspace();
    }

    async function dismissTutorials(token) {
      for (const tutorial_key of ['getting-started', 'student-quick-start']) {
        const response = await page.request.put(base + '/api/tutorials/progress', {
          data: { tutorial_key, step: 0, status: 'skipped' }, headers: { Authorization: 'Bearer ' + token },
        });
        assert.equal(response.status(), 200);
      }
    }

    async function activateRole(role) {
      await page.getByRole('button', { name: 'Test role', exact: true }).click();
      const options = page.getByRole('menuitem');
      const labels = { owner: writeRoles ? 'Owner' : 'Owner preview (read only)', master: 'Master', admin: 'Admin',
        developer: 'Developer', teacher: 'Teacher', staff: 'Staff', driver: 'Driver', student: 'Student', parent: 'Parent' };
      const option = options.filter({ hasText: labels[role] }).first();
      await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), option.click()]);
      await waitForWorkspace();
      if (writeRoles) {
        await page.getByRole('button',{name:'Return to Owner access',exact:true}).waitFor();
        assert.equal(await page.getByText(/Read-only school test role/).count(),0);
      } else assert.match(await page.locator('main').innerText(), /Read-only school test role/);
      counts.test_switches++;
    }

    async function verify(profile) {
      console.error("Checking " + (profile.test_role ? "test " : "normal ") + profile.role);
      const { pages, actions } = profile;
      for (let depth = 0; depth < 8; depth++) {
        const collapsed = nav.locator('button[aria-expanded="false"]');
        if (await collapsed.count() === 0) break;
        const groups = await collapsed.all();
        for (const group of groups.reverse()) {
          const id = await group.getAttribute('aria-label');
          const button = nav.getByRole('button', { name: id, exact: true });
          if (await button.getAttribute('aria-expanded') === 'false') await button.click();
        }
      }
      assert.equal(await nav.locator('button[aria-expanded="false"]').count(), 0);
      const links = await nav.getByRole('link').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
      assert.equal(new Set(links).size, links.length);
      assert.ok(links.every(href => pages.includes(href)), `Out-of-policy link in ${profile.role}`);
      assert.equal(await nav.locator('li').filter({ hasNot: page.locator('a, button') }).count(), 0);
      const sidebarPages = pages.filter(href => !/\/:id$|\/\d+$/.test(href)
        && !['/dashboard/analytics', '/dashboard/developer', '/dashboard/activity/full'].includes(href));
      for (const href of sidebarPages) assert.ok(links.includes(href), `${profile.role} missing ${href}`);
      counts.sidebar_links += links.length;

      const search = page.getByRole('searchbox', { name: 'Search workspace pages' });
      await search.fill('Alumni');
      assert.equal(await page.getByRole('list', { name: 'Workspace search results' }).getByRole('link').count(),
        Number(pages.includes('/dashboard/alumni')));
      await search.press('Escape');
      // Exercise the router as browser history does without repeatedly
      // reloading the entire JavaScript bundle.
      for (const route of routes) {
        const cases = route.endsWith('/:id') ? [
          ...pages.filter(value => value.startsWith(route.slice(0, -3)) && /\/\d+$/.test(value)),
          route.replace(':id', '99999999'),
        ] : route.endsWith('/:report') ? ['revenue','growth','health','private'].map(value => route.replace(':report', value)) : [route];
        for (const target of cases) {
          const expectedAllowed = pages.includes(target) || (route.endsWith('/:id') && pages.includes(route));
          let expectedPath = expectedAllowed ? target === '/dashboard/analytics' ? target + '/growth' : target : '/dashboard';
          if (expectedAllowed && target.endsWith('-profile')) {
            const token = await page.evaluate(() => sessionStorage.getItem('academixy_school_test_token') ?? localStorage.getItem('auth_token'));
            const type = target.split('/').at(-1).replace('-profile', '');
            const response = await page.request.get(base + '/api/auth/profile-entity?type=' + type,
              { headers: { Authorization: 'Bearer ' + token } });
            assert.equal(response.status(), 200);
            expectedPath = (await response.json()).data.path;
          }
          await page.evaluate(href => {
            history.pushState(null, '', href);
            dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
          }, target);
          await page.waitForURL(url => url.pathname === expectedPath);
          await waitForWorkspace();
          if (expectedAllowed && pages.includes(target) && /\/dashboard\/(events|attendance)$/.test(target)) {
            await page.locator('main h1').getByText(target.endsWith('/events') ? 'Events' : 'Attendance', { exact: true }).waitFor({ state: 'attached' });
            const endpoint = target.replace('/dashboard', '');
            const primary = endpoint === '/events' ? 'Add Event' : 'Add Attendance';
            assert.equal(await page.locator('main button').getByText(primary, { exact: true }).count(),
              Number(actions.includes('create:' + endpoint)), `${profile.role} ${target}`);
          }
          if (expectedAllowed && target === '/dashboard/grades') {
            await page.locator('main h1').getByText('Grades', { exact: true }).waitFor({ state: 'attached' });
            assert.equal(await page.locator('main button').getByText('Export', { exact: true }).count(),
              Number(actions.includes('export:grades:csv')));
          }
          counts.direct_routes++;
        }
      }
      await page.goto(base + '/dashboard', { waitUntil: 'domcontentloaded' });
      await waitForWorkspace();
      if (profile.test_role) assert.match(await page.locator('main').innerText(), /Read-only school test role/);
      counts.refreshes++;
      counts.sessions++;
      console.error('Verified ' + (profile.test_role ? 'test ' : 'normal ') + profile.role);
    }
    if (writeRoles) {
      await session(tokens.owner);
      const eventPath = '/dashboard/events';
      for (const role of Object.keys(tokenByRole)) {
        await activateRole(role);
        const expected = access['test:' + role];
        const token = await page.evaluate(() => sessionStorage.getItem('academixy_school_test_token'));
        const current = await page.request.get(base + '/api/auth/me', { headers: { Authorization: 'Bearer ' + token } });
        assert.equal(current.status(), 200);
        const switched = (await current.json()).data;
        assert.equal(switched.role,role);
        assert.equal(switched.school_test_workspace_active,true);
        assert.equal(switched.school_test_role_active,true);
        assert.deepEqual([...switched.navigation.pages].sort(),[...expected.pages].sort());
        assert.equal(await nav.locator('a[href="/dashboard/activity/full"],a[href="/dashboard/communication-credits"]').count(),0);
        assert.equal(await nav.getByRole('button', { name: 'Developer Tools', exact: true }).count(), 0);
        await page.goto(base + eventPath, { waitUntil: 'domcontentloaded' });
        if (expected.pages.includes(eventPath)) {
          await waitForWorkspace();
          await page.getByRole('heading',{name:'Events',exact:true}).waitFor();
          assert.equal(new URL(page.url()).pathname,eventPath);
        } else {
          await page.getByRole('heading',{name:'You don’t have access to this page',exact:true}).waitFor();
          assert.equal(await page.getByRole('heading',{name:'Events',exact:true}).count(),0);
          assert.equal(await page.getByRole('button',{name:'Add Event',exact:true}).count(),0);
          await page.getByRole('link',{name:'Home',exact:true}).click();
          await waitForWorkspace();
          await page.waitForURL(base+'/dashboard');
        }
        const add = page.getByRole('button', { name: 'Add Event', exact: true });
        assert.equal(await add.count(), Number(expected.actions.includes('create:/events')), role);
        if (role === 'owner') {
          await page.getByRole('button',{name:'List',exact:true}).click();
          await add.click();
          const dialog = page.getByRole('dialog', { name: 'Add Event' });
          await dialog.locator('#core-title').fill('Chrome Test Role event');
          await dialog.locator('#core-start_date').fill('2030-01-01');
          await Promise.all([
            page.waitForResponse(response => response.url() === base + '/api/events' && response.request().method() === 'POST' && response.status() === 201),
            dialog.getByRole('button', { name: 'Save', exact: true }).click(),
          ]);
          await page.getByText('Chrome Test Role event', { exact: true }).waitFor();
          await page.reload({ waitUntil:'domcontentloaded' });
          await page.getByRole('button',{name:'List',exact:true}).click();
          await page.getByText('Chrome Test Role event',{exact:true}).waitFor();
        }
        counts.sessions++;
      }
      await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.getByRole('button', { name: 'Return to Owner access' }).click()]);
      await waitForWorkspace();
      assert.equal(await page.getByRole('button',{name:'Return to Owner access'}).count(),0);
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('academixy_school_test_token')),null);
      assert.equal(new URL(page.url()).pathname,'/dashboard');
      assert.deepEqual(unexpected, []);
      console.log(JSON.stringify({ sessions:counts.sessions, test_switches:counts.test_switches, owner_save:true, owner_return:true, page_errors:0 }));
      return;
    }
    if (!testOnly && !transitionsOnly) for (const role of Object.keys(tokenByRole)) {
      await session(tokens[tokenByRole[role]]);
      await verify(access['normal:' + role]);
    }
    await session(tokens.owner);
    for (const role of transitionsOnly ? ['parent'] : Object.keys(tokenByRole)) {
      await activateRole(role);
      if (!transitionsOnly) await verify(access['test:' + role]);
    }
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.getByRole('button', { name: 'Return to Owner access' }).click()]);
    await waitForWorkspace();
    await nav.getByRole('button', { name: 'People' }).click();
    await nav.getByRole('link', { name: 'Import school data' }).waitFor();
    await page.evaluate(() => sessionStorage.setItem('academixy_school_test_token', 'expired-fixture-preview'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Test role session unavailable' }).waitFor();
    assert.equal(await nav.count(), 0);
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.getByRole('button', { name: 'Return to my account' }).click()]);
    await waitForWorkspace();
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.getByLabel('School workspace', { exact: true }).selectOption(String(outsideSchool))]);
    await waitForWorkspace();
    assert.equal(await nav.getByRole('link', {name:'Import school data'}).count(), 0);
    const switchedToken = await page.evaluate(() => localStorage.getItem('auth_token'));
    await dismissTutorials(switchedToken);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForWorkspace();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const mobile = page.getByRole('navigation', { name: 'School workspace navigation' });
    await mobile.getByRole('link', { name: 'School Inbox', exact: true }).waitFor();
    assert.equal(await mobile.getByRole('button', { name: 'Developer Tools', exact: true }).count(), 0);
    await page.setViewportSize({ width: 1360, height: 900 });
    await session(tokens.viewOnlyMaster);
    await page.goto(base + '/dashboard/students/' + outsideStudent, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Student Profile', exact: true }).waitFor();
    await page.getByText('Other Learner Test', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /^(Edit Profile|Delete)$/ }).count(), 0);
    await page.goto(base + '/dashboard/settings?tab=roles', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Current roles', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /^(Create role|Assign role|Archive|Edit)$/ }).count(), 0);
    await page.getByRole('button', { name: 'Security', exact: true }).click();
    await page.getByLabel('Maximum session age (minutes)').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Save security settings' }).count(), 0);
    assert.deepEqual(unexpected, []);
    console.log(JSON.stringify({ ...counts, owner_return: true, preview_failure_closed: true, school_switch: true, mobile: true, read_only_controls: true, page_errors: 0 }));
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
