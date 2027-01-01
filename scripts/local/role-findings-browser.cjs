const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');

const { base, owner, adult, contactTokens, gridTokens, testRoles, records, ownerWorkspaceOnly, homesOnly } = JSON.parse(readFileSync(0, 'utf8'));
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] });
  const errors = [];
  const checked = [];
  const contexts = [];
  async function openAs(role) {
    const context = await browser.newContext({ ...(process.env.CAMPUS_PROOF&&homesOnly&&(process.env.CAMPUS_FOUR==='after'||['platform','parent','admin','student','teacher','facilitator'].includes(role))?{recordVideo:{dir:process.env.CAMPUS_PROOF+'/'+role,size:{width:960,height:540}}}:{}), serviceWorkers: 'block' });
    contexts.push(context);
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await context.addInitScript(({ base, owner, preview }) => {
      if (location.origin !== base) return;
      localStorage.setItem('auth_token', owner);
      if (preview) sessionStorage.setItem('academixy_school_test_token', preview);
    }, { base, owner:role==='adult'?adult:(contactTokens?.[role]??owner), preview: testRoles[role] });
    if (role==='platform') {
      const skipped = await context.request.put(base+'/api/tutorials/progress',{
        headers:{Authorization:'Bearer '+owner},
        data:{tutorial_key:'getting-started',step:0,status:'skipped'},
      });
      assert.equal(skipped.status(),200);
    }
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    // The invitation loads asynchronously. Dismiss it even if it arrives
    // after the initial page visit, before any subsequent interaction.
    const tour=page.getByRole('button',{name:'Not now',exact:true});
    await page.addLocatorHandler(tour,()=>tour.click());
    page.on('pageerror', error => errors.push(new URL(page.url()).pathname+' '+error.message));
    return page;
  }
  async function visit(page, path) {
    await page.goto(base + '/dashboard/' + path, { waitUntil: 'domcontentloaded' });
    // Wait for the actual workspace or the explicit access-denied screen.
    await page.locator('main').first().waitFor();
  }
  const byRow = (page, text) => page.locator('main tbody tr, main article[data-assessment]').filter({ hasText: text });

  try {
    if(homesOnly && ['before','after'].includes(process.env.CAMPUS_FOUR)){
      await require('./phase-seven-review.cjs')({openAs,base,errors})
      return
    }
    if(homesOnly && process.env.CAMPUS_FOUR==='planning'){
      const admin=await openAs('facilitator')
      await admin.setViewportSize({width:1600,height:940})
      const screenshot=async name=>{
        await admin.evaluate(()=>document.fonts.ready)
        await admin.screenshot({path:process.env.CAMPUS_PROOF+'/'+name+'.png',fullPage:true,animations:'disabled'})
      }
      const student=gridTokens[0]
      const read=async(path,token=student,method='GET')=>{
        const res=await admin.request.fetch(base+'/api/'+path,{method,headers:{Authorization:'Bearer '+token}})
        assert.equal(res.status(),200,path+' '+res.status())
        return (await res.json()).data
      }
      const sync=()=>read('notifications/sync',student,'POST')
      await sync()
      await visit(admin,'timetable')
      const area=d=>admin.getByRole('region',{name:d,exact:true})
      const lesson=d=>area(d).locator('article').filter({hasText:'Sample 5 unit 1'})
      await lesson('monday').waitFor()
      await admin.waitForTimeout(600)
      assert((await area('monday').boundingBox()).x>=240)
      await screenshot('week')
      await admin.setViewportSize({width:390,height:844})
      await admin.getByRole('button',{name:'mon',exact:true}).click()
      await lesson('monday').waitFor()
      assert(!await area('friday').isVisible())
      assert(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await screenshot('day')
      await admin.setViewportSize({width:1600,height:940})
      await admin.waitForTimeout(500)
      const drag=async(to,status)=>{
        const change=admin.waitForResponse(r=>r.url().includes('/timetable/')&&r.request().method()==='PUT')
        await lesson('monday').dragTo(area(to))
        assert.equal((await change).status(),status)
      }
      await drag('friday',409)
      await admin.getByText(/already has a class/).waitFor()
      await drag('thursday',200)
      await lesson('thursday').waitFor()
      await admin.reload()
      await lesson('thursday').waitFor()
      const notices=(await sync()).filter(n=>n.type==='timetable')
      assert.equal(notices.length,1)
      assert.match(notices[0].message,/Was: .*Monday.*\nNow: .*Thursday/)
      assert(JSON.stringify(await read('timetable')).includes('thursday'))
      checked.push('Blocked teacher clash, moved lesson, verified student week and single before/after notice')
      const teach=await admin.request.post(base+'/api/academics/courses/AB00123456789/time',{headers:{Authorization:'Bearer '+contactTokens.assignedTeacher},data:{subject_code:'FG00123456789',academic_year:2027,term:1,room:'Lab P',start_time:'09:00',end_time:'10:00',day_of_week:'tuesday'}})
      assert.equal(teach.status(),200)
      const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs')
      for(const [n,token] of [[5,student],[9,gridTokens[1]],[1,contactTokens.assignedTeacher]]){
        const response=await admin.request.get(base+'/api/academics/courses/'+(n===1?'AB00123456789':'GR'+n+'0123456789')+'?format=timetable-pdf&year=2027&term=1',{headers:{Authorization:'Bearer '+token}})
        assert.equal(response.status(),200)
        const doc=await pdfjs.getDocument({data:new Uint8Array(await response.body()),useSystemFonts:true}).promise
        const sheet=await doc.getPage(1)
        assert(Math.abs(sheet.view[2]-842)<1&&Math.abs(sheet.view[3]-595)<1)
        const words=(await sheet.getTextContent()).items.map(item=>item.str).join(' ')
        assert.match(words,/Generated by Academixy/)
        if(n===1)assert(words.includes('Lab P'))
        else for(let i=1;i<=n;i++)assert(words.includes('Sample '+n+' unit '+i))
        await doc.destroy()
      }
      checked.push('Landscape teacher and five and nine module student PDFs')
      await visit(admin,'events')
      await admin.getByRole('button',{name:'Next month'}).click()
      await admin.locator('button[aria-label^="20"]').nth(14).click()
      await admin.locator('#core-title').fill('Local planning day')
      const created=admin.waitForResponse(r=>r.url().endsWith('/events')&&r.request().method()==='POST')
      await admin.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click()
      assert((await created).ok())
      const going=admin.getByRole('button',{name:'Going',exact:true}).first()
      const answered=admin.waitForResponse(r=>r.url().endsWith('/answer')&&r.request().method()==='PUT')
      await going.click()
      assert.equal((await answered).status(),200)
      await admin.getByText(/1 attending/).first().waitFor()
      await admin.reload()
      await admin.getByText(/1 attending/).first().waitFor()
      await admin.waitForTimeout(450)
      await screenshot('events')
      await admin.getByRole('button',{name:'Ask the rest'}).first().click()
      await admin.getByRole('button',{name:/Send in-app reminder/}).first().waitFor()
      const remind=admin.waitForResponse(r=>r.url().endsWith('/school-announcements/tools')&&r.request().method()==='POST')
      await admin.getByRole('button',{name:/Send in-app reminder/}).first().click()
      assert.equal((await remind).status(),200)
      await admin.getByText('In-app reminders sent.',{exact:true}).waitFor()
      const events=await read('events',contactTokens.facilitator)
      const event=events.find(r=>r.title==='Local planning day')
      assert(event&&Number(event.coming)===1)
      const reply=async(token,data,status)=>{
        const res=await admin.request.put(base+'/api/events/'+event.id+'/answer',{headers:{Authorization:'Bearer '+token},data})
        assert.equal(res.status(),status)
      }
      await reply(student,{attending:'yes'},422)
      await reply(student,{attending:true},200)
      await reply(student,{attending:true},200)
      assert.equal(Number((await read('events',student)).find(r=>r.id===event.id).coming),2)
      await reply(student,{attending:false},200)
      assert.equal(Number((await read('events',student)).find(r=>r.id===event.id).coming),1)
      checked.push('Calendar creation, in-app reminder, persisted and repeat-safe RSVP')
      await visit(admin,'exams')
      await admin.getByText('Fixture assigned exam',{exact:true}).first().waitFor()
      await admin.waitForTimeout(450)
      await screenshot('assessments')
      await admin.locator('article').filter({hasText:'Fixture assigned exam'}).getByRole('button',{name:'Enter marks'}).click()
      const marks=admin.locator('input[id^="marks-"]')
      await marks.first().press('Enter')
      assert(await marks.nth(1).evaluate(el=>el===document.activeElement))
      checked.push('Keyboard advance in marks')
      await visit(admin,'assignments')
      await admin.getByRole('button',{name:'Assignment road'}).waitFor()
      await admin.locator('article').first().waitFor()
      await visit(admin,'grades')
      await admin.getByRole('button',{name:'List',exact:true}).waitFor()
      await admin.locator('article').first().waitFor()
      checked.push('Assignment road and result cards')
      await visit(admin,'settings?tab=school')
      const calendar=admin.locator('section').filter({has:admin.getByRole('heading',{name:'Academic calendar',exact:true})}).last()
      const dates=calendar.locator('input[type=date]')
      await dates.first().waitFor()
      const initial=await dates.nth(3).inputValue()
      await dates.nth(3).fill(await dates.nth(1).inputValue())
      assert(await calendar.getByRole('button',{name:'Save calendar'}).isDisabled())
      await dates.nth(3).fill(initial)
      const year=(await dates.first().inputValue()).slice(0,4)
      if(year==='2027')assert.equal(await dates.nth(0).inputValue(),'2027-01-13')
      await calendar.getByRole('button',{name:'Save calendar'}).click()
      await calendar.getByText('Calendar saved.',{exact:true}).waitFor()
      await calendar.screenshot({path:process.env.CAMPUS_PROOF+'/periods.png'})
      checked.push('Blocked overlapping periods and saved school calendar')
      const announcements=async p=>{
        await visit(p,'school-inbox')
        await p.getByRole('button',{name:'Announcements',exact:true}).first().click()
      }
      await visit(admin,'school-inbox')
      await admin.getByRole('button',{name:'Ask yes or no',exact:true}).waitFor()
      await admin.getByText('Loading messages...', {exact:true}).waitFor({state:'hidden'})
      await screenshot('inbox')
      await admin.getByRole('button',{name:'Ask yes or no',exact:true}).click()
      await admin.locator('#announcement-audience').selectOption('school')
      await admin.locator('input[name=title]').fill('Synthetic local question')
      await admin.locator('textarea[name=details]').fill('Can you join the revision group?')
      await admin.getByRole('button',{name:'Publish announcement',exact:true}).click()
      await admin.getByText('Announcement published.',{exact:true}).waitFor()
      const pupil=await openAs('learner')
      await visit(pupil,'school-inbox')
      await pupil.getByRole('region',{name:'Combined inbox'}).locator('article').filter({hasText:'Synthetic local question'}).getByRole('button',{name:'Open announcement'}).click()
      const question=p=>p.locator('article').filter({hasText:'Synthetic local question'})
      await question(pupil).getByRole('button',{name:'Yes',exact:true}).click()
      await question(pupil).getByText(/Your answer.*Yes/).waitFor()
      await announcements(admin)
      await question(admin).getByRole('button',{name:'View acknowledgements'}).click()
      await question(admin).getByText('Yes 1',{exact:true}).first().waitFor()
      await question(admin).screenshot({path:process.env.CAMPUS_PROOF+'/answer.png'})
      checked.push('Administrator question, learner Yes, author count')
      await admin.goto(base+'/help-center')
      await admin.getByRole('button',{name:'Read messages',exact:true}).click()
      await screenshot('help')
      await admin.getByText('Show me on the real page',{exact:true}).click()
      await admin.locator('[data-guide=refresh][data-spotlight=true]').waitFor()
      checked.push('Guided Help highlights the live inbox button')
      for(let i=0;i<26;i++){
        const result=await admin.request.post(base+'/api/school-announcements',{headers:{Authorization:'Bearer '+contactTokens.facilitator},data:{
          notice_code:(1000+i).toString(16).padStart(32,'0'),title:'Synthetic history '+i,details:'Archive verification',audience:'school',reply_mode:'none',reply_options:[]}})
        assert.ok(result.ok(),'Create archive item '+i+' '+result.status())
      }
      await visit(pupil,'school-inbox')
      const feed=pupil.getByRole('region',{name:'Combined inbox'})
      await feed.getByText('Load older messages',{exact:true}).click()
      await feed.locator('article').filter({hasText:'Synthetic history 0'}).getByText('Open announcement').click()
      await pupil.getByText('Synthetic history 0',{exact:true}).waitFor()
      checked.push('Open older history beyond first 25')
      const headers={Authorization:'Bearer '+contactTokens.learner}
      const closed=await pupil.request.post(base+'/api/school-announcements/'+(1000).toString(16).padStart(32,'0')+'/acknowledge',{headers,data:{}})
      assert.equal(closed.status(),403)
      const contacts=(await (await pupil.request.get(base+'/api/chat/participants',{headers})).json()).data
      assert(contacts.every(c=>['teacher','admin'].includes(c.role)))
      const office=contacts.find(c=>c.role==='admin')
      assert(office)
      const chat=(await (await pupil.request.post(base+'/api/chat/threads',{headers,data:{participant_ids:[Number(office.id)]}})).json()).data
      for(let i=0;i<51;i++){
        const response=await pupil.request.post(base+'/api/chat/threads/'+chat.thread_id+'/messages',{headers,data:{message:'Archive sample '+i}})
        assert.ok(response.ok(),'Chat history item '+i+' '+response.status())
      }
      await visit(pupil,'school-inbox')
      await feed.locator('article').filter({hasText:'Archive sample 50'}).getByText('Open private chat').click()
      const earlier=pupil.waitForResponse(r=>r.url().includes('/messages?')&&r.url().includes('before='))
      await pupil.getByText('Load earlier messages',{exact:true}).click()
      const archive=await earlier
      assert.equal(archive.status(),200)
      assert((await archive.json()).data.some(row=>row.content==='Archive sample 0'))
      await pupil.getByText('Archive sample 0',{exact:true}).waitFor()
      checked.push('School office conversation and earlier chat beyond latest 50')
      await visit(pupil,'school-inbox')
      await pupil.getByRole('button',{name:'Private chat',exact:true}).click()
      await pupil.getByText('Show teachers',{exact:true}).click()
      await pupil.getByText('Message office',{exact:true}).first().waitFor()
      await admin.setViewportSize({width:390,height:844})
      await admin.goto(base+'/help-center')
      await admin.getByRole('button',{name:'Read messages',exact:true}).click()
      await admin.locator('main img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
      await screenshot('help-phone')
      assert(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      checked.push('Student office contact and phone Help')
      await admin.setViewportSize({width:1440,height:900})
      const headersAdmin={Authorization:'Bearer '+contactTokens.facilitator}
      for(const title of ['Science in the field','Stories at sunrise','Finding the stars']){
        const created=await admin.request.post(base+'/api/library/books',{headers:headersAdmin,data:{title,total_copies:3,author:'Sample Author'}})
        assert(created.ok(),'Library book '+created.status())
      }
      await visit(admin,'library')
      const shelf=admin.getByRole('region',{name:'Bookshelf'})
      await shelf.getByText('Overdue loan',{exact:true}).first().waitFor()
      const book=shelf.locator('article').filter({hasText:'Science in the field'})
      await book.getByText('3 of 3 available').waitFor()
      const bounds=await shelf.boundingBox()
      const rail=await admin.locator('.school-workspace > aside').first().boundingBox()
      assert(rail.width>=200&&bounds.x>=256&&bounds.x>=rail.x+rail.width,JSON.stringify({bounds,rail}))
      await admin.waitForTimeout(500)
      assert((await shelf.boundingBox()).x>=256)
      await screenshot('shelf')
      await book.getByRole('button',{name:'Lend a book'}).click()
      await admin.locator('#borrower').selectOption({index:1})
      await admin.getByRole('button',{name:'Confirm loan'}).click()
      await book.getByText('2 of 3 available').waitFor()
      await admin.reload()
      await book.getByText('2 of 3 available').waitFor()
      await admin.locator('summary').filter({hasText:'Loans and returns'}).click()
      await admin.locator('details article').filter({hasText:'Science in the field'}).getByRole('button',{name:'Return'}).click()
      await book.getByText('3 of 3 available').waitFor()
      checked.push('Library shelf, overdue marker, lend, reload and return')
      for(const [slug,label] of [['alumni','Class of 2025'],['admissions','Ari Applicant'],['discipline',''],['opportunities','Science fair']]){
        await visit(admin,slug)
        const item=admin.locator('main [data-phase-action]').filter({hasText:label}).first()
        await item.click({timeout:5500})
        if(slug==='alumni'){
          const download=admin.waitForEvent('download',{timeout:4000})
          await admin.getByRole('button',{name:'Download invitation'}).click()
          const file=await download
          const path=process.env.CAMPUS_PROOF+'/invitation.txt'
          await file.saveAs(path)
          const letter=readFileSync(path,'utf8')
          assert.match(letter,/Class of 2025/)
          assert.doesNotMatch(letter,/Fiction|@/)
        }
        if(slug==='discipline'){
          const more=admin.locator('main summary').filter({hasText:/^More$/}).first()
          const edit=admin.getByRole('button',{name:'Edit',exact:true}).first()
          assert.equal(await edit.isVisible(),false)
          await more.click()
          await edit.waitFor({timeout:3000})
          await more.click()
        }
        if(slug==='discipline')await admin.getByText('Organised the reading corner',{exact:true}).first().waitFor({timeout:4000})
        if(slug==='admissions')await admin.getByRole('button',{name:'Meet them'}).first().waitFor({timeout:4000})
        if(slug==='opportunities')assert.equal(await admin.getByRole('link',{name:/Apply/}).first().getAttribute('href',{timeout:4000}),'https://example.invalid/fair')
        for(const width of [1440,390]){
          await admin.setViewportSize({width,height:width===390?844:960})
          await screenshot(slug+'-'+width)
          assert(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        }
        checked.push('Populated '+slug+' desktop and phone')
      }

      assert.deepEqual(errors,[])
      console.log(JSON.stringify({checked,pageErrors:0}))
      return
    }
    if(homesOnly && ['tasks','combined'].includes(process.env.CAMPUS_FOUR)){
      const page=await openAs('facilitator')
      await visit(page,'tasks')
      await page.getByRole('button',{name:'Add Task',exact:true}).click()
      await page.locator('#core-title').fill('Check library books')
      await page.locator('#core-due_date').fill('2025-01-01')
      const created=page.waitForResponse(r=>r.url().endsWith('/tasks')&&r.request().method()==='POST')
      await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click()
      const result=await created
      assert(result.ok(),String(result.status()))
      const lane=name=>page.getByRole('region',{name,exact:true})
      const task=name=>lane(name).locator('article').filter({hasText:'Check library books'})
      await task('To do').getByText('Late',{exact:true}).waitFor()
      const saved=()=>page.waitForResponse(r=>r.url().includes('/tasks/')&&r.request().method()==='PUT')
      await page.setViewportSize({width:1440,height:900})
      await page.waitForTimeout(400)
      const move=saved()
      await task('To do').dragTo(lane('Doing'))
      assert((await move).ok())
      await page.reload()
      await task('Doing').waitFor()
      await page.screenshot({path:process.env.CAMPUS_PROOF+'/board.png',fullPage:true})
      await page.setViewportSize({width:390,height:844})
      const finish=saved()
      await task('Doing').locator('select').selectOption('completed')
      assert((await finish).ok())
      await page.reload()
      await task('Done').waitFor()
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.screenshot({path:process.env.CAMPUS_PROOF+'/board-phone.png',fullPage:true})
      assert.deepEqual(errors,[])
      checked.push('Created overdue task, dragged to Doing and completed on phone with reload after each change')
      if(process.env.CAMPUS_FOUR==='tasks'){
        console.log(JSON.stringify({checked,pageErrors:0}))
        return
      }
    }
    if(homesOnly && process.env.CAMPUS_FOUR){
      const page=await openAs('teacher')
      const snap=async (name,width)=>{
        await page.setViewportSize({width,height:width===390?844:900})
        await page.waitForTimeout(400)
        await page.screenshot({path:process.env.CAMPUS_PROOF+'/'+name+'-'+width+'.png',fullPage:true})
      }
      for(const path of ['students','classes','attendance']){
        await visit(page,path)
        await page.waitForLoadState('networkidle')
        for(const w of [1440,390])await snap(path,w)
      }
      if(process.env.CAMPUS_FOUR!=='before'){
        const group=page.getByLabel('Register class',{exact:true})
        await group.selectOption({label:'Sunbirds'})
        const faces=page.locator('.rollFaces>div')
        await faces.nth(29).waitFor()
        assert.equal(await faces.count(),30)
        const started=Date.now()
        await page.getByRole('button',{name:'Everyone is here'}).click()
        await faces.first().locator('button').first().click()
        await faces.nth(1).getByText('Note',{exact:true}).click()
        await page.getByLabel('Attendance mark').selectOption('half_day')
        await page.getByLabel('Register note').fill('Fixture early collection')
        await page.getByRole('button',{name:'Apply mark'}).click()
        await page.context().setOffline(true)
        await page.getByRole('button',{name:'Save register'}).click()
        await page.getByText(/Queued in this tab/).waitFor()
        const saved=page.waitForResponse(r=>r.url().endsWith('/attendance/bulk'))
        await page.context().setOffline(false)
        const response=await saved
        assert.equal(response.status(),200,(await response.text()).slice(0,180))
        const elapsed=Date.now()-started
        assert(elapsed<60000)
        await page.getByText('Register saved.',{exact:true}).waitFor()
        await snap('marked',390)
        const batch=response.request().postDataJSON()
        assert.equal(batch.attendance.length,30)
        const replay=await page.context().request.post(base+'/api/attendance/bulk',{headers:{Authorization:'Bearer '+testRoles.teacher},data:batch})
        assert.equal(replay.status(),409)
        await page.reload()
        await group.selectOption({label:'Sunbirds'})
        await faces.nth(29).waitFor()
        assert.equal(await faces.locator('[disabled]').count(),30)
        for(const [mark,count] of [['late',1],['present',28],['half_day',1]])assert.equal(await page.locator('.rollFaces>div[data-mark='+mark+']').count(),count)
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        await visit(page,'students')
        const wall=page.locator('[aria-label="Faces"]')
        await wall.getByRole('button',{name:/Bird 01/}).click()
        await page.getByRole('dialog').getByText('Last ten register days').waitFor()
        await page.keyboard.press('Escape')
        await page.getByRole('button',{name:'List',exact:true}).click()
        await byRow(page,'Bird 01').waitFor()
        checked.push('Teacher opens a learner, sees attendance and switches back to List')
        const admin=await openAs('facilitator')
        await visit(admin,'students')
        await admin.getByRole('button',{name:/^Add (student|learner)$/i}).click()
        const form=admin.getByRole('dialog')
        await form.locator('#core-first_name').fill('Example')
        await form.locator('#core-last_name').fill('Sunbird')
        await form.getByRole('button',{name:'Next step'}).click()
        assert.equal(await form.locator('#core-grade').inputValue(),'Grade 1')
        await admin.keyboard.press('Escape')
        await visit(admin,'classes?directory=1')
        await admin.getByRole('button',{name:/^Add (class|course)$/i}).click()
        const teacherChoices=form.getByRole('group',{name:'Who runs it?'})
        await teacherChoices.getByRole('button').first().click()
        assert(await form.locator('#core-class_teacher_id').inputValue())
        await form.locator('#core-name').fill('Fixture Geography')
        await form.locator('#core-grade').fill('Grade 4')
        await form.getByRole('button',{name:'sport',exact:true}).click()
        await form.getByRole('heading',{name:'Fixture Geography'}).waitFor()
        await admin.screenshot({path:process.env.CAMPUS_PROOF+'/course-preview.png'})
        const created=admin.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/classes'))
        await form.getByRole('button',{name:'Save',exact:true}).click()
        const result=await created
        assert(result.ok(),String(result.status())+(await result.text()).slice(0,150))
        await visit(admin,'classes')
        await admin.reload()
        const cover=admin.getByRole('button',{name:'Fixture Geography',exact:true}).locator('img')
        await cover.waitFor()
        assert.match(await cover.getAttribute('src'),/subject-sport/)
        checked.push('Admin checks learner defaults and saves a course with a chosen picture across reload')
        await admin.locator('article').filter({hasText:'Test class'}).getByLabel('Class portraits').first().waitFor()
        const educator=await openAs('assignedTeacher')
        await visit(educator,'students')
        await educator.getByLabel('Faces',{exact:true}).getByRole('button',{name:/First Learner/}).first().click()
        await educator.getByText('Message home',{exact:true}).click()
        const contacts=educator.waitForResponse(r=>r.url().includes('/chat/family-participants?learner_id='))
        await educator.getByRole('button',{name:'Show contacts'}).click()
        const family=await contacts
        assert(family.ok(),String(family.status()))
        const eligible=(await family.json()).data
        assert(eligible.length&&eligible.every(x=>x.role==='parent'))
        await educator.getByRole('dialog').locator('select').selectOption({index:1})
        assert(await educator.getByRole('button',{name:'Open conversation'}).isEnabled())
        checked.push('Assigned teacher selects an eligible guardian without sending')
        const pupil=await openAs('learner')
        await visit(pupil,'classes')
        await pupil.getByRole('button',{name:'CSC111 Introduction to Programming',exact:true}).click()
        await pupil.getByRole('button',{name:'Subject guide',exact:true}).click()
        await pupil.reload()
        await pupil.getByText('How marks count',{exact:true}).waitFor()
        assert.equal(await pupil.getByRole('button',{name:'Edit guide'}).count(),0)
        const [guideFile]=await Promise.all([pupil.waitForEvent('download'),pupil.getByRole('button',{name:'Download guide PDF'}).click()])
        assert.equal(readFileSync(await guideFile.path()).subarray(0,5).toString(),'%PDF-')
        for(const width of [1440,390]){
          await pupil.setViewportSize({width,height:900})
          await pupil.waitForFunction(()=>document.querySelector('[data-module-hero]')?.clientWidth>=Math.min(innerWidth-80,720))
          assert((await pupil.getByText('What this module is about',{exact:true}).boundingBox()).width>=220)
          await pupil.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}))
          await pupil.waitForFunction(()=>document.querySelector('nav[aria-label="Class sections"]').getBoundingClientRect().top>=document.querySelector('[data-workspace-header]').getBoundingClientRect().bottom-1)
          await pupil.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
          await pupil.waitForTimeout(450)
          await pupil.screenshot({path:process.env.CAMPUS_PROOF+'/guide-'+width+'.png',fullPage:true})
          assert(await pupil.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        }
        await pupil.getByRole('button',{name:'Content',exact:true}).click()
        await pupil.getByRole('navigation',{name:'Module folders'}).getByRole('button',{name:'Textbooks'}).click()
        assert.equal(await pupil.getByText('Manage folders',{exact:true}).count(),0)
        const resources=async (classCode,body,token=contactTokens.assignedTeacher)=>{
          const url=base+'/api/academics/courses/'+classCode+'/materials?subject_code=FG00123456789'
          const headers={Authorization:'Bearer '+token}
          const ctx=educator.context().request
          const res=body?await ctx.post(url,{headers,data:{subject_code:'FG00123456789',folder:'notes',...body}}):await ctx.get(url,{headers})
          assert(res.ok(),classCode+' '+res.status())
          return (await res.json()).data
        }
        const prior='PR00123456789',current='AB00123456789'
        await resources(prior,{action:'link',title:'Earlier term reading',url:'https://example.invalid/reading',visibility:'visible'})
        const original=(await resources(prior)).items.find(x=>x.title==='Earlier term reading')
        assert(Number(original.live))
        await resources(current,{action:'copy',source_class:prior,id:original.id})
        const copied=(await resources(current)).items.find(x=>x.title===original.title)
        assert(copied&&!Number(copied.live)&&copied.id!==original.id)
        assert(!(await resources(current,null,contactTokens.learner)).items.some(x=>x.title===original.title))
        checked.push('Last semester content copied as a private draft hidden from the learner')
        checked.push('Learner opens guide after reload, downloads PDF and visits read-only folders')
        checked.push('30 marks including late and half day queued offline, synced and persisted in '+elapsed+' ms, duplicate blocked')
      }
      assert.deepEqual(errors,[])
      console.log(JSON.stringify({checked,pageErrors:0}))
      return
    }
    const platform = await openAs('platform');
    await visit(platform, '');
    const schoolSelect = platform.getByRole('combobox', { name: /Open a school/i });
    await schoolSelect.waitFor();
    assert.equal(await schoolSelect.getByRole('option', { name: 'Other Synthetic School' }).count(), 0);
    await schoolSelect.selectOption({ label: 'Synthetic IEOSUIA School' });
    await platform.getByRole('button', { name: 'Return to platform' }).waitFor();
    if(homesOnly){
      const page=platform;
        await platform.getByRole('button',{name:'Test role',exact:true}).click();
        await platform.getByRole('menuitem',{name:/teacher/i}).click();
        await platform.getByRole('button',{name:'Return to Owner access'}).click();
        await schoolSelect.waitFor();
        checked.push('Campus to Teacher to platform');
      await schoolSelect.selectOption({label:'Synthetic IEOSUIA School'});
      await platform.getByRole('button', { name: 'Return to platform' }).waitFor();
      const identity=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/me');
      await visit(page,'');
      const schoolUser=(await (await identity).json()).data;
      assert(schoolUser.school_test_roles.includes('teacher'));
      const routes=new Set(['/dashboard/settings?tab=roles','/help-center',...schoolUser.navigation.pages.filter(path=>/^\/(dashboard|communications)(\/|$)/.test(path)&&!path.includes(':'))]);
      for(const tab of ['account','school','users','roles','security','approvals','setup','school&focus=calendar'])routes.add('/dashboard/settings?tab='+tab);
      await visit(page,'staff');
      await page.getByRole('navigation',{name:'Staff directory'}).getByRole('link',{name:'Drivers'}).click();
      await page.waitForURL(base+'/dashboard/drivers');
      await page.route('**/api/admissions*',route=>route.fulfill({status:401,json:{success:false,message:'Invalid or expired token'}}),{times:1});
      await visit(page,'admissions');
      const recovered=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admissions'&&r.status()===200);
      await page.getByRole('button',{name:'Reopen school'}).click();
      await recovered;
      await page.getByRole('heading',{name:'Admissions',exact:true}).waitFor();
      checked.push('Staff navigation and 401 recovery');
      const results=[];
      const evidence=()=>{if(process.env.OVERVIEW_PROOF)require('node:fs').writeFileSync(process.env.OVERVIEW_PROOF+'/pages.json',JSON.stringify(results,null,2))};
      for(const path of routes){
        const check={path,failures:[]};
        results.push(check);
        const watch=r=>{if(r.status()>=400)check.failures.push([new URL(r.url()).pathname,r.status()])};
        page.on('response',watch);
        try{
          await page.goto(base+path,{waitUntil:'domcontentloaded'});
          await page.locator('main').first().waitFor();
          await page.waitForLoadState('networkidle');
          check.destination=new URL(page.url()).pathname+new URL(page.url()).search;
          check.loaded=await page.locator('main').count()>0;
          check.expired=/invalid or expired token|your session ended|reopen school/i.test(await page.locator('body').innerText());
        }catch(e){check.timeout=e.name;if(e.name!=='TimeoutError')throw e}finally{page.off('response',watch);evidence()}
      }
      assert(routes.size>12);
      assert.deepEqual(results.filter(row=>row.timeout||!row.loaded||row.expired||row.failures.length),[]);
      checked.push(routes.size+' campus pages');
      await visit(page,'settings?tab=school');
      const profile=page.getByRole('heading',{name:'School profile',exact:true});
      await profile.waitFor();
      const branding=page.getByRole('heading',{name:'School branding',exact:true});
      await branding.waitFor();
      const orig=page.viewportSize();
      for(const width of [1440,390]){
        await page.setViewportSize({width,height:960});
        const [a,b]=await Promise.all([profile.boundingBox(),branding.boundingBox()]);
        assert(width===1440 ? b.x>a.x+250 : b.y>a.y+200);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'school settings overflow '+width);
        if(process.env.OVERVIEW_PROOF)await page.screenshot({path:process.env.OVERVIEW_PROOF+'/settings-'+width+'.png',fullPage:true});
      }
      await page.setViewportSize(orig);
      await visit(page,'');
      await page.getByRole('heading',{name:/Welcome back/}).waitFor();
      await page.goto(base+'/guymhan');
      await page.getByRole('heading',{name:'Open platform management'}).waitFor();
      await page.getByRole('link',{name:'Stay in school'}).click();
      await page.getByRole('button',{name:'Return to platform',exact:true}).waitFor();
      checked.push('School settings profile and branding align across desktop and stack on mobile');
    }
    const [closed, readback] = await Promise.allSettled([
      platform.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/close-school'),
      platform.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me'),
      platform.getByRole('button', { name: 'Return to platform', exact: true }).click(),
    ]);
    assert.equal(closed.status, 'fulfilled', String(closed.reason));
    assert.equal(closed.value.status(), 200);
    assert.equal(readback.status, 'fulfilled', String(readback.reason));
    assert.equal(readback.value.status(), 200);
    assert.equal((await readback.value.json()).data.role, 'owner');
    await schoolSelect.waitFor();
    checked.push('Platform Owner opens only an eligible school as admin and can return to the platform');
    const auditLink = platform.getByRole('navigation',{name:'School workspace navigation'})
      .getByRole('link',{name:'Activity',exact:true});
    let auditStatus;
    platform.on('response',response => {
      if (new URL(response.url()).pathname === '/api/dashboard/activity') auditStatus = response.status();
    });
    await auditLink.click();
    await platform.getByRole('heading',{name:'Activity log',exact:true}).waitFor();
    // Story is now the default. Exercise both presentations and paginate, since
    // signed-in ownership checks create download evidence ahead of the sample.
    await platform.locator('main .storyLine').first().waitFor();
    await platform.getByRole('button',{name:'List',exact:true}).click();
    let matched=false,missingAction=false;
    const nextAudit=platform.getByRole('button',{name:'Next',exact:true});
    for(let i=0;i<5;i++){
      const rows=platform.locator('main tbody tr:visible');
      await rows.first().waitFor();
      const values=await rows.evaluateAll(list=>list.map(row=>Array.from(row.cells).map(cell=>cell.textContent?.trim())));
      matched ||=values.some(cells=>cells[2]==='Updated learner'&&cells[4]==='STU2026ABCDEF0123');
      missingAction ||=values.some(cells=>cells[2]==='Action not recorded');
      if((matched&&missingAction)||!await nextAudit.isEnabled())break;
      const [pageResponse]=await Promise.all([
        platform.waitForResponse(res=>new URL(res.url()).pathname==='/api/dashboard/activity'&&new URL(res.url()).searchParams.get('page')===String(i+2)),
        nextAudit.click()
      ]);
      assert.equal(pageResponse.status(),200);
      await platform.getByText('Page '+(i+2),{exact:true}).waitFor();
    }
    assert.equal(auditStatus,200);
    assert(matched,'Activity list should show the exact learner and updated action');
    assert(missingAction,'Activity list should show an explicit label for missing actions');
    checked.push('Platform Owner sees readable audit context');
    if (ownerWorkspaceOnly || homesOnly) {
      // Drive the actual callback script with the disposable fixture's session.
      // The live identity service and production records are never contacted.
      const callback = readFileSync(require('node:path').join(__dirname,'../../api/controllers/CentralAuthController.php'),'utf8')
        .split('private function completeBrowserLogin')[1].split('<script nonce="$nonce">')[1].split('</script>')[0];
      const handoff = base+'/fixture-signin';
      await platform.route(handoff, route => route.fulfill({contentType:'text/html',
        body:'<script>'+callback.replace('$session',()=>JSON.stringify([owner,'synthetic-refresh']))+'</script>'}));
      const remember=platform.getByRole('checkbox',{name:'Remember my last workspace'});
      const leave=platform.getByRole('button',{name:'Return to platform',exact:true});
      const campus=platform.getByRole('button',{name:'Open this campus',exact:true});
      const signin=async()=>{
        await platform.goto(handoff,{waitUntil:'commit'});
        await platform.waitForURL(url=>['/dashboard','/guymhan'].includes(url.pathname));
      };
      await visit(platform,'');
      await remember.waitFor();
      assert.equal(await remember.isChecked(),false);
      await remember.check();
      await campus.click();
      await leave.waitFor();
      assert(await remember.isChecked());
      let opened=0;
      platform.on('request',req=>{if(new URL(req.url()).pathname==='/api/auth/open-school')opened++});
      await signin();
      await leave.waitFor();
      assert.equal(opened,1);
      await platform.reload();
      await leave.waitFor();
      assert.equal(opened,1);
      await leave.click();
      await schoolSelect.waitFor();
      await signin();
      await schoolSelect.waitFor();
      assert.equal(opened,1);
      await schoolSelect.selectOption({label:'Synthetic IEOSUIA School'});
      await leave.waitFor();
      assert(await remember.isChecked());
      await platform.route('**/api/auth/me',async route=>{
        const r=await route.fetch();
        const json=await r.json();
        json.data.open_admin_schools=[];
        await route.fulfill({response:r,json});
      });
      await signin();
      await remember.waitFor();
      assert.equal(opened,2);
      assert.equal(await leave.count(),0);
      await platform.unroute('**/api/auth/me');
      await platform.reload();
      await schoolSelect.waitFor();
      await schoolSelect.selectOption({label:'Synthetic IEOSUIA School'});
      await leave.waitFor();
      await remember.uncheck();
      await signin();
      await leave.waitFor();
      assert.equal(opened,4);
      assert.equal(new URL(platform.url()).pathname,'/dashboard');
      await leave.click();
      await schoolSelect.waitFor();
      await platform.waitForURL(base+'/guymhan');
      checked.push('Default login opens the only eligible campus and platform return opens Guymhan');
      assert.equal(await remember.isChecked(),false);
      checked.push('Opt-in, card, fresh callback, reload, platform return, selector, revoked membership and opt-out');
      assert.deepEqual(errors, []);
      if (!homesOnly) {
        console.log(JSON.stringify({ checked, pageErrors: errors.length }));
        return;
      }
    }

    if (homesOnly) {
      const educator=await openAs('assignedTeacher');
      await visit(educator,'school-inbox');
      await educator.getByRole('button',{name:'Private chat',exact:true}).click();
      await educator.getByRole('button',{name:'Edit contact card'}).click();
      await educator.getByLabel('Office hours').fill('Friday 10:30');
      await educator.getByRole('button',{name:'Save contact card'}).click();
      await educator.getByText('Saved.',{exact:true}).waitFor();
      await educator.close();
      const pupil=await openAs('learner');
      await visit(pupil,'school-inbox');
      await pupil.getByRole('button',{name:'Private chat',exact:true}).click();
      await pupil.getByRole('button',{name:'Show teachers'}).click();
      await pupil.getByText('Office hours · Friday 10:30',{exact:true}).waitFor();
      const section=pupil.getByRole('heading',{name:'My teachers',exact:true}).locator('..');
      // The fixture assigns both the regular educator and the preview teacher to this class.
      assert.equal(await section.getByRole('button',{name:'Message',exact:true}).count(),2);
      assert.equal(await section.getByText(/Unassigned Teacher/).count(),0);
      assert.equal(await section.locator('img,a[href^="mailto:"],a[href^="tel:"]').count(),0);
      await pupil.close();
      checked.push('Teacher office hours save and appear with Message and no private photo for the assigned learner');
      const adultPage=await openAs('adult');
      const me=adultPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/me');
      await visit(adultPage,'school-inbox');
      const profile=(await (await me).json()).data;
      assert.equal(profile.role,'student');
      assert(profile.navigation.actions.includes('inbox:sharing'));
      assert(profile.navigation.pages.includes('/dashboard/school-inbox'));
      const family=adultPage.getByRole('button',{name:'Family access',exact:true});
      await family.click().catch(async e=>{
        console.error(JSON.stringify({path:new URL(adultPage.url()).pathname,headings:await adultPage.locator('h1,h2').allTextContents(),buttons:await adultPage.getByRole('group',{name:'School inbox views'}).innerText({timeout:1000}).catch(()=>null)}));
        throw e;
      });
      assert.equal(await adultPage.getByRole('button',{name:'Health and consent'}).count(),0);
      const grant=adultPage.getByRole('button',{name:/^Share with /});
      const revoke=adultPage.getByRole('button',{name:/^Withdraw access for /});
      await grant.click();
      await revoke.waitFor();
      await visit(adultPage,'school-inbox');
      await family.click();
      await revoke.click();
      await grant.waitFor();
      await adultPage.context().close();
      checked.push('Adult student can grant and withdraw family access after reload outside the health pilot');

      const expected = {
        student:['My day','My subjects','Campus life','Meetings','Messages','My profile','Help'],
        parent:['My children','Class books','Reports','Health','Meetings','Messages','School life','My profile','Help'],
        teacher:['My day','My subjects','Register','Marking','My timetable','My learners','Tasks','Meetings','Messages','Campus life','My profile','Help'],
        admin:['Campus today','Admissions','People','Academics','Timetable','Register','Tests and marks','Events','Tasks','Meetings','Messages','Services','Reports','Settings','Help'],
        staff:['My tasks','Library desk','Transport desk','Events','Tasks','Meetings','Messages','My profile','Help'],
        driver:['My route','Passengers','My vehicle','Tasks','Meetings','Messages','My profile','Help'],
        master:['My schools','Compare','Admissions','People','Calendars','Tasks','Meetings','Messages','Settings','Help'],
        owner:['My schools','Customers','Business','Activity','Settings','Help'],
        developer:['System status','Errors','Integrations','Test a role','Help']
      };
      const observed = {};
      const mobile = {};
      const issues = [];
      for (const [role, menu] of Object.entries(expected)) {
        const page = await openAs(role==='owner'?'platform':role);
        const authentication = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me' && response.status()===200);
        const home = page.waitForResponse(response => new URL(response.url()).pathname === '/api/home/'+role);
        await visit(page, '');
        assert.equal((await home).status(),200,role);
        await page.getByRole('heading',{name:/Welcome back/}).waitFor();
        await page.locator('nav[aria-label="School workspace navigation"]:visible > ul > li').first().waitFor();
        const currentProfile=(await (await authentication).json()).data;
        if(process.env.OVERVIEW_PROOF&&['admin','owner'].includes(role)){
          await page.screenshot({path:process.env.OVERVIEW_PROOF+'/'+role+'.png',fullPage:true});
        }
        if(role==='owner'){
          await page.waitForURL(base+'/guymhan');
          await page.getByRole('navigation',{name:'Platform tools'}).waitFor();
        } else {
          const reloadedHome=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/home/'+role);
          await page.goto(base+'/guymhan');
          await page.waitForURL(base+'/dashboard');
          assert.equal((await reloadedHome).status(),200,role);
          await page.getByRole('heading',{name:/Welcome back/}).waitFor();
          assert.equal(await page.getByRole('navigation',{name:'Platform tools'}).count(),0);
        }
        if(process.env.CAMPUS_PROOF){
          const folder=process.env.CAMPUS_PROOF
          require('fs').mkdirSync(folder,{recursive:true})
          const orig=page.viewportSize()
          for(const width of [1440,390]){
            await page.setViewportSize({width,height:width===390?844:960})
            await page.waitForTimeout(450)
            assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),role+' overflow '+width)
            if(width===390)assert.equal(await page.locator('.school-workspace .fixed.bottom-0.grid > *').count(),4)
            await page.screenshot({path:folder+'/'+role+'-'+width+'.png',fullPage:true})
          }
          await page.setViewportSize(orig)
        }
        const labels = await page.locator('nav[aria-label="School workspace navigation"]:visible > ul > li > [title]')
          .evaluateAll(items=>items.map(item=>item.title));
        const sidebar=page.locator('nav[aria-label="School workspace navigation"]:visible')
        assert.equal(await sidebar.locator('[aria-current=page]').count(),1)
        assert.equal(await sidebar.locator('button').count(),0)
        const links=await sidebar.locator('a').evaluateAll(list=>list.map(a=>a.href))
        assert.equal(new Set(links).size,links.length)

        assert.equal(currentProfile.role,role);
        const setup=page.getByRole('region',{name:'Getting started',exact:true});
        await setup.getByText('Your setup',{exact:true}).waitFor();
        assert.equal(await setup.locator('a[href="/dashboard/settings?tab=roles"]').count(),
          currentProfile.navigation.actions.includes('settings:roles')?1:0,role+' roles link');
        assert.equal(await setup.locator('a[href="/dashboard/work-reports"]').count(),
          currentProfile.navigation.pages.includes('/dashboard/work-reports')?1:0,role+' downloads link');
        const reviewed=setup.getByRole('checkbox',{name:'Reviewed Explore Help'});
        await reviewed.check();
        if(role==='teacher'){
          await page.reload({waitUntil:'domcontentloaded'});
          await reviewed.waitFor();
          assert(await reviewed.isChecked(),'personal onboarding survives reload');
        }
        await reviewed.uncheck();
        const tertiary=['university','college'].includes(currentProfile.school_type);
        const terms={'My subjects':'My subjects','My classes':'My classes','My learners':'My students','Academics':'Academics'};
        const intended=menu.map(label=>tertiary?(terms[label]??label):label);
        assert.equal(labels[0],intended[0],role);
        assert.deepEqual(labels,intended,role);
        if(role!=='owner')assert.equal(await sidebar.getByRole('link',{name:'Activity',exact:true}).count(),0);
        assert(!await page.getByText(/Changes save in this test school/).count(),role);
        if(role==='parent'){
          const children=page.locator('main button.dayTile')
          await children.nth(1).waitFor()
          assert.equal(await children.count(),2)
          await children.nth(1).click()
          await page.locator('main button.dayTile[aria-pressed=true]').filter({hasText:'Second Learner'}).waitFor()
          await children.first().click()
          const yes=page.getByRole('button',{name:'Yes',exact:true})
          await yes.waitFor()
          const reply=page.waitForResponse(r=>/school-notices\/[^/]+\/respond$/.test(r.url()))
          await yes.click()
          assert((await reply).ok())
          await page.reload()
          await page.getByText('No replies due.',{exact:true}).waitFor()
          checked.push('Parent switches learners and saves a synthetic permission reply after reload')
        }
        if(role==='owner'){
          const entry=page.getByRole('button',{name:'Open this campus',exact:true})
          await entry.waitFor()
          assert.equal(await entry.count(),1)
          await entry.click()
          await page.getByRole('button',{name:'Return to platform'}).click()
          await page.getByRole('combobox',{name:/Open a school/}).waitFor()
          checked.push('Owner campus card enters one permitted school and returns')
        }
        if(role==='teacher') {
          const report=await openAs('teacher');
          const ready=report.waitForResponse(r=>new URL(r.url()).pathname==='/api/reports/workspace');
          await visit(report,'reports');
          assert.equal((await ready).status(),200);
          await report.getByRole('heading',{name:'My assigned classes',exact:true}).waitFor();
          await report.getByRole('button',{name:'List',exact:true}).first().click();
          await report.getByRole('heading',{name:'Active learners by grade',exact:true}).waitFor();
          assert.equal(await report.getByRole('button',{name:/^(Export report|Share as PDF)$/}).count(),0);
          assert.equal(await report.locator('#workspace-report-format').count(),0);
          assert.equal(await report.locator('#workspace-report-school option[value=all]').count(),0);
          await report.close();
        }
        if(role==='student') {
          assert.equal(await page.getByRole('button',{name:/Ask Lufuno/i}).count(),0);
          const tree=page.locator('.student-growth img');
          await tree.waitFor();
          const stages=['1-seed','2-sprout','3-sapling','4-tree','5-bloom'];
          const probe=await openAs('student');
          let score=0;
          await probe.route(base+'/api/home/student',async route=>{
            const response=await route.fetch();
            const json=await response.json();
            const growth=json.data.blocks.learning.data.growth;
            Object.assign(growth,{completed:score,total:100});
            await route.fulfill({response,json});
          });
          for(const [value,stage] of [[0,0],[9,0],[10,1],[24,1],[25,2],[59,2],[60,3],[99,3],[100,4],[5,4]]){
            score=value;
            await probe.goto(base+'/dashboard',{waitUntil:'domcontentloaded'});
            const img=probe.locator('.student-growth img');
            await img.waitFor();
            assert((await img.getAttribute('src')).endsWith('baobab-'+stages[stage]+'.svg'),String(score));
            await img.evaluate(img=>img.decode());
          }
          await probe.context().close();
          checked.push('All five tree boundaries and highest stage after refresh with synthetic counts');
          await visit(page,'my-modules');
          await page.waitForURL(base+'/dashboard/classes');
          await page.getByRole('heading',{name:'Subjects',exact:true}).waitFor();
          await visit(page,'learning-center');
          await page.waitForURL(base+'/help-center');
          await page.getByRole('heading',{name:'What do you need help with?',exact:true}).waitFor();
        }
        if(role==='student'){
          await visit(page,'campus-life');
          await page.getByRole('heading',{name:'Campus life',exact:true}).waitFor();
          await page.getByText('Enrolled route',{exact:true}).waitFor();
          assert.equal(await page.getByText('Unassigned route',{exact:true}).count(),0);
          await page.getByRole('heading',{name:'My library loans'}).waitFor();
        }
        if(role==='driver') await page.getByRole('link',{name:'Passengers',exact:true}).waitFor();
        if(role==='driver'){
          await page.getByRole('button',{name:'Start trip'}).click();
          await page.getByRole('button',{name:/^Board /}).first().click();
          await page.getByText('Boarded',{exact:true}).waitFor();
          await page.reload();
          await page.getByText('Boarded',{exact:true}).waitFor();
          await page.getByText('Departs at 23:59',{exact:true}).waitFor()
          await page.getByRole('button',{name:'Finish trip'}).click();
          await page.getByRole('button',{name:'Start trip'}).waitFor();
        }
          if(role==='master'){
          const verify=await openAs('admin')
          const ready=verify.waitForResponse(r=>new URL(r.url()).pathname==='/api/home/admin')
          await visit(verify,'')
          const stats=(await (await ready).json()).data.blocks.campus.data.punctuality
          assert.equal(Number(stats.total),1)
          assert.equal(Number(stats.timely),1)
          await verify.context().close()
          checked.push('Planned departure and completed trip are counted in school time')

          await visit(page,'settings');
          await page.getByRole('heading',{name:'Group settings'}).waitFor();
          await page.getByRole('link',{name:'Compare schools',exact:true}).last().click();
          await page.locator('#workspace-report-school').waitFor();
        }
        if(process.env.ACADEMIXY_MOBILE_REVIEW==='1') {
          await page.emulateMedia({reducedMotion:'reduce'});
          await page.setViewportSize({width:390,height:844});
          await page.goto(base+'/dashboard');
          await page.getByRole('button',{name:'Open navigation'}).click();
          const nav=page.locator('nav[aria-label="School workspace navigation"]:visible');
          await nav.locator('li').first().waitFor();
          for(let i=0;i<60;i++){
            const closed=nav.locator('button[aria-expanded=false]').first();
            if(!await closed.count()) break;
            await closed.click();
          }
          const paths=await nav.locator('a[href]').evaluateAll(links=>Array.from(new Set(links.map(a=>a.pathname+a.search))));
          assert(paths.length>=3,role+' menu unavailable');
          mobile[role]=paths;
          for(const path of paths){
            assert(path.startsWith('/')&&!path.startsWith('//'));
            const failed=[];
            const collect=r=>{if(r.status()>=400&&new URL(r.url()).pathname.startsWith('/api/'))failed.push(r.status()+' '+new URL(r.url()).pathname)};
            page.on('response',collect);
            await page.goto(base+path,{waitUntil:'domcontentloaded'});
            await page.locator('main').first().waitFor({timeout:5000}).catch(()=>{});
            await page.waitForLoadState('networkidle',{timeout:4500}).catch(()=>failed.push('not idle'));
            page.off('response',collect);
            const result=await page.evaluate(()=>{
              const main=document.querySelector('main');
              const width=document.documentElement.scrollWidth;
              const body=main?.innerText.trim()||'';
              const problem=!body||/^(404|Page not found)|Route not found|Internal server error/i.test(body);
              return {width,problem,actual:location.pathname,heading:main?.querySelector('h1,h2')?.textContent};
            });
            if(result.width>390||result.problem||failed.length) issues.push({role,path,...result,failed});
            if(role==='student'&&path==='/dashboard'){
              const growth=page.locator('.student-growth');
              await growth.waitFor();
              assert(await growth.locator('img').evaluate(el=>el.naturalWidth>0));
              assert.equal(await growth.locator('img').evaluate(el=>getComputedStyle(el).animationName),'none');
            } else if(role!=='student') assert.equal(await page.locator('.student-growth').count(),0);
          }
        }
        if(role==='student'){
          await page.setViewportSize({width:1440,height:960})
          await visit(page,'')
          assert.equal(await sidebar.locator('a[href*="?area="]').count(),0)
          const subjects=sidebar.locator('a[href="/dashboard/classes"]')
          await subjects.click()
          await page.getByRole('heading',{name:'Subjects',exact:true}).waitFor()
          assert.equal(await sidebar.locator('[aria-current=page]').count(),1)
          assert.equal(await subjects.getAttribute('aria-current'),'page')
        }
        if(['teacher','admin','owner','parent','master'].includes(role)){
          await page.setViewportSize({width:1440,height:960})
          await visit(page,'')
          const directory=sidebar.locator('a[href*="?area="]').first()
          await directory.click()
          await page.locator('main .campusHome .grid a[href]').first().waitFor()
          assert.equal(await sidebar.locator('[aria-current=page]').count(),1)
          assert.equal(await sidebar.locator('[aria-current=page]').getAttribute('title'),await directory.getAttribute('title'))
        }
        observed[role]=labels;
        checked.push(role+' home and menu');
        await page.context().close();
      }
      if(issues.length) console.error(JSON.stringify(issues));
      assert.deepEqual(errors, []);
      assert.deepEqual(issues,[],JSON.stringify(issues));
      console.log(JSON.stringify({checked,observed,mobile,pageErrors:errors.length}));
      return;
    }

    const leadership = await openAs('admin');
    for (const id of records.teacherProfiles) {
      await visit(leadership, 'teachers/' + id);
      await leadership.getByRole('tab', { name: 'Qualifications', exact: true }).click();
      await leadership.getByText('Fixture teaching diploma', { exact: true }).waitFor();
      await leadership.getByText('Test subject', { exact: true }).waitFor();
      await leadership.getByRole('tab', { name: 'Classes', exact: true }).click();
      await leadership.getByText('Test class', { exact: true }).waitFor();
    }
    checked.push('Qualifications and Classes render the actual lecturer data on both profiles');

    await visit(leadership, 'students');
    await leadership.getByRole('button', { name: /^Add (learner|student)$/i }).click();
    let dialog = leadership.getByRole('dialog');
    await dialog.locator('#core-first_name').fill('Test')
    await dialog.locator('#core-last_name').fill('Example')
    await dialog.getByRole('button',{name:'Next step'}).click()
    assert.equal(await dialog.getByLabel('Grade', { exact: true }).inputValue(), 'Grade 1');
    await dialog.getByText(/New records use Grade 1/).waitFor();
    await leadership.keyboard.press('Escape');
    await leadership.getByRole('button',{name:'List',exact:true}).click()
    await byRow(leadership, /Audit fixture.*Updated/).waitFor();
    assert.equal(await byRow(leadership, /Audit fixture.*Updated/).getByRole('button', { name: 'Deactivate' }).count(), 0);
    await leadership.getByRole('row').filter({ hasText: 'Preview' }).first().getByRole('button', { name: 'Deactivate', exact: true }).click();
    const confirm = leadership.getByRole('alertdialog');
    await confirm.getByText(/record and its history are kept/i).waitFor();
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
    checked.push('Student grade default is visible and deactivation explains retained history');

    await visit(leadership, 'attendance');
    await leadership.getByRole('button', { name: 'Add Attendance', exact: true }).click();
    dialog = leadership.getByRole('dialog');
    await dialog.getByText(/Present means the learner attended on time.*Excused/).waitFor();
    await leadership.keyboard.press('Escape');
    checked.push('Attendance status explains the actual options');

    const parent = await openAs('parent');
    await visit(parent, 'grades');
    await parent.getByText(/^74(?:\.00)?%$/).waitFor();
    await parent.getByText(/^82(?:\.00)?%$/).waitFor();
    await visit(parent, 'attendance');
    await byRow(parent, /Second Learner/).first().waitFor();
    assert.equal(await byRow(parent,/Second Learner/).count(),4);
    await byRow(parent, /Preview.*student/i).waitFor();
    assert.equal(await byRow(parent, 'First Learner').count(), 0);
    await visit(parent, 'assignments');
    await byRow(parent, 'Test-role assignment').waitFor();
    assert.equal(await byRow(parent,'Fixture protected draft').count(), 0);
    checked.push('Parent sees both linked learners and only visible assignments');

    const teacher = await openAs('teacher');
    const schoolTotals = [];
    teacher.on('request', request => {
      if (new URL(request.url()).pathname === '/api/reports/core') schoolTotals.push(request.url());
    });
    await visit(teacher, '');
    await teacher.getByRole('heading', { name: /Welcome back/ }).waitFor();
    assert.deepEqual(schoolTotals, []);
    assert.equal(await teacher.getByText('Dashboard figures could not be loaded.').count(), 0);
    checked.push('Teacher home loads without requesting the school-wide totals');
    const search = teacher.getByRole('searchbox', { name: 'Search workspace', exact: true });
    await search.fill('second');
    await teacher.getByRole('list', { name: 'Workspace search results' })
      .getByRole('link', { name: 'Second Learner Test', exact: true }).waitFor();
    await search.fill('other learner');
    await teacher.getByText('No matching results', { exact: true }).waitFor();
    await search.press('Escape');
    checked.push('Workspace search finds an assigned learner and excludes the other school');

    await visit(teacher, 'classes');
    const courseCard = teacher.getByRole('button',{name:'Test subject',exact:true});
    await courseCard.locator('xpath=ancestor::article').getByText(/Test class/).waitFor();
    await courseCard.locator('img').click();
    await teacher.getByRole('heading',{name:'Test subject',exact:true}).waitFor();
    const hero = teacher.locator('main img.object-contain').first();
    assert.equal(await hero.evaluate(node=>getComputedStyle(node).objectFit),'contain');
    assert((await hero.boundingBox()).height>=320);
    checked.push('Subject cover opens the assigned subject and the desktop hero shows the full image');
    for(const width of [1440,1024,390]){
      await teacher.setViewportSize({width,height:850});
      for(const [w,h] of [[900,600],[960,540],[420,640]]){
        const shape=await hero.evaluate(async(img,[w,h])=>{
          const canvas=document.createElement('canvas');
          canvas.width=w; canvas.height=h;
          const ctx=canvas.getContext('2d');
          ctx.fillStyle='#145a74';ctx.fillRect(0,0,w,h);
          img.src=canvas.toDataURL();
          await img.decode();
          const box=img.getBoundingClientRect();
          return [img.naturalWidth,img.naturalHeight,getComputedStyle(img).objectFit,box.left>=0&&box.right<=innerWidth+1];
        },[w,h]);
        assert.deepEqual(shape,[w,h,'contain',true],String(width));
      }
    }
    await teacher.setViewportSize({width:1280,height:900});
    checked.push('Nine hero shape and viewport combinations keep the full image in the viewport');

    await teacher.locator('select').filter({has:teacher.locator('option[value="FG00123456789"]')}).first().selectOption('FG00123456789');
    await teacher.getByText('Manage folders',{exact:true}).click();
    await teacher.getByLabel('Folder name',{exact:true}).fill('Workshop pack');
    await teacher.getByRole('button',{name:'Add folder',exact:true}).click();
    await teacher.getByRole('button',{name:'Workshop pack',exact:true,pressed:true}).waitFor();
    const link='https://example.invalid/synthetic';
    await teacher.getByLabel('Material link',{exact:true}).fill(link);
    await teacher.getByRole('button',{name:'Add link',exact:true}).click();
    await teacher.getByRole('heading',{name:link}).waitFor();
    await teacher.getByRole('button',{name:'See it as a student'}).click();
    await teacher.getByRole('button',{name:'Workshop pack',exact:true,pressed:true}).waitFor();
    assert.equal(await teacher.getByRole('heading',{name:link}).count(),0);
    checked.push('Teacher created a folder and student preview hides the draft link');
    await teacher.setViewportSize({width:390,height:844});
    const courseNav=teacher.getByRole('navigation',{name:'Class sections'});
    const sectionNames=await courseNav.getByRole('button').allTextContents();
    assert.equal(sectionNames.length,8);
    for(const title of sectionNames){
      const control=courseNav.getByRole('button',{name:title.trim(),exact:true});
      await control.click();
      await courseNav.locator('button[aria-current=page]').and(control).waitFor();
      await teacher.waitForLoadState('networkidle');
      assert.equal(await control.getAttribute('aria-current'),'page',title);
      assert.equal(await teacher.evaluate(()=>document.documentElement.scrollWidth),390,title);
      assert.equal(await teacher.getByText(/Internal server error|Route not found/).count(),0,title);
    }
    checked.push('Eight teacher course tabs at 390px');
    await teacher.setViewportSize({width:1280,height:900});

    await teacher.getByRole('button',{name:'Timetable',exact:true}).click();
    await teacher.getByLabel('Academic period',{exact:true}).waitFor();
    assert.equal(await teacher.getByRole('heading',{name:'monday',exact:true}).count(),1);
    await teacher.setViewportSize({width:390,height:844});
    await teacher.getByLabel('Day to display').selectOption('tuesday');
    assert.equal(await teacher.getByRole('heading',{name:'monday',exact:true}).count(),0);
    await teacher.getByRole('heading',{name:'tuesday',exact:true}).waitFor();
    await teacher.setViewportSize({width:1280,height:900});
    const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
    for(const [n,token] of [[5,gridTokens[0]],[9,gridTokens[1]],[1,testRoles.teacher]]){
      const code=n===1?'AB00123456789':'GR'+n+'0123456789';
      const response=await teacher.request.get(base+'/api/academics/courses/'+code+'?format=timetable-pdf&year=2027&term=1',{headers:{Authorization:'Bearer '+token}});
      assert.equal(response.status(),200);
      const doc=await pdfjs.getDocument({data:new Uint8Array(await response.body()),useSystemFonts:true}).promise;
      const sheet=await doc.getPage(1);
      assert(Math.abs(sheet.view[2]-842)<1&&Math.abs(sheet.view[3]-595)<1);
      const words=(await sheet.getTextContent()).items.map(item=>item.str).join(' ');
      assert.match(words,/Generated by Academixy/);
      assert.match(words,/2027-03-19/);
      if(n===1)assert.match(words,/Lab 1/);
      else for(let i=1;i<=n;i++) assert(words.includes('Sample '+n+' unit '+i),words);
      await doc.destroy();
    }
    checked.push('Week and phone views, A4 landscape teacher and five and nine student timetable PDFs');
    await visit(teacher, 'exams');
    await byRow(teacher, 'Fixture assigned exam').getByRole('button', { name: 'Enter marks' }).waitFor();
    await byRow(teacher, 'Fixture other-subject exam').waitFor();
    assert.equal(await byRow(teacher, 'Fixture other-subject exam').getByRole('button', { name: 'Enter marks' }).count(), 0);
    assert.equal(await byRow(teacher, 'Fixture unassigned exam').count(), 0);
    const detail = base + '/api/exams/' + records.assignedExam;
    let releaseDetail;
    await teacher.route(detail, async route => {
      await new Promise(resolve => { releaseDetail = resolve; });
      await route.continue();
    });
    await byRow(teacher, 'Fixture assigned exam').getByRole('button', { name: 'Enter marks' }).click();
    try {
      await teacher.getByRole('status').filter({ hasText: 'Loading exam and class…' }).waitFor();
    } finally {
      if (releaseDetail) releaseDetail();
    }
    const markDialog = teacher.getByRole('dialog');
    await markDialog.getByRole('spinbutton', { name: /Preview student/i }).waitFor().catch(async error => {
      const alert = await markDialog.getByRole('alert').allTextContents();
      throw new Error('The exam roster did not load: ' + alert.join(' '), { cause: error });
    });
    assert.equal(await markDialog.getByRole('alert').count(), 0);
    await teacher.keyboard.press('Escape');
    checked.push('Teacher exam list, marks actions, and loading text match scope');

    await visit(teacher, 'assignments');
    await byRow(teacher, 'Test-role assignment').getByRole('button', { name: 'Review submissions' }).click();
    dialog = teacher.getByRole('dialog');
    await dialog.getByText('Maximum marks: 20', { exact: true }).waitFor();
    const marks = dialog.getByRole('spinbutton', { name: /Marks for/ });
    assert.equal(await marks.getAttribute('max'), '20');
    await marks.fill('88');
    assert(await marks.evaluate(element => element.validity.rangeOverflow));
    await marks.fill('18');
    await dialog.getByRole('button', { name: 'Save grade', exact: true }).click();
    await dialog.getByText(/^Marks: 18(?:\.00)? \/ 20(?:\.00)?$/).waitFor();
    await dialog.getByRole('button',{name:'Release saved grade'}).click()
    await dialog.getByText('Grade released.').waitFor()

    const student = await openAs('student');
    await visit(student,'classes');
    await student.getByRole('button',{name:'CSC111 Introduction to Programming',exact:true}).click();
    await student.getByRole('button',{name:'Subject guide',exact:true}).click();
    await student.getByText('Programming from Scratch, campus edition',{exact:true}).waitFor();
    await student.reload();
    await student.getByText('Programming from Scratch, campus edition',{exact:true}).waitFor();
    assert.equal(await student.getByRole('button',{name:'Edit guide'}).count(),0);
    const [guideFile]=await Promise.all([student.waitForEvent('download'),student.getByRole('button',{name:'Download guide PDF'}).click()]);
    assert.equal(guideFile.suggestedFilename(),'course-guide.pdf');
    assert.equal(readFileSync(await guideFile.path()).subarray(0,5).toString(),'%PDF-');
    checked.push('Student guide survives reload, hides edits and downloads a PDF');
    await visit(student, 'school-inbox');

    const careResponse=student.waitForResponse(r=>new URL(r.url()).pathname==='/api/learner-care');
    await student.getByRole('button',{name:'Health and consent'}).click();
    const care=await careResponse;
    assert.equal(care.status(),200);
    assert.equal((await care.json()).data.learners.length,1);
    const picker = student.getByRole('combobox',{name:'Learner',exact:true});
    await picker.selectOption({index:1});
    await student.getByLabel('Doctor and contact details').waitFor();
    assert.equal(await student.getByLabel('Doctor and contact details').inputValue(),'Private sample doctor');
    checked.push('Learner sees their own saved health profile');
    await student.getByRole('button', { name: 'Notifications', exact: true }).click();
    await student.getByRole('heading', { name: 'Notifications', exact: true }).waitFor();
    await student.getByRole('button', { name: 'Announcements', exact: true }).click();
    const announcement = mode => student.locator('article').filter({hasText: 'Fixture ' + mode});
    await announcement('none').getByText('Replies off').waitFor();
    await announcement('confirm').getByText(/Acknowledged /).first().waitFor();
    await announcement('quick').getByText(/Your answer.*Yes/).waitFor();
    await announcement('open').getByText(/Private response/).waitFor();
    await announcement('open').getByLabel('Private reply').fill('Browser follow-up');
    await announcement('open').getByRole('button',{name:'Send privately'}).click();
    await announcement('open').getByText(/Browser follow-up/).waitFor();
    checked.push('Communications shows notifications and four reply modes, student sends a private follow-up');
    await visit(student, 'teachers/' + records.teacherProfiles[0]);
    await student.getByRole('link', { name: 'Home', exact: true }).waitFor();
    assert.match(new URL(student.url()).pathname, /\/dashboard\/teachers\/\d+$/);
    assert.equal(await student.getByRole('button', { name: /Ask Lufuno/i }).count(), 0);
    checked.push('Student teacher-file link shows the denied screen with Home and no Lufuno');
    await visit(student, 'assignments');
    await byRow(student, 'Test-role assignment').getByRole('button', { name: 'View assignment' }).click();
    await student.getByRole('dialog').getByText(/^Marks: 18(?:\.00)? \/ 20(?:\.00)?$/).waitFor();
    assert.equal(await byRow(student, 'Fixture protected draft').count(), 0);
    checked.push('Grading shows the maximum before entry and the learner sees the saved 18/20');

    await visit(leadership, 'activity/full');
    await byRow(leadership, /Created learner/i).getByText('Learner', { exact: true }).first().waitFor();
    checked.push('School administrator sees the structured learner creation event');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ checked, pageErrors: errors.length }));
  } catch (error) {
    console.error(JSON.stringify({ completedBrowserChecks: checked, pageErrors: errors }));
    throw error;
  } finally {
    for (const context of contexts) await context.close();
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
