const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');

async function main() {
  const {base, tokens, assignmentReview, schoolNotices, announcementTargeting, ownerWorkflowsOnly, guardianRequestsOnly, governanceOnly, classCode, replyModesOnly, announcementsOnly, ownerActionsOnly, workspaceImprovements, liveClassOnly, testRoleClassroom, verifyLessonExit, academicWorkspace, verifyBranding, brandingSwitchOnly, school, outsideSchool} = JSON.parse(readFileSync(0, 'utf8'));
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Loopback fixture required');
  const browser = await chromium.launch({channel: 'chrome', args: ['--disable-background-networking']});
  const external = new Set();
  const responses = [];
  let fixtureFrames = 0;
  async function signedIn(token, path = '/dashboard/classroom', heading = 'Classroom', viewport) {
    const context = await browser.newContext({acceptDownloads: true, viewport, serviceWorkers: 'block'});
    const {user_id, school_id} = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    await context.addInitScript(({origin, value, setupKey, preserveSwitchedSession}) => {
      if (location.origin !== origin) return;
      if (!preserveSwitchedSession || !sessionStorage.getItem('academixy_branding_fixture_seeded')) {
        localStorage.setItem('auth_token', value);
        if (preserveSwitchedSession) sessionStorage.setItem('academixy_branding_fixture_seeded','true');
      }
      if (setupKey) sessionStorage.setItem(setupKey, 'true');
    }, {origin: base, value:token, preserveSwitchedSession:verifyBranding, setupKey:testRoleClassroom ? 'academixy-school-setup-deferred:'+user_id+':'+school_id : null});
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
    if (schoolNotices || academicWorkspace) {
      for (const key of ['getting-started', 'student-quick-start']) {
        const saved = await context.request.put(base + '/api/tutorials/progress', {
          headers: {Authorization: 'Bearer ' + token},
          data: {tutorial_key:key, step:0, status:'skipped'},
        });
        assert.equal(saved.status(), 200);
      }
    }
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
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
    if (verifyBranding) {
      const schoolAdmin = await signedIn(tokens.facilitator,'/dashboard/settings?tab=school','Settings');
      const selector = schoolAdmin.getByRole('combobox',{name:/Workspace colours/i});
      if (!await selector.isVisible()) await schoolAdmin.getByRole('button',{name:'School',exact:true}).click();
      try {
        await selector.waitFor();
      } catch (error) {
        console.error((await schoolAdmin.locator('main').innerText()).slice(0,1400));
        throw error;
      }
      const original = await schoolAdmin.request.get(base+'/api/settings/school/'+school,{
        headers:{Authorization:'Bearer '+tokens.facilitator}
      });
      assert.equal(original.status(),200);
      const rawSettings = (await original.json()).data.settings;
      const unrelated = raw => {
        const {branding,...other} = typeof raw==='string' ? JSON.parse(raw||'{}') : (raw??{});
        return other;
      };
      const failedWrite = async (id,data) => schoolAdmin.request.put(base+'/api/settings/school/'+id,{
        headers:{Authorization:'Bearer '+tokens.facilitator},data
      });
      assert.equal((await failedWrite(outsideSchool,{brand_mode:'school'})).status(),403);
      assert.equal((await failedWrite(school,{brand_primary:'rgb(1,2,3)'})).status(),422);
      if (!(await original.json()).data.school_type) {
        await schoolAdmin.locator('#setting-school-type').click();
        await schoolAdmin.getByRole('option',{name:'Primary school',exact:true}).click();
      }
      await selector.selectOption('school');
      for (const key of ['primary','secondary','accent']) {
        const value = {primary:'#513f88',secondary:'#f4edf9',accent:'#aa4664'}[key];
        await schoolAdmin.locator('#setting-brand_'+key).fill(value);
      }
      await schoolAdmin.getByRole('button',{name:'Save school settings',exact:true}).click();
      await schoolAdmin.getByText('School profile, branding and navigation defaults are now applied.',{exact:true}).waitFor();
      const saved = await schoolAdmin.request.get(base+'/api/settings/school/'+school,{
        headers:{Authorization:'Bearer '+tokens.facilitator}
      });
      const savedData = (await saved.json()).data;
      assert.equal(savedData.brand_mode,'school');
      assert.equal(savedData.brand_primary,'#513f88');
      assert.deepEqual(unrelated(savedData.settings),unrelated(rawSettings));
      const teacher = await signedIn(tokens.assignedTeacher,'/dashboard/classroom','Classroom');
      await teacher.locator('html[data-school-palette=custom]').waitFor({state:'attached'});
      async function checkTones(page) {
        const result = await page.evaluate(() => {
          const root = document.documentElement;
          const wasDark = root.classList.contains('dark');
          const pixel = document.createElement('canvas').getContext('2d');
          pixel.canvas.width = pixel.canvas.height = 1;
          function luminance(colour) {
            pixel.fillStyle = colour;
            pixel.fillRect(0,0,1,1);
            const rgb = Array.from(pixel.getImageData(0,0,1,1).data).slice(0,3).map(n=>n/255);
            const channels = rgb.map(n => n<=0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4);
            return channels[0]*0.2126 + channels[1]*0.7152 + channels[2]*0.0722;
          }
          function contrast(a,b) {
            const [higher,lower] = [luminance(a),luminance(b)].sort((x,y)=>y-x);
            return (higher+0.05)/(lower+0.05);
          }
          function sample(dark) {
            root.classList.toggle('dark',dark);
            const style = getComputedStyle(root);
            const read = key => 'hsl('+style.getPropertyValue(key).trim()+')';
            const primary = read('--primary');
            return {
              primary, button:contrast(primary,read('--primary-foreground')),
              link:contrast(read('--school-link'),dark?'#191919':'#fff'),
              menu:contrast(read('--sidebar-primary'),'#151515'),
              menuText:contrast(read('--sidebar-primary'),read('--sidebar-primary-foreground')),
            };
          }
          const light=sample(false), dark=sample(true);
          root.classList.toggle('dark',wasDark);
          return {light,dark};
        });
        assert.equal(result.light.primary,result.dark.primary);
        for (const theme of [result.light,result.dark]) {
          assert(theme.button>=4.5 && theme.link>=4.5 && theme.menu>=5.5 && theme.menuText>=4.5,JSON.stringify(theme));
        }
      }
      await checkTones(teacher);
      await teacher.goto(base,{waitUntil:'domcontentloaded'});
      await teacher.locator('main h1').waitFor();
      const authenticatedRole = await teacher.evaluate(async () => {
        const token = localStorage.getItem('auth_token');
        if (!token) return null;
        const result = await fetch('/api/auth/me',{headers:{Authorization:'Bearer '+token}});
        return result.ok ? (await result.json()).data.role : null;
      });
      assert.equal(authenticatedRole,'teacher');
      await teacher.locator('html[data-school-palette=custom]').waitFor({state:'detached'});
      const primaryColour = root => getComputedStyle(root).getPropertyValue('--primary').trim();
      const signedInPrimary = await teacher.locator('html').evaluate(primaryColour);
      const visitorContext = await browser.newContext({serviceWorkers:'block'});
      try {
        await visitorContext.route('**/*', route => new URL(route.request().url()).origin === base
          ? route.continue() : route.abort());
        const visitor = await visitorContext.newPage();
        await visitor.goto(base, {waitUntil:'domcontentloaded'});
        await visitor.locator('main h1').waitFor();
        const visitorPrimary = await visitor.locator('html').evaluate(primaryColour);
        assert.equal(signedInPrimary,visitorPrimary);
      } finally {
        await visitorContext.close();
      }
      const master = await signedIn(tokens.governanceMaster,'/dashboard','Welcome back, Fixture');
      await master.locator('html[data-school-palette=custom]').waitFor({state:'attached'});
      const schoolSwitch = master.getByRole('combobox',{name:'School workspace'});
      async function changeSchool(id) {
        await master.locator('main tbody tr').first().waitFor();
        await schoolSwitch.selectOption(String(id));
        const intro = master.getByRole('button',{name:'Not now',exact:true});
        if (id===outsideSchool && await intro.waitFor({timeout:7000}).then(()=>true,()=>false)) await intro.click();
        await master.getByRole('link',{name:(id===school?'Synthetic IEOSUIA School':'Other Synthetic School')+' home',exact:true}).waitFor();
        assert.equal(await schoolSwitch.inputValue(),String(id));
        const persistedSchool = await master.evaluate(async () => {
          const token = localStorage.getItem('auth_token');
          const result = await fetch('/api/auth/me',{headers:{Authorization:'Bearer '+token}});
          return result.ok ? (await result.json()).data.school_id : null;
        });
        assert.equal(Number(persistedSchool),id);
      }
      await changeSchool(outsideSchool);
      await master.locator('html[data-school-palette=custom]').waitFor({state:'detached'});
      await changeSchool(school);
      await master.locator('html[data-school-palette=custom]').waitFor({state:'attached'});
      await master.goto(base,{waitUntil:'domcontentloaded'});
      await master.locator('main h1').waitFor();
      await master.locator('html[data-school-palette=custom]').waitFor({state:'detached'});
      assert.equal(await master.locator('html').evaluate(primaryColour),signedInPrimary);

      if (brandingSwitchOnly) {
        const settings = await schoolAdmin.request.put(base+'/api/settings/school/'+school,{
          headers:{Authorization:'Bearer '+tokens.facilitator},data:{school_type:'university'},
        });
        assert.equal(settings.status(),200);
        const student = await signedIn(tokens.learner,'/dashboard/classes','Modules');
        await student.getByRole('link',{name:'My modules',exact:true}).waitFor();
        const educator = await signedIn(tokens.assignedTeacher,'/dashboard/classes','Courses');
        await educator.getByRole('link',{name:'My courses',exact:true}).waitFor();
        const audit = await schoolAdmin.request.get(base+'/api/dashboard/activity?limit=100',{
          headers:{Authorization:'Bearer '+tokens.facilitator},
        });
        assert.equal(audit.status(),200);
        assert((await audit.json()).data.some(row=>row.action==='school_colours_updated'
          && row.entity_type==='school' && String(row.record)===String(school)));
        console.log(JSON.stringify({school_switch_isolated:true,public_brand_after_switch:true,school_type_labels:true,branding_audited:true}));
        return;
      }

      const logos = {
        dark: ['#4b0b51'], pale: ['#ffd5ab'], monochrome: ['#ffffff','#000000','#808080'],
        multi: ['#3c5191','#de7c05','#186d60'],
      };
      for (const [name,colours] of Object.entries(logos)) {
        const base64 = await schoolAdmin.evaluate(colours => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 96;
          const ctx = canvas.getContext('2d');
          colours.forEach((color,index) => {
            ctx.fillStyle = color;
            ctx.fillRect(index*32,0,32,96);
          });
          return canvas.toDataURL('image/png').split(',')[1];
        },colours);
        await schoolAdmin.getByLabel('Consecutive recorded absences').fill('4');
        await schoolAdmin.getByLabel('Latest mark below (%)').fill('45');
        const schoolBefore = await schoolAdmin.request.get(base+'/api/settings/school/'+school,{headers:{Authorization:'Bearer '+tokens.facilitator}});
        const previousLogo = (await schoolBefore.json()).data.logo;
        await schoolAdmin.locator('#setting-school-logo').setInputFiles({name:name+'.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')});
        const preview = schoolAdmin.locator('img[alt="School logo preview"]');
        await preview.waitFor();
        assert.match(await preview.getAttribute('src'),/^blob:/);
        const draft = await schoolAdmin.request.get(base+'/api/settings/school/'+school,{headers:{Authorization:'Bearer '+tokens.facilitator}});
        assert.equal((await draft.json()).data.logo,previousLogo);
        await schoolAdmin.getByRole('button',{name:'Save school settings',exact:true}).click();
        await schoolAdmin.getByText('School profile, branding and navigation defaults are now applied.',{exact:true}).waitFor();
        await schoolAdmin.locator('img[alt="School logo preview"][src^="/api/branding/"]').waitFor();
        await teacher.goto(base+'/dashboard/classroom',{waitUntil:'domcontentloaded'});
        await teacher.getByRole('heading',{name:'Classroom',exact:true}).waitFor();
        const auth={headers:{Authorization:'Bearer '+tokens.facilitator}};
        const saved=(await (await schoolAdmin.request.get(base+'/api/settings/school/'+school,auth)).json()).data;
        assert.equal(saved.checkin_absences,4);
        assert.equal(saved.checkin_low_mark,45);
        const exported=await schoolAdmin.request.get(base+'/api/reports/workspace?type=school&school='+school+'&format=pdf',auth);
        assert.equal(exported.status(),200);
        const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
        const report=await pdfjs.getDocument({data:new Uint8Array(await exported.body()),useSystemFonts:true}).promise;
        const expected=name==='monochrome'?'#16a34a':name==='multi'?'#de7c05':colours[0];
        for(let i=1;i<=report.numPages;i++){
          const pdfPage=await report.getPage(i);
          const content=(await pdfPage.getTextContent()).items.map(item=>item.str).join(' ');
          assert(content.includes(saved.name)&&content.includes('Generated by Academixy'),name);
          const ops=await pdfPage.getOperatorList();
          const fills=ops.argsArray.filter((_,j)=>ops.fnArray[j]===pdfjs.OPS.setFillRGBColor).flat();
          assert(fills.includes(expected),JSON.stringify({name,expected,fills:fills.slice(0,10)}));
        }
        await report.destroy();
        if (name === 'monochrome') {
          await teacher.waitForResponse(response=>new URL(response.url()).pathname.startsWith('/api/branding/'),{timeout:2000}).catch(()=>{});
          assert.equal(await teacher.locator('html[data-school-palette=custom]').count(),0);
        } else {
          await teacher.locator('html[data-school-palette=custom]').waitFor({state:'attached'});
          await checkTones(teacher);
        }
      }
      await selector.selectOption('academixy');
      await schoolAdmin.getByRole('button',{name:'Save school settings',exact:true}).click();
      await schoolAdmin.getByText('School profile, branding and navigation defaults are now applied.',{exact:true}).waitFor();
      await teacher.goto(base+'/dashboard/classroom', {waitUntil:'domcontentloaded'});
      await teacher.getByRole('heading',{name:'Classroom',exact:true}).waitFor();
      assert.equal(await teacher.locator('html[data-school-palette=custom]').count(),0);
      const audit = await schoolAdmin.request.get(base+'/api/dashboard/activity?limit=100',{
        headers:{Authorization:'Bearer '+tokens.facilitator},
      });
      assert.equal(audit.status(),200);
      const brandingEvents = (await audit.json()).data.filter(row=>row.entity_type==='school' && String(row.record)===String(school));
      assert(brandingEvents.some(row=>row.action==='school_colours_updated'));
      assert(brandingEvents.some(row=>row.action==='school_logo_uploaded'));
      console.log(JSON.stringify({transaction_preserves_settings:true,cross_school_denied:true,invalid_colour_rejected:true,school_light_and_dark:true,public_brand_while_signed_in:true,academixy_default:true,four_logo_variants:true,school_switch_isolated:true,branding_audited:true,draft_upload_stays_local_until_save:true,verified_exact_artifact:true}));
      return;
    }
    if (academicWorkspace) {
      const title = 'Browser mathematics exercise';
      const teacher = await signedIn(tokens.assignedTeacher, '/dashboard/classes', 'Courses');
      const module = async page => {
        await page.getByRole('button', {name:'Test subject',exact:true}).first().click();
        await page.getByRole('heading',{name:'Test class',exact:true}).waitFor();
        await page.getByRole('navigation',{name:'Course sections'}).waitFor();
      };
      await module(teacher);
      const compactView = await teacher.evaluate(() => ({
        mode:document.documentElement.dataset.schoolPalette,
        light:getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
        sidebar:getComputedStyle(document.documentElement).getPropertyValue('--sidebar-primary').trim()
      }));
      assert.equal(compactView.mode,'custom');
      assert.equal(compactView.sidebar.length>0,true);
      const dark = await teacher.evaluate(() => {
        document.documentElement.classList.add('dark');
        return getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      });
      assert.notEqual(dark,compactView.light);
      assert.equal(compactView.sidebar,dark);
      await teacher.getByRole('button',{name:'Attendance',exact:true}).click();
      await teacher.getByRole('heading',{name:'Class register',exact:true}).waitFor();
      await teacher.getByLabel('Attendance date').fill('2030-01-02');
      await teacher.getByRole('combobox',{name:'First Learner Test',exact:true}).selectOption('late');
      await teacher.getByRole('button',{name:'Save class register'}).click();
      await teacher.getByText('Class register saved.',{exact:true}).waitFor();
      await teacher.getByRole('button',{name:'Assessments',exact:true}).click();
      await teacher.getByRole('button',{name:'Create assessment'}).click();
      await teacher.getByLabel('Assessment title').fill(title);
      const line='1. Name the unit abbreviated as km.';
      const stream='BT /F1 12 Tf 72 710 Td ('+line+') Tj ET';
      const objects=[
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream',
      ];
      let pdf='%PDF-1.4\n';
      const offsets=objects.map((object,i)=>{
        const offset=pdf.length;
        pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
        return offset;
      });
      const xref=pdf.length;
      pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')
        +'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
      await teacher.getByLabel('Import a text PDF or Word document').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf)});
      await teacher.getByText('Draft questions added.',{exact:false}).or(teacher.getByRole('alert')).first().waitFor();
      assert.equal(await teacher.getByRole('alert').count(),0,await teacher.getByRole('alert').allTextContents());
      assert.equal(await teacher.getByRole('textbox',{name:'Question 1 prompt',exact:true}).inputValue(),'Name the unit abbreviated as km.');
      await teacher.getByRole('textbox',{name:'Accepted answers for question 1',exact:true}).fill('kilometre\nkilometer');
      await teacher.getByRole('button',{name:'Save draft'}).click();
      await teacher.getByRole('button',{name:'Publish saved draft'}).click();
      await teacher.getByRole('heading',{name:'Attempts and review'}).waitFor();

      const learner = await signedIn(tokens.peer, '/dashboard/classes', 'Courses', {width:400,height:840});
      await module(learner);
      await learner.getByRole('button',{name:'Assessments',exact:true}).click();
      const item=learner.getByRole('listitem').filter({hasText:title});
      await item.getByRole('button',{name:'Open assessment'}).click();
      await learner.getByRole('button',{name:'Start attempt'}).click();
      await learner.getByLabel('Your answer').fill('  KILOMETER ');
      await learner.getByRole('button',{name:'Submit assessment'}).click();
      await learner.getByText('Result: 1 / 1',{exact:true}).waitFor();
      await learner.getByRole('button',{name:'Results',exact:true}).click();
      await learner.getByRole('heading',{name:'Online assessment results'}).waitFor();
      await learner.getByRole('cell',{name:title,exact:true}).waitFor();

      await learner.getByRole('button',{name:'Live lessons',exact:true}).click();
      await teacher.getByRole('button',{name:'Live lessons',exact:true}).click();
      const lesson = 'Browser module lesson';
      await teacher.getByLabel('Class title').fill(lesson);
      await teacher.getByRole('button',{name:'Start live class'}).click();
      const meeting = page => page.locator('iframe[title="Jitsi live classroom"]');
      await meeting(teacher).waitFor();
      await learner.getByRole('button',{name:'Refresh classes'}).click();
      await learner.getByRole('listitem').filter({hasText:lesson}).getByRole('button',{name:'Join class'}).click();
      await meeting(learner).waitFor();
      await teacher.getByRole('button',{name:'End lesson for everyone'}).click();
      await teacher.getByText('The live lesson has ended.',{exact:true}).waitFor();
      await learner.getByText('The live lesson has ended.',{exact:true}).waitFor();
      assert.equal(await meeting(learner).count(),0);
      assert.equal(await meeting(teacher).count(),0);

      const changed=await teacher.request.put(base+'/api/settings/school/'+school,{
        headers:{Authorization:'Bearer '+tokens.owner},
        data:{school_type:'primary',brand_mode:'academixy'},
      });
      assert.equal(changed.status(),200);
      const schoolTeacher=await signedIn(tokens.assignedTeacher,'/dashboard/classes','Classes');
      await module(schoolTeacher);
      await schoolTeacher.getByText('All subjects',{exact:true}).waitFor({state:'attached'});
      assert.equal(await schoolTeacher.evaluate(()=>document.documentElement.hasAttribute('data-school-palette')),false);
      console.log(JSON.stringify({chrome:true,course_modules:true,school_subjects:true,academixy_default_colours:true,mobile_quiz:true,automatic_result:true,
        class_register:true,course_results:true,pdf_question_import:true,school_colour_dark_and_light:true,lesson_exit:true,provider:'simulated'}));
      return;
    }
    if (testRoleClassroom) {
      async function classroomAs(role) {
        const page = await signedIn(tokens.owner, '/dashboard/classroom', 'Classroom');
        const switcher = page.getByRole('button', {name:'Test role',exact:true});
        try {
          await switcher.click();
        } catch (error) {
          console.error(JSON.stringify({path:new URL(page.url()).pathname,
            headings:await page.getByRole('heading').allTextContents(),
            buttons:(await page.getByRole('button').allTextContents()).slice(0,30)}));
          throw error;
        }
        await Promise.all([
          page.waitForNavigation({waitUntil:'domcontentloaded'}),
          page.getByRole('menuitem').filter({hasText:role}).first().click()
        ]);
        await page.getByText(/School test role/).first().waitFor();
        const sidebar = page.getByRole('navigation', {name:'School workspace navigation'});
        const academics = sidebar.getByRole('button', {name:'Academics',exact:true});
        const classroom = sidebar.getByRole('link', {name:'Classroom',exact:true});
        await classroom.waitFor();
        assert.equal(await classroom.count(), 1);
        assert.equal(await academics.locator('..').getByRole('list').count(), 0);
        assert.equal(await classroom.evaluate(link =>
          link.closest('li').previousElementSibling.querySelector('button').textContent.trim()), 'Academics');
        if (role === 'Teacher') {
          assert.equal(await classroom.evaluate(link =>
            link.closest('li').nextElementSibling.querySelector('a').textContent.trim()), 'Attendance');
        }
        await classroom.click();
        await page.getByRole('heading', {name:'Classroom',exact:true}).waitFor();
        await page.getByRole('region', {name:'Live lessons'}).getByLabel('Microphone and camera when joining').waitFor();
        assert.equal(await page.getByRole('heading', {name:'Video and document library'}).count(), 0);
        return page;
      }
      const teacher = await classroomAs('Teacher');
      const learner = await classroomAs('Student');
      const title = 'Browser test role lesson';
      await teacher.getByLabel('Class title').fill(title);
      await teacher.getByRole('button',{name:'Start live class'}).click();
      const frame = page => page.locator('iframe[title="Jitsi live classroom"]');
      await frame(teacher).waitFor();
      await learner.bringToFront();
      const room = learner.getByRole('listitem').filter({hasText:title});
      await room.getByRole('button',{name:'Join class'}).click({timeout:40000});
      await frame(learner).waitFor();
      const teacherUrl = new URL(await frame(teacher).getAttribute('src'));
      const learnerUrl = new URL(await frame(learner).getAttribute('src'));
      assert.match(teacherUrl.pathname, /\/acq-[a-f0-9]{32}$/);
      assert.equal(teacherUrl.pathname, learnerUrl.pathname);
      assert.match(await frame(teacher).getAttribute('allow'), /display-capture;/);
      assert.match(await frame(learner).getAttribute('allow'), /display-capture 'none'/);
      assert.equal(await learner.getByRole('button',{name:'Start live class'}).count(), 0);
      for (const page of [teacher, learner]) {
        await page.frameLocator('iframe[title="Jitsi live classroom"]').locator('body').waitFor({state:'attached'});
      }
      assert.equal(fixtureFrames,2);
      if (verifyLessonExit) {
        await teacher.getByRole('button',{name:'End lesson for everyone'}).click();
        await teacher.getByText('The live lesson has ended.',{exact:true}).waitFor();
        await learner.getByText('The live lesson has ended.',{exact:true}).waitFor();
        assert.equal(await frame(teacher).count(),0);
        assert.equal(await frame(learner).count(),0);
        await room.waitFor({state:'hidden'});
      }
      console.log(JSON.stringify({chrome:true, lesson_exit:!!verifyLessonExit, teacher_sidebar_start:true, learner_sidebar_join:true, classroom_below_collapsed_academics:true, test_room:true, provider:'simulated'}));
      return;
    }
    if (liveClassOnly) {
      const teacher = await signedIn(tokens.assignedTeacher);
      const learner = await signedIn(tokens.peer, '/dashboard/classroom', 'Classroom', {width:390,height:844});
      const title = 'Synthetic live audio and video lesson';
      const region = page => page.getByRole('region',{name:'Live lessons'});
      const media = page => region(page).getByLabel('Microphone and camera when joining');
      const room = region(learner).getByRole('listitem').filter({hasText:title});
      await region(learner).getByText('No live lessons for this class.',{exact:true}).waitFor();
      assert.equal(await media(learner).inputValue(),'listen');
      assert.equal(await region(learner).getByRole('button',{name:'Start live class'}).count(),0);
      assert.equal(await learner.locator('iframe[title="Jitsi live classroom"]').count(),0);

      await media(teacher).selectOption('audio');
      await region(teacher).getByLabel('Class title').fill(title);
      await region(teacher).getByRole('button',{name:'Start live class'}).click();
      async function checkMedia(page, audioMuted, videoMuted, moderator = false) {
        const frame=page.locator('iframe[title="Jitsi live classroom"]');
        await frame.waitFor();
        const url = new URL(await frame.getAttribute('src'));
        const options = new URLSearchParams(url.hash.slice(1));
        assert.equal(url.origin,'https://8x8.vc');
        assert.equal(options.get('config.prejoinConfig.enabled'),'true');
        assert.equal(options.get('config.startWithAudioMuted'),String(audioMuted));
        assert.equal(options.get('config.startWithVideoMuted'),String(videoMuted));
        const permissions=await frame.getAttribute('allow');
        assert(permissions.includes('camera') && permissions.includes('microphone'));
        assert.equal(permissions.split('; ').find(permission=>permission.startsWith('display-capture')),
          moderator ? 'display-capture' : "display-capture 'none'");
        assert.equal(options.get('config.whiteboard.enabled'),'true');
        const toolbar=JSON.parse(options.get('config.toolbarButtons'));
        assert(toolbar.includes('whiteboard') && toolbar.includes('microphone') && toolbar.includes('camera'));
        assert.equal(toolbar.includes('desktop'),moderator);
        assert.equal(await frame.getAttribute('referrerpolicy'),'no-referrer');
        return url.pathname;
      }
      const classroom = await checkMedia(teacher,false,true,true);
      await learner.bringToFront();
      await room.waitFor({timeout:35000});
      await media(learner).selectOption('video');
      await room.getByRole('button',{name:'Join class'}).click();
      assert.equal(await checkMedia(learner,false,false),classroom);
      assert.equal(await learner.getByRole('button',{name:'Remove and block re-entry'}).count(),0);

      const quiet = await signedIn(tokens.learner);
      const quietRoom = region(quiet).getByRole('listitem').filter({hasText:title});
      await quietRoom.getByRole('button',{name:'Join class'}).click();
      assert.equal(await checkMedia(quiet,true,true),classroom);
      await region(quiet).getByRole('button',{name:'Leave class'}).click();
      assert.equal(await quiet.locator('iframe[title="Jitsi live classroom"]').count(),0);

      const outsider = await signedIn(tokens.outsider);
      await region(outsider).getByText('Live classrooms are unavailable',{exact:true}).waitFor();
      assert.equal(await region(outsider).getByRole('button',{name:'Join class'}).count(),0);
      const participant = region(teacher).getByRole('listitem').filter({hasText:'Second Learner'});
      await participant.getByRole('button',{name:'Remove and block re-entry'}).click();
      await teacher.getByRole('alertdialog').getByRole('button',{name:'Remove and block re-entry'}).click();
      await teacher.getByText(/Jitsi enforcement is pending/).waitFor();
      await region(learner).getByRole('button',{name:'Leave class'}).click();
      await room.getByRole('button',{name:'Join class'}).click();
      await learner.getByText('You were removed from this classroom').waitFor();
      assert.equal(fixtureFrames,3);
      console.log(JSON.stringify({chrome:true,live_audio:true,live_video:true,muted_entry:true,
        automatic_discovery:true,leave:true,school_isolation:true,new_ticket_after_removal_denied:true,
        moderator_screen_sharing:true,shared_whiteboard:true,
        provider:'simulated',blocked_external_origins:external.size}));
      return;
    }
    if (workspaceImprovements) {
      const owner = await signedIn(tokens.owner, '/dashboard/settings?tab=school', 'Settings');
      const avatarUrl = await owner.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 180;
        canvas.height = 180;
        const context = canvas.getContext('2d');
        context.fillStyle = '#632c91';
        context.fillRect(0, 0, 180, 180);
        return canvas.toDataURL('image/png');
      });
      const image = Buffer.from(avatarUrl.split(',')[1], 'base64');
      await owner.getByLabel('School logo', {exact:true}).setInputFiles({name:'fixture-school.png',mimeType:'image/png',buffer:image});
      await owner.getByText('School logo uploaded.', {exact:true}).waitFor();
      await owner.waitForFunction(() => document.documentElement.style.getPropertyValue('--primary').trim().startsWith('273 '));
      const exported = await owner.request.get(base+'/api/reports/workspace?type=school&school='+school+'&format=pdf', {
        headers:{Authorization:'Bearer '+tokens.owner},
      });
      assert.equal(exported.status(), 200);
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const pdf = await pdfjs.getDocument({data:new Uint8Array(await exported.body()), useSystemFonts:true}).promise;
      assert(pdf.numPages > 1);
      for(let number=1;number<=pdf.numPages;number++){
        const page = await pdf.getPage(number);
        const items = await page.getTextContent();
        const text = items.items.map(item=>item.str).join(' ');
        assert(text.includes('Generated by Academixy'));
        assert(text.includes('Synthetic IEOSUIA School'));
        const operations = await page.getOperatorList();
        assert(operations.fnArray.filter(operator=>operator===pdfjs.OPS.paintImageXObject).length>=2);

      }
      await pdf.destroy();
      await owner.getByRole('button',{name:'Remove school logo'}).click();
      await owner.getByText('School logo removed.',{exact:true}).waitFor();
      await owner.waitForFunction(() => !document.documentElement.style.getPropertyValue('--primary').trim().startsWith('273 '));

      const authHeaders = {Authorization:'Bearer '+tokens.owner};
      const ownerAccount = await owner.request.get(base+'/api/auth/me',{headers:authHeaders});
      const ownerId = (await ownerAccount.json()).data.id;
      const avatar = await owner.request.post(base+'/api/users/'+ownerId+'/avatar',{
        headers:authHeaders,multipart:{file:{name:'fixture-avatar.png',mimeType:'image/png',buffer:image}},
      });
      assert.equal(avatar.status(),201);
      await owner.reload();
      await owner.getByRole('img',{name:'Your profile picture',exact:true}).waitFor();

      const open = owner.getByRole('button',{name:'Ask Lufuno'});
      await open.click();
      await owner.getByText('Lufuno is AI.',{exact:false}).waitFor();
      await owner.getByPlaceholder('Type a message…').fill('Hello Lufuno');
      await owner.getByRole('button',{name:'Send',exact:true}).click();
      await owner.getByRole('log',{name:'Lufuno conversation'}).getByText(/Hello Lufuno$/).waitFor();
      await owner.getByText('Live AI is temporarily unavailable.',{exact:false}).waitFor();
      await owner.reload();
      await owner.getByRole('button',{name:'Ask Lufuno'}).click();
      await owner.getByRole('log',{name:'Lufuno conversation'}).getByText(/Hello Lufuno$/).waitFor();
      await owner.getByRole('button',{name:'Minimise Lufuno'}).click();

      await owner.goto(base+'/dashboard/people-import',{waitUntil:'domcontentloaded'});
      await owner.getByLabel('Where should these records go?').selectOption('subjects');
      await owner.getByLabel('Excel or CSV file').setInputFiles({name:'department.csv',mimeType:'text/csv',
        buffer:Buffer.from('Module name,Module code,Notes\r\nFixture Research,RCH,from another system\r\nFixture Research,rch,duplicate\r\n')});
      await owner.getByRole('button',{name:'Review rows'}).click();
      await owner.getByText('Possible duplicates are highlighted.',{exact:false}).waitFor();
      assert.equal(await owner.getByRole('button',{name:'Check records'}).isEnabled(),false);
      await owner.getByRole('button',{name:'Remove row 2'}).click();
      await owner.getByLabel('Row 1 Name',{exact:true}).fill('Reviewed Research Module');
      await owner.getByRole('button',{name:'Check records'}).click();
      await owner.getByRole('button',{name:'Import reviewed records'}).click();
      await owner.getByText('Imported 1 records into',{exact:false}).waitFor();
      await owner.goto(base+'/dashboard/subjects',{waitUntil:'domcontentloaded'});
      await owner.getByText('Reviewed Research Module',{exact:true}).waitFor();
      const {zipSync,strToU8}=require('fflate');
      const relationships='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
      const packageRelationships='http://schemas.openxmlformats.org/package/2006/relationships';
      const sheets='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
      const workbook=zipSync(Object.fromEntries(Object.entries({
        '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        '_rels/.rels':'<Relationships xmlns="'+packageRelationships+'"><Relationship Id="rId1" Type="'+relationships+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        'xl/workbook.xml':'<workbook xmlns="'+sheets+'" xmlns:r="'+relationships+'"><sheets><sheet name="External Module List" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+packageRelationships+'"><Relationship Id="rId1" Type="'+relationships+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheets+'"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Module name</t></is></c><c r="B1" t="inlineStr"><is><t>Module code</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Excel Fixture Module</t></is></c><c r="B2" t="inlineStr"><is><t>XLQA</t></is></c></row></sheetData></worksheet>',
      }).map(([name,xml])=>[name,strToU8(xml)])));
      await owner.goto(base+'/dashboard/people-import',{waitUntil:'domcontentloaded'});
      await owner.getByLabel('Where should these records go?').selectOption('subjects');
      await owner.getByLabel('Excel or CSV file').setInputFiles({name:'external-module-list.xlsx',
        mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(workbook)});
      await owner.getByRole('button',{name:'Review rows'}).click();
      assert.equal(await owner.getByLabel('Row 1 Name',{exact:true}).inputValue(),'Excel Fixture Module');
      await owner.getByRole('button',{name:'Check records'}).click();
      await owner.getByRole('button',{name:'Import reviewed records'}).click();
      await owner.getByText('Imported 1 records into',{exact:false}).waitFor();
      console.log(JSON.stringify({chrome:true,logo_palette:true,profile_avatar:true,pdf_footer_each_page:true,
        lufuno_refresh_history:true,guided_csv:true,guided_excel:true}));
      return;
    }
    if (governanceOnly) {
      const secondary = await signedIn(tokens.secondaryOwner, '/dashboard', 'Welcome back, Fixture Owner', {width:390,height:844});
      await secondary.getByRole('link',{name:'Set up your school',exact:true}).click();
      await secondary.getByRole('heading',{name:'Settings',exact:true}).waitFor();
      await secondary.getByRole('heading',{name:'Set up your school'}).waitFor();
      await secondary.locator('article').filter({hasText:'Roles and permissions'}).getByRole('link',{name:'Open this setup area'}).click();
      await secondary.getByRole('heading',{name:'Custom school roles'}).waitFor();
      await secondary.getByRole('button',{name:'Use staff defaults'}).click();
      await secondary.locator('input[type=checkbox]:checked').first().waitFor();
      await secondary.getByRole('button',{name:'Setup',exact:true}).click();
      const progress=secondary.getByRole('progressbar',{name:'School setup progress'});
      await progress.waitFor();
      const checklist=secondary.locator('article').getByRole('checkbox');
      await checklist.first().waitFor();
      assert.equal(await checklist.count(),Number(await progress.getAttribute('aria-valuemax')));
      for (const item of await checklist.all()) {
        if (await item.isChecked()) continue;
        const saved = secondary.waitForResponse(response => response.url() === base + '/api/school-governance/setup-area');
        await item.click();
        assert.equal((await saved).status(), 200);
      }
      await secondary.locator('article input[type=checkbox]:not(:checked)').first().waitFor({state:'detached'});
      assert.equal(await progress.getAttribute('aria-valuenow'),await progress.getAttribute('aria-valuemax'));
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
      // Enable the production-wide policy only after exercising the
      // independent password rule. Verify the same roles with both active.
      const headers = {Authorization:'Bearer '+tokens.owner};
      const policy = await owner.request.put(base+'/api/governance/onboarding',{
        headers,data:{deletion_approver_role:'owner'},
      });
      assert.equal(policy.status(),200);
      await owner.getByLabel('Role name').fill('Chrome combined approval');
      await owner.getByRole('button',{name:'Use staff defaults'}).click();
      const createCombined = owner.waitForResponse(r=>r.url()===base+'/api/role-management/roles' && r.status()===201);
      await owner.getByRole('button',{name:'Create role',exact:true}).click();
      const nextCode = (await (await createCombined).json()).data.role_code;
      const target=base+'/api/role-management/roles/'+nextCode;
      const blocked=await owner.request.delete(target,{headers:{Authorization:'Bearer '+tokens.facilitator}});
      assert.equal(blocked.status(),409);
      const pendingId=(await blocked.json()).data.deletion_request.id;
      await owner.goto(base+'/dashboard/settings?tab=approvals');
      await owner.getByText('Role management '+nextCode,{exact:true}).waitFor();
      await owner.getByRole('button',{name:'Approve & delete',exact:true}).click();
      const result=owner.waitForResponse(r=>r.url()===target && r.request().method()==='DELETE');
      await owner.getByRole('alertdialog').getByRole('button',{name:'Delete',exact:true}).click();
      assert.equal((await result).status(),200);
      const queue=await owner.request.get(base+'/api/governance/deletion-requests',{headers});
      assert.equal((await queue.json()).data.requests.find(row=>row.id===pendingId).status,'executed');
      console.log(JSON.stringify({owner_setup:true,role_defaults:true,approval_browser:true,combined_approval_browser:true}));
      return;
    }
    if (guardianRequestsOnly) {
      const parentHelp = await signedIn(tokens.guardian, '/help-center', 'Help Center');
      await parentHelp.getByRole('textbox',{name:'Your question',exact:true}).fill('How do I send a guardian request?');
      await parentHelp.getByRole('button',{name:'Ask Lufuno',exact:true}).click();
      await parentHelp.getByRole('log').getByText(/Choose a linked learner/).waitFor();
      await parentHelp.getByRole('log').getByRole('link',{name:'School Inbox',exact:true}).waitFor();
      assert.equal(await parentHelp.getByRole('link',{name:'Activity Logs',exact:true}).count(),0);
      const ownerHelp = await signedIn(tokens.owner, '/help-center', 'Help Center');
      await ownerHelp.getByRole('textbox',{name:'Your question',exact:true}).fill('How do I view the school audit trail?');
      await ownerHelp.getByRole('button',{name:'Ask Lufuno',exact:true}).click();
      await ownerHelp.getByRole('log').getByRole('link',{name:'Activity Logs',exact:true}).click();
      await ownerHelp.getByRole('heading',{name:'Activity log',exact:true}).waitFor();
      const guardian = await signedIn(tokens.guardian, '/dashboard/school-inbox', 'Communications', {width:390,height:844});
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

      await guardian.getByLabel('Learner',{exact:true}).selectOption({label:'First Learner Test'});
      await guardian.getByLabel('Request type',{exact:true}).selectOption('other');
      await guardian.getByLabel('Describe your request',{exact:true}).fill('Browser fixture uniform exchange');
      await guardian.getByRole('button',{name:'Submit request',exact:true}).click();
      await guardian.getByText('Browser fixture uniform exchange',{exact:true}).waitFor();

      const unrelated = await signedIn(tokens.groupGuardian, '/dashboard/school-inbox', 'Communications');
      await unrelated.getByRole('button',{name:'Guardian requests',exact:true}).click();
      await unrelated.getByText('No guardian requests yet.',{exact:true}).waitFor();
      assert.deepEqual(await unrelated.getByLabel('Learner',{exact:true}).locator('option').allTextContents(),
        ['Choose a learner','Club Learner Test']);

      const staff = await signedIn(tokens.facilitator, '/dashboard/school-inbox', 'Communications');
      await staff.getByRole('button',{name:'Guardian requests',exact:true}).click();
      for (const details of ['Browser fixture absence','012 555 0199','Browser fixture uniform exchange']) {
        const request = staff.getByRole('article').filter({hasText:details});
        await request.getByLabel('Decision',{exact:true}).selectOption('approved');
        await request.getByRole('button',{name:'Save review',exact:true}).click();
        await request.getByText(/· Approved$/).waitFor();
      }
      await guardian.getByRole('button',{name:'Refresh requests',exact:true}).click();
      for (const details of ['Browser fixture absence','012 555 0199','Browser fixture uniform exchange']) {
        await guardian.getByRole('article').filter({hasText:details}).getByText(/· Approved$/).waitFor();
      }
      console.log(JSON.stringify({chrome:true, guardian_requests:true, blocked_external_origins:external.size}));
      return;
    }
    if (!ownerWorkflowsOnly) {
      if (!announcementsOnly) {
        const host = await signedIn(tokens.facilitator);
        await host.locator('select').filter({has:host.locator('option').filter({hasText:'Choose a class'})}).selectOption(classCode);
        await host.getByRole('button',{name:'Play video'}).waitFor();
        await host.getByLabel('Show resources').selectOption('pdf');
        await host.getByRole('button',{name:'Download PDF',exact:true}).waitFor();
        assert.equal(await host.getByRole('button',{name:'Play video'}).count(),0);
        await host.getByRole('searchbox',{name:'Search library'}).fill('unmatched example');
        await host.getByRole('status').filter({hasText:'No matching resources.'}).waitFor();
        await host.getByRole('searchbox',{name:'Search library'}).clear();
        await host.getByLabel('Show resources').selectOption('all');
        await host.getByRole('button',{name:'Play video'}).waitFor();
        const [pdf] = await Promise.all([
          host.waitForEvent('download'),
          host.getByRole('button',{name:'Download PDF',exact:true}).click(),
        ]);
        assert.equal(pdf.suggestedFilename(),'Worksheet.pdf');
        await host.getByLabel('Class title').fill('Browser Test Room');
        await host.getByRole('button',{name:'Start live class'}).click();
        await host.locator('iframe[title="Jitsi live classroom"]').waitFor();
        const learner = await signedIn(tokens.peer);
        await learner.locator('select').filter({has:learner.locator('option').filter({hasText:'Choose a class'})}).selectOption(classCode);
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
        await host.context().close();
        await learner.context().close();
        if (schoolNotices) {
          const publisher = await signedIn(tokens.assignedTeacher, '/dashboard/school-inbox', 'Communications');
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
          const leader = await signedIn(tokens.facilitator, '/dashboard/school-inbox', 'Communications');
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
          for (const page of [publisher, guardian, leader]) await page.context().close();
        }
      }
      if (announcementTargeting) {
        const lead = await signedIn(tokens.facilitator, '/dashboard/school-inbox', 'Communications');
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
        for (const mode of ['quick','open','none']) {
          await lead.locator('#announcement-audience').selectOption('school');
          await lead.locator('select').filter({hasText:'Quick answers'}).selectOption(mode);
          if (mode==='quick') await lead.locator('[name=choices]').fill('Joining\nCannot attend');
          await lead.getByLabel('Title',{exact:true}).fill('Replies '+mode);
          await lead.getByLabel('Message',{exact:true}).fill('Synthetic in-app exercise');
          await lead.getByRole('button',{name:'Publish announcement'}).click();
          await lead.getByRole('heading',{name:'Replies '+mode,exact:true}).waitFor();
        }
        const gradeGuardian = await signedIn(tokens.guardian, '/dashboard/school-inbox', 'Communications', {width:390,height:844});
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
        const item = (page,mode) => page.getByRole('article').filter({hasText:'Replies '+mode});
        await item(gradeGuardian,'none').getByText('Replies off').waitFor();
        await item(gradeGuardian,'quick').getByRole('button',{name:'Joining'}).click();
        await item(gradeGuardian,'quick').getByText(/Your answer.*Joining/).waitFor();
        await item(gradeGuardian,'open').getByLabel('Private reply').fill('Private fixture reply');
        await item(gradeGuardian,'open').getByText('Send privately').click();
        await item(gradeGuardian,'open').getByText(/Private fixture reply/).waitFor();
        await lead.getByRole('button',{name:'Refresh announcements'}).click();
        for (const mode of ['quick','open']) {
          await item(lead,mode).getByText('Acknowledged by 1 recipient').waitFor();
          await item(lead,mode).getByText('View acknowledgements').click();
          await item(lead,mode).getByRole('listitem').filter({hasText:mode==='quick'?'Joining':'Private fixture reply'}).waitFor();
        }
        const groupLearner = await signedIn(tokens.groupLearner, '/dashboard/school-inbox', 'Communications');
        await groupLearner.getByRole('heading',{name:'Group browser notice',exact:true}).waitFor();
        await groupLearner.getByRole('heading',{name:'School browser notice',exact:true}).waitFor();
        assert.equal(await groupLearner.getByRole('heading',{name:'Grade browser notice',exact:true}).count(),0);
        const outsider = await signedIn(tokens.outsider, '/dashboard/school-inbox', 'Communications');
        await outsider.getByRole('heading',{name:'Other school update',exact:true}).waitFor();
        assert.equal(await outsider.getByText(/browser notice/i).count(),0);
        for (const page of [lead, gradeGuardian, groupLearner, outsider]) await page.context().close();
      }
    }
    if (replyModesOnly) {
      assert(announcementTargeting && announcementsOnly && !ownerWorkflowsOnly);
      console.log(JSON.stringify({chrome:true, announcement_targeting:true, scheduled:true, attachment:true,
        reply_modes:['confirm','none','quick','open'], blocked_external_origins:external.size}));
      return;
    }
    const owner = ownerActionsOnly
      ? await signedIn(tokens.owner, '/dashboard/students', 'Learners')
      : await signedIn(tokens.owner, '/communications/profile-setup', 'School setup');
    if (!ownerActionsOnly) {
      await owner.getByRole('button',{name:'Configure branding'}).click();
      await owner.getByLabel('School name',{exact:true}).fill('Owner school profile QA');
      await owner.getByLabel('School phone',{exact:true}).fill('012 555 0112');
      await owner.locator('#setting-school-type').click();
      await owner.getByRole('option',{name:'Primary school',exact:true}).click();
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
      await viewer.context().close();
    }
    // Exercise the existing synthetic Owner preview directly to retain its read-only coverage.
    const issued = await owner.context().request.post(base + '/api/auth/test-role', {
      headers:{Authorization:'Bearer ' + tokens.owner}, data:{role:'owner'},
    });
    assert.equal(issued.status(),200);
    const {data:previewSession} = await issued.json();
    await owner.evaluate(token => sessionStorage.setItem('academixy_school_test_token', token), previewSession.token);
    await owner.goto(base+'/dashboard',{waitUntil:'domcontentloaded'});
    await owner.getByText(/^Read-only school test role/).waitFor();
    if (!ownerActionsOnly) {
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
      for (const route of ['events','attendance','students','teachers','parents','staff',
        'classes','subjects','timetable','exams','assignments','library']) {
        await owner.goto(base + '/dashboard/' + route, {waitUntil:'domcontentloaded'});
        await owner.getByRole('button',{name:'Refresh',exact:true}).waitFor();
        const edits = owner.getByRole('button',{name:/^(Add|Edit|Delete|Deactivate|Import)\b/i});
        assert.equal(await edits.count(),0,route+' hides editing actions in the read-only role');
      }
      await owner.setViewportSize(viewport);
    }
    await owner.goto(base + '/dashboard/students', {waitUntil:'domcontentloaded'});
    await Promise.all([
      owner.waitForEvent('framenavigated',{predicate:frame=>frame === owner.mainFrame()}),
      owner.getByRole('button',{name:'Return to Owner access',exact:true}).click(),
    ]);
    await owner.waitForURL(base+'/dashboard');
    await owner.goto(base+'/dashboard/students',{waitUntil:'domcontentloaded'});
    await owner.getByRole('button',{name:/^Add (Learner|Student)$/i}).waitFor();
    assert.equal(new URL(owner.url()).pathname,'/dashboard/students');
    assert.equal(await owner.getByText(/^Read-only school test role/).count(),0);
    for (const [route, label] of [['events','Event'],['attendance','Attendance']]) {
      await owner.goto(base + '/dashboard/' + route, {waitUntil:'domcontentloaded'});
      await owner.getByRole('button',{name:'Add ' + label,exact:true}).click();
      const dialog = owner.getByRole('dialog',{name:'Add ' + label});
      if (route === 'events') {
        const hint = dialog.getByText('Use a short, recognizable title.', {exact:true});
        await hint.waitFor();
        const [hintBox, dialogBox] = await Promise.all([hint.boundingBox(),dialog.boundingBox()]);
        assert(hintBox.x >= dialogBox.x && hintBox.x + hintBox.width <= dialogBox.x + dialogBox.width);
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
    console.log(JSON.stringify({chrome:true, owner_school_profile:!ownerActionsOnly, owner_test_workflows:true, owner_learner_actions:true, school_notices:!!schoolNotices&&!ownerWorkflowsOnly&&!announcementsOnly, announcement_targeting:!!announcementTargeting&&!ownerWorkflowsOnly, jitsi_frames:fixtureFrames, assignment_review:!!assignmentReview, blocked_external_origins:external.size}));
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
