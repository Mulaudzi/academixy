const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

async function main() {
  const {base, tokens, assignmentReview, schoolNotices, announcementTargeting, ownerWorkflowsOnly, guardianRequestsOnly, governanceOnly} = JSON.parse(readFileSync(0, 'utf8'));
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Loopback fixture required');
  const browser = await chromium.launch({channel: 'chrome', args: ['--disable-background-networking']});
  const external = new Set();
  const responses = [];
  let fixtureFrames = 0;
  async function signedIn(token, path = '/dashboard/classroom', heading = 'Classroom', viewport) {
    const context = await browser.newContext({acceptDownloads: true, viewport});
    await context.addInitScript(({origin, value}) => {
      if (location.origin === origin) localStorage.setItem('auth_token', value);
    }, {origin: base, value:token});
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === base) return route.continue();
      if (url.origin === 'https://8x8.vc' && route.request().isNavigationRequest()) {
        fixtureFrames++;
        return route.fulfill({body:'<!doctype html><title>Simulated Jitsi iframe</title>',contentType:'text/html'});
      }
      external.add(url.hostname);
      return route.abort();
    });
    if (schoolNotices) {
      for (const key of ['getting-started', 'student-quick-start']) {
        const saved = await context.request.put(base + '/api/tutorials/progress', {
          headers: {Authorization: 'Bearer ' + token},
          data: {tutorial_key:key, step:0, status:'skipped'},
        });
        assert.equal(saved.status(), 200);
      }
    }
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin === base && url.pathname.startsWith('/api/')) responses.push([url.pathname,response.status()]);
    });
    await page.goto(base+path, {waitUntil:'domcontentloaded'});
    const skipTour = page.getByRole('button',{name:'Not now',exact:true});
    if (await skipTour.waitFor({timeout:3000}).then(() => true, () => false)) await skipTour.click();
    await page.getByRole('heading',{name:heading,exact:true}).waitFor();
    return page;
  }
  try {
    if (governanceOnly) {
      const secondary = await signedIn(tokens.secondaryOwner, '/dashboard', 'Settings', {width:390,height:844});
      await secondary.getByRole('heading',{name:'Set up your school'}).waitFor();
      await secondary.locator('article').filter({hasText:'Roles and permissions'}).getByRole('link',{name:'Open this setup area'}).click();
      await secondary.getByRole('heading',{name:'Custom school roles'}).waitFor();
      await secondary.getByRole('button',{name:'Use staff defaults'}).click();
      await secondary.locator('input[type=checkbox]:checked').first().waitFor();
      await secondary.getByRole('button',{name:'Setup',exact:true}).click();
      const checklist=secondary.getByRole('checkbox');
      await checklist.first().waitFor();
      for (const item of await checklist.all()) {
        if (await item.isChecked()) continue;
        const saved = secondary.waitForResponse(response => response.url() === base + '/api/school-governance/setup-area');
        await item.click();
        assert.equal((await saved).status(), 200);
      }
      await secondary.getByRole('button',{name:'Finish setup'}).click();
      await secondary.getByText('School setup is complete.',{exact:false}).waitFor();

      const owner = await signedIn(tokens.owner, '/dashboard/settings?tab=roles', 'Settings');
      await owner.getByLabel('Role name').fill('Chrome approval fixture');
      await owner.getByRole('button',{name:'Use staff defaults'}).click();
      const created = owner.waitForResponse(response=>response.url()===base+'/api/role-management/roles' && response.status()===201);
      await owner.getByRole('button',{name:'Create role',exact:true}).click();
      const code = (await (await created).json()).data.role_code;
      const setRule = await owner.request.put(base+'/api/school-governance/rule',{
        headers:{Authorization:'Bearer '+tokens.owner},data:{action:'roles.archive',minimum_role:'master'},
      });
      assert.equal(setRule.status(),200);
      const request = await owner.request.delete(base+'/api/role-management/roles/'+code,
        {headers:{Authorization:'Bearer '+tokens.facilitator}});
      assert.equal(request.status(),409);

      const approver = await signedIn(tokens.governanceMaster, '/dashboard/settings?tab=approvals', 'Settings');
      const pending = approver.getByRole('article').filter({hasText:'Chrome approval fixture'});
      await pending.waitFor();
      await pending.getByLabel('Approval password',{exact:true}).fill('fixture-approval-secret');
      await pending.getByRole('button',{name:'Approve',exact:true}).click();
      await approver.getByText(/Approved. The requester can retry/).waitFor();
      const saved=await owner.request.delete(base+'/api/role-management/roles/'+code,
        {headers:{Authorization:'Bearer '+tokens.facilitator}});
      assert.equal(saved.status(),200);
      console.log(JSON.stringify({owner_setup:true,role_defaults:true,approval_browser:true}));
      return;
    }
    if (guardianRequestsOnly) {
      const guardian = await signedIn(tokens.guardian, '/dashboard/school-inbox', 'School inbox', {width:390,height:844});
      await guardian.getByRole('button',{name:'Guardian requests',exact:true}).click();
      const learners = guardian.getByLabel('Learner',{exact:true});
      await learners.waitFor();
      assert.deepEqual(await learners.locator('option').allTextContents(),['Choose a learner','First Learner Test']);
      await learners.selectOption({label:'First Learner Test'});
      await guardian.getByLabel('Absence date',{exact:true}).fill('2026-12-02');
      await guardian.getByLabel('Absence note',{exact:true}).fill('Browser fixture absence');
      await guardian.getByRole('button',{name:'Submit request',exact:true}).click();
      await guardian.getByText('Browser fixture absence',{exact:true}).waitFor();
      await guardian.getByLabel('Learner',{exact:true}).selectOption({label:'First Learner Test'});
      await guardian.getByLabel('Request type',{exact:true}).selectOption('contact');
      await guardian.getByLabel('New contact phone',{exact:true}).fill('012 555 0199');
      await guardian.getByRole('button',{name:'Submit request',exact:true}).click();
      await guardian.getByText(/012 555 0199/).waitFor();

      const unrelated = await signedIn(tokens.groupGuardian, '/dashboard/school-inbox', 'School inbox');
      await unrelated.getByRole('button',{name:'Guardian requests',exact:true}).click();
      await unrelated.getByText('No guardian requests yet.',{exact:true}).waitFor();
      assert.deepEqual(await unrelated.getByLabel('Learner',{exact:true}).locator('option').allTextContents(),
        ['Choose a learner','Club Learner Test']);

      const staff = await signedIn(tokens.facilitator, '/dashboard/school-inbox', 'School inbox');
      await staff.getByRole('button',{name:'Guardian requests',exact:true}).click();
      for (const details of ['Browser fixture absence','012 555 0199']) {
        const request = staff.getByRole('article').filter({hasText:details});
        await request.getByLabel('Decision',{exact:true}).selectOption('approved');
        await request.getByRole('button',{name:'Save review',exact:true}).click();
        await request.getByText(/· Approved$/).waitFor();
      }
      await guardian.getByRole('button',{name:'Refresh requests',exact:true}).click();
      for (const details of ['Browser fixture absence','012 555 0199']) {
        await guardian.getByRole('article').filter({hasText:details}).getByText(/· Approved$/).waitFor();
      }
      console.log(JSON.stringify({chrome:true, guardian_requests:true, blocked_external_origins:external.size}));
      return;
    }
    if (!ownerWorkflowsOnly) {
      const host = await signedIn(tokens.facilitator);
      await host.getByRole('link',{name:'Watch video'}).waitFor();
      await host.getByLabel('Show resources').selectOption('pdf');
      await host.getByRole('button',{name:'Download PDF',exact:true}).waitFor();
      assert.equal(await host.getByRole('link',{name:'Watch video'}).count(),0);
      await host.getByRole('searchbox',{name:'Search library'}).fill('unmatched example');
      await host.getByRole('status').filter({hasText:'No matching resources.'}).waitFor();
      await host.getByRole('searchbox',{name:'Search library'}).clear();
      await host.getByLabel('Show resources').selectOption('all');
      await host.getByRole('link',{name:'Watch video'}).waitFor();
      const [pdf] = await Promise.all([
        host.waitForEvent('download'),
        host.getByRole('button',{name:'Download PDF',exact:true}).click(),
      ]);
      assert.equal(pdf.suggestedFilename(),'Worksheet.pdf');
      await host.getByLabel('Class title').fill('Browser Test Room');
      await host.getByRole('button',{name:'Start live class'}).click();
      await host.locator('iframe[title="Jitsi live classroom"]').waitFor();
      const learner = await signedIn(tokens.peer);
      const room = learner.getByRole('listitem').filter({hasText:'Browser Test Room'});
      await room.getByRole('button',{name:'Join class'}).click();
      await learner.locator('iframe[title="Jitsi live classroom"]').waitFor();
      assert.equal(await learner.getByRole('button',{name:'Remove and block re-entry'}).count(),0);
      const target = host.getByRole('listitem').filter({hasText:'Second Learner'});
      await target.getByRole('button',{name:'Remove and block re-entry'}).click();
      const dialog = host.getByRole('alertdialog');
      await dialog.getByRole('button',{name:'Remove and block re-entry'}).click();
      await host.getByText(/Jitsi enforcement is pending/).waitFor();
      await learner.getByRole('button',{name:'Leave class'}).click();
      await room.getByRole('button',{name:'Join class'}).click();
      await learner.getByText('You were removed from this classroom').waitFor();
      assert.equal(fixtureFrames,2);
      if (assignmentReview) {
        await host.goto(base + '/dashboard/assignments');
        await host.getByRole('row').filter({hasText:'Synthetic assignment'}).getByRole('button',{name:'Review submissions'}).click();
        const review = host.getByRole('dialog');
        await review.getByRole('heading',{name:'Marking rubric'}).waitFor();
        await review.getByRole('button',{name:'Marked (1)',exact:true}).click();
        const [assignmentPdf] = await Promise.all([
          host.waitForEvent('download'),
          review.getByRole('button',{name:/Download PDF for First Learner/}).click(),
        ]);
        assert.equal(assignmentPdf.suggestedFilename(),'assignment-submission.pdf');
        await review.getByRole('button',{name:'Needs marking (1)',exact:true}).click();
        assert.equal(await review.getByRole('button',{name:/Download PDF for First Learner/}).count(),0);
        await review.getByRole('spinbutton',{name:/Marks for Second Learner/}).fill('17');
        await review.getByRole('button',{name:'Save grade',exact:true}).click();
        await review.getByText('All submissions have been marked.').waitFor();
        await review.getByRole('button',{name:'Marked (2)',exact:true}).waitFor();
      }
      if (schoolNotices) {
        const publisher = await signedIn(tokens.assignedTeacher, '/dashboard/school-inbox', 'School inbox');
        await publisher.getByRole('heading',{name:'Publish a trip permission slip'}).waitFor();
        await publisher.locator('select[name=class_code]').selectOption({label:'Test class'});
        await publisher.getByLabel('Trip title').fill('Science centre');
        await publisher.getByLabel('Trip date').fill('2099-10-20');
        await publisher.getByLabel('Reply by').fill('2099-10-18');
        await publisher.getByLabel('Trip details').fill('Please bring a packed lunch.');
        await publisher.getByRole('button',{name:'Publish permission slip'}).click();
        await publisher.getByText('Permission slip published.').waitFor();
        const guardian = await signedIn(tokens.guardian, '/dashboard', /^Welcome back/, {width:390,height:844});
        const due = guardian.getByRole('heading',{name:'Replies due',exact:true}).locator('..').locator('..');
        const replyLink = due.getByRole('link',{name:/Review permission slip for First Learner.*Science centre/});
        await replyLink.waitFor();
        assert.equal(await due.getByText('Second Learner', {exact:false}).count(),0);
        await guardian.getByRole('heading',{name:'Upcoming trips',exact:true}).waitFor();
        await guardian.getByRole('heading',{name:'Latest notices',exact:true}).waitFor();
        const homeWidths = await guardian.evaluate(() => ({
          window: window.innerWidth, document: document.documentElement.scrollWidth,
          overflow: [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 1)
            .slice(0, 12).map(el => [el.tagName, String(el.className), Math.round(el.getBoundingClientRect().right)]),
        }));
        assert.ok(homeWidths.document <= homeWidths.window, JSON.stringify(homeWidths));
        await replyLink.click();
        const item = guardian.getByRole('article').filter({hasText:'Science centre'});
        await item.waitFor();
        await item.and(guardian.locator(':focus')).waitFor();
        assert.equal(await item.getByText('Second Learner', {exact:false}).count(),0);
        await guardian.getByRole('button',{name:'Calendar',exact:true}).click();
        await guardian.getByRole('listitem').filter({hasText:'Science centre'}).waitFor();
        assert.equal(await guardian.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),true);
        await guardian.getByRole('button',{name:'Notices',exact:true}).click();
        await item.getByLabel('Trip permission').selectOption('declined');
        await item.getByRole('button',{name:'Send response'}).click();
        await item.getByText(/Permission declined/).waitFor();
        await publisher.getByRole('article').filter({hasText:'Science centre'}).getByRole('button',{name:'View responses'}).click();
        await publisher.getByText('1 outstanding',{exact:true}).waitFor();
        await publisher.getByRole('listitem').filter({hasText:'Second Learner'})
          .getByText('No linked guardian account', {exact:true}).waitFor();
        await guardian.goto(base + '/dashboard');
        await due.getByText('No replies due.', {exact:true}).waitFor();
        const leader = await signedIn(tokens.facilitator, '/dashboard/school-inbox', 'School inbox');
        const staffSlip = leader.getByRole('article').filter({hasText:'Science centre'});
        await staffSlip.getByRole('button',{name:'View responses'}).click();
        const learnerRow = staffSlip.getByRole('listitem').filter({hasText:'First Learner'});
        await learnerRow.getByText('Correct response',{exact:true}).click();
        await learnerRow.getByLabel('Correction reason').fill('Guardian confirmed by phone');
        await learnerRow.getByRole('button',{name:'Save correction'}).click();
        await leader.getByText('Correction recorded.',{exact:true}).waitFor();
        await learnerRow.getByText('Approved',{exact:true}).waitFor();
        await learnerRow.getByRole('button',{name:'Response history'}).click();
        await learnerRow.getByText(/Original response: declined/).waitFor();
        await learnerRow.getByText('Guardian confirmed by phone',{exact:true}).waitFor();
        await staffSlip.getByText('Cancel this trip',{exact:true}).click();
        await staffSlip.getByLabel('Cancellation reason').fill('Transport unavailable');
        await staffSlip.getByRole('button',{name:'Confirm cancellation'}).click();
        await staffSlip.getByText('Trip cancelled.',{exact:true}).waitFor();
        await staffSlip.getByText('No response before cancellation',{exact:true}).waitFor();
        await guardian.goto(base + '/dashboard/school-inbox');
        await item.getByText('Trip cancelled.',{exact:true}).waitFor();
        await item.getByText(/Transport unavailable/).waitFor();
        assert.equal(await item.getByRole('button',{name:'Send response'}).count(),0);
        await guardian.getByRole('button',{name:'Calendar',exact:true}).click();
        await guardian.getByText('No upcoming trips.',{exact:true}).waitFor();

      }
      if (announcementTargeting) {
        const lead = await signedIn(tokens.facilitator, '/dashboard/school-inbox', 'School inbox');
        await lead.getByRole('button',{name:'Announcements',exact:true}).click();
        for (const spec of [
          { audience: 'grade', target: '#announcement-grade', label: 'Grade 6', title: 'Grade browser notice' },
          { audience: 'group', target: '#announcement-group', label: 'Robotics Club', title: 'Group browser notice' },
          { audience: 'school', title: 'School browser notice' },
        ]) {
          await lead.locator('#announcement-audience').selectOption(spec.audience);
          if (spec.target) await lead.locator(spec.target).selectOption({label:spec.label});
          await lead.getByLabel('Title',{exact:true}).fill(spec.title);
          await lead.getByLabel('Message',{exact:true}).fill('Published through the school inbox.');
          if (spec.audience === 'grade') {
            await lead.getByLabel('PDF attachment (up to 2 MB)').setInputFiles({
              name:'fixture.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4\n%%EOF\n'),
            });
          }
          await lead.getByRole('button',{name:'Publish announcement'}).click();
          await lead.getByRole('heading',{name:spec.title,exact:true}).waitFor();
        }
        await lead.locator('#announcement-audience').selectOption('school');
        await lead.getByLabel('Publish later (local time)').fill('2099-01-01T12:00');
        await lead.getByLabel('Title',{exact:true}).fill('Scheduled browser notice');
        await lead.getByLabel('Message',{exact:true}).fill('A future announcement.');
        await lead.getByRole('button',{name:'Publish announcement'}).click();
        const scheduled = lead.getByRole('article').filter({hasText:'Scheduled browser notice'});
        await scheduled.getByText(/Scheduled for/).waitFor();
        assert.equal(await scheduled.getByRole('button',{name:'Acknowledge'}).count(),0);
        const gradeGuardian = await signedIn(tokens.guardian, '/dashboard/school-inbox', 'School inbox', {width:390,height:844});
        await gradeGuardian.getByRole('button',{name:'Announcements',exact:true}).click();
        await gradeGuardian.getByRole('heading',{name:'Grade browser notice',exact:true}).waitFor();
        await gradeGuardian.getByRole('heading',{name:'School browser notice',exact:true}).waitFor();
        assert.equal(await gradeGuardian.getByRole('heading',{name:'Group browser notice',exact:true}).count(),0);
        assert.equal(await gradeGuardian.getByRole('button',{name:'Publish announcement'}).count(),0);
        assert.equal(await gradeGuardian.getByRole('heading',{name:'Scheduled browser notice',exact:true}).count(),0);
        const gradeArticle = gradeGuardian.getByRole('article').filter({hasText:'Grade browser notice'});
        const [attachment] = await Promise.all([
          gradeGuardian.waitForEvent('download'), gradeArticle.getByRole('button',{name:'Download attachment'}).click(),
        ]);
        assert.equal(attachment.suggestedFilename(), 'Grade browser notice.pdf');
        assert.match(readFileSync(await attachment.path(), 'utf8'), /^%PDF-1\.4/);
        await gradeArticle.getByRole('button',{name:'Acknowledge',exact:true}).click();
        await gradeArticle.getByText(/^Acknowledged /).waitFor();
        await lead.getByRole('button',{name:'Refresh announcements'}).click();
        const leadGrade = lead.getByRole('article').filter({hasText:'Grade browser notice'});
        await leadGrade.getByText('Acknowledged by 1 recipient').waitFor();
        await leadGrade.getByRole('button',{name:'View acknowledgements'}).click();
        await leadGrade.getByRole('listitem').filter({hasText:/Fixture Guardian Test/}).waitFor();
        const groupLearner = await signedIn(tokens.groupLearner, '/dashboard/school-inbox', 'School inbox');
        await groupLearner.getByRole('heading',{name:'Group browser notice',exact:true}).waitFor();
        await groupLearner.getByRole('heading',{name:'School browser notice',exact:true}).waitFor();
        assert.equal(await groupLearner.getByRole('heading',{name:'Grade browser notice',exact:true}).count(),0);
        const outsider = await signedIn(tokens.outsider, '/dashboard/school-inbox', 'School inbox');
        await outsider.getByRole('heading',{name:'Other school update',exact:true}).waitFor();
        assert.equal(await outsider.getByText(/browser notice/i).count(),0);
      }
    }
    const owner = await signedIn(tokens.owner, '/communications/profile-setup', 'School setup');
    await owner.getByRole('button',{name:'Configure branding'}).click();
    await owner.getByLabel('School name',{exact:true}).fill('Owner school profile QA');
    await owner.getByLabel('School phone',{exact:true}).fill('012 555 0112');
    await owner.getByRole('button',{name:'Save school settings'}).click();
    await owner.getByText('School profile, branding and navigation defaults are now applied.').waitFor();
    await owner.reload();
    await owner.getByLabel('School name',{exact:true}).waitFor();
    assert.equal(await owner.getByLabel('School name',{exact:true}).inputValue(),'Owner school profile QA');
    assert.equal(await owner.getByLabel('School phone',{exact:true}).inputValue(),'012 555 0112');
    const viewer = await signedIn(tokens.viewOnlyMaster, '/dashboard/settings?tab=school', 'Settings');
    await viewer.getByText('Your membership in this school is read only. You can view the school profile.').waitFor();
    await viewer.getByLabel('School name',{exact:true}).waitFor();
    assert.equal(await viewer.getByLabel('School name',{exact:true}).inputValue(),'Other Synthetic School');
    assert.equal(await viewer.getByLabel('School name',{exact:true}).isDisabled(),true);
    assert.equal(await viewer.getByRole('button',{name:'Save school settings'}).count(),0);
    // Exercise the existing synthetic Owner preview directly to retain its read-only coverage.
    const issued = await owner.context().request.post(base + '/api/auth/test-role', {
      headers:{Authorization:'Bearer ' + tokens.owner}, data:{role:'owner'},
    });
    assert.equal(issued.status(),200);
    const {data:previewSession} = await issued.json();
    await owner.evaluate(token => sessionStorage.setItem('academixy_school_test_token', token), previewSession.token);
    await owner.reload({waitUntil:'domcontentloaded'});
    await owner.getByText(/^Read-only school test role/).waitFor();
    await owner.goto(base + '/dashboard/grades', {waitUntil:'domcontentloaded'});
    await owner.getByRole('cell', {name:/First Learner Test/}).waitFor();
    const average = owner.getByText('Average Grade',{exact:true}).locator('..');
    assert.match(await average.innerText(), /^65\.0%/);
    for (const format of ['csv', 'pdf']) {
      await owner.getByRole('button', {name:'Export',exact:true}).click();
      const [file] = await Promise.all([
        owner.waitForEvent('download'),
        owner.getByRole('menuitem', {name:'Export as ' + format.toUpperCase()}).click(),
      ]);
      assert(file.suggestedFilename().endsWith('.'+format));
      const bytes = readFileSync(await file.path());
      if (format === 'pdf') assert.equal(bytes.subarray(0,5).toString(), '%PDF-');
      else assert(bytes.toString().includes('Student Name') && bytes.toString().includes('First Learner Test')
        && !bytes.toString().includes('Other Learner Test'));
    }
    const viewport = owner.viewportSize();
    await owner.setViewportSize({width:390,height:844});
    for (const [route, label] of [['events','Event'],['attendance','Attendance']]) {
      await owner.goto(base + '/dashboard/' + route, {waitUntil:'domcontentloaded'});
      await owner.getByRole('button',{name:'Preview ' + label + ' form'}).click();
      const dialog = owner.getByRole('dialog',{name:'Preview ' + label});
      assert.match(await dialog.innerText(), /Exit the school test role to save a record/);
      assert.equal(await dialog.getByRole('button',{name:'Save',exact:true}).count(),0);
      if (route === 'events') {
        const hint = dialog.getByText('Use a short, recognizable title.', {exact:true});
        await hint.waitFor();
        const [hintBox, dialogBox] = await Promise.all([hint.boundingBox(),dialog.boundingBox()]);
        assert(hintBox.x >= dialogBox.x && hintBox.x + hintBox.width <= dialogBox.x + dialogBox.width);
        await dialog.getByLabel('Title',{exact:true}).fill('Preview only event');
      } else {
        await dialog.getByLabel('Status',{exact:true}).selectOption('present');
      }
      await dialog.getByRole('button',{name:'Close preview'}).click();
    }
    for (const [route, label] of [
      ['students','Learner'], ['teachers','Teacher'], ['parents','Parent'], ['staff','Staff'],
      ['classes','Class'], ['subjects','Subject'], ['timetable','Timetable'], ['exams','Exam'],
      ['assignments','Assignment'], ['library','Library'],
    ]) {
      await owner.goto(base + '/dashboard/' + route, {waitUntil:'domcontentloaded'});
      await owner.getByRole('button',{name:/^Preview .+ form$/}).click();
      const preview = owner.getByRole('dialog',{name:/^Preview /});
      await preview.getByText('You can try the form here. Exit the school test role to save a record.').waitFor();
      assert.equal(await preview.getByRole('button',{name:'Save',exact:true}).count(),0, label);
      await preview.getByRole('button',{name:'Close preview'}).click();
    }
    await owner.setViewportSize(viewport);
    await owner.goto(base + '/dashboard/students', {waitUntil:'domcontentloaded'});
    await owner.getByRole('button',{name:'Test role',exact:true}).click();
    const [returned] = await Promise.all([
      owner.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me' && response.status()===200),
      owner.getByRole('menuitem',{name:'Owner (full school access)',exact:true}).click(),
    ]);
    const {data:currentOwner} = await returned.json();
    assert.equal(currentOwner.role,'owner');
    assert.equal(currentOwner.school_test_role_active,false);
    assert.equal(new URL(owner.url()).pathname,'/dashboard/students');
    await owner.getByRole('button',{name:/^Add (Learner|Student)$/}).waitFor();
    for (const [route, label] of [['events','Event'],['attendance','Attendance']]) {
      await owner.goto(base + '/dashboard/' + route, {waitUntil:'domcontentloaded'});
      await owner.getByRole('button',{name:'Add ' + label,exact:true}).click();
      const dialog = owner.getByRole('dialog',{name:'Add ' + label});
      if (route === 'events') {
        await dialog.getByLabel('Title',{exact:true}).fill('Fixture saved event');
        await dialog.getByLabel('Start date',{exact:true}).fill('2026-01-22');
      } else {
        await dialog.getByLabel('Student',{exact:true}).selectOption({label:'First Learner Test'});
        await dialog.getByLabel('Date',{exact:true}).fill('2026-01-22');
        await dialog.getByLabel('Status',{exact:true}).selectOption('present');
      }
      const [saved] = await Promise.all([
        owner.waitForResponse(response => new URL(response.url()).pathname === '/api/' + route
          && response.request().method() === 'POST'),
        dialog.getByRole('button',{name:'Save',exact:true}).click(),
      ]);
      assert([200, 201].includes(saved.status()), route + ' must save outside test mode');
      await dialog.waitFor({state:'hidden'});
    }
    await owner.goto(base + '/dashboard/students', {waitUntil:'domcontentloaded'});
    await owner.getByRole('button',{name:/^Add (Learner|Student)$/}).click();
    const addLearner = owner.getByRole('dialog',{name:/^Add (Learner|Student)$/});
    await addLearner.getByLabel('First name',{exact:true}).fill('Kamo');
    await addLearner.getByLabel('Last name',{exact:true}).fill('Fixture Learner');
    const [learnerSaved] = await Promise.all([
      owner.waitForResponse(response => new URL(response.url()).pathname === '/api/students'
        && response.request().method() === 'POST'),
      addLearner.getByRole('button',{name:'Save',exact:true}).click(),
    ]);
    assert.equal(learnerSaved.status(),201);
    await owner.getByRole('row',{name:/Kamo.*Fixture Learner/}).waitFor();
    console.log(JSON.stringify({chrome:true, owner_school_profile:true, owner_test_workflows:true, owner_learner_actions:true, school_notices:!!schoolNotices&&!ownerWorkflowsOnly, announcement_targeting:!!announcementTargeting&&!ownerWorkflowsOnly, jitsi_frames:fixtureFrames, assignment_review:!!assignmentReview, blocked_external_origins:external.size}));
  } catch (error) {
    console.error(JSON.stringify({fixture_responses:responses, blocked_external_origins:[...external]}));
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error instanceof Error ? error.stack : 'Fixture failed');
  process.exitCode = 1;
});
