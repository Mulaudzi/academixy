const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { base,school,tokens,classCode,learner,portal,books,proof,setupOnly,schoolDay,document:practicePdf }=JSON.parse(fs.readFileSync(0,'utf8'));
const loopback=/^http:\/\/127\.0\.0\.1:\d+$/;
assert(loopback.test(base) && (!portal||loopback.test(portal)));
assert(fs.existsSync(proof) && /^browser-academixy-learning-[0-9a-f]+$/.test(path.basename(proof)));
const outcomes=[],failures=[],blocked=new Set();
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
function budget(){
  if(process.platform==='win32'){
    const drive=fs.statfsSync('C:/');
    if(drive.bavail*drive.bsize<7*1024**3)throw Error('Disk headroom hold');
  }
}
async function downloaded(page,label,extension){
  const [file]=await Promise.all([page.waitForEvent('download'),button(page,label).click()]);
  assert(file.suggestedFilename().toLowerCase().endsWith('.'+extension),label);
  const bytes=fs.readFileSync(await file.path());
  assert(bytes.length>50);
  if(extension==='pdf')assert.equal(bytes.toString('latin1',0,5),'%PDF-');
  if(extension==='xlsx')assert.equal(bytes.toString('latin1',0,2),'PK');
  if(extension==='csv')assert(!bytes.toString('utf8').includes('Restricted marking guide'));
  return bytes.length;
}

async function run(){
  budget();
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync','--no-first-run']});
  const timer=setInterval(()=>{try{budget();}catch{failures.push('disk hold');void browser.close();}},2000);
  try{
    const local=await browser.newContext({serviceWorkers:'block'});
    const opened=await local.request.post(base+'/api/auth/open-school',{maxRedirects:0,
      headers:{Authorization:'Bearer '+tokens.owner},data:{school_id:school}});
    assert.equal(opened.status(),200);
    tokens.lead=(await opened.json()).data.token;
    if(schoolDay){
      // The API suite has paused and resumed the principal. Don't replay the old session.
      const switched=await local.request.post(base+'/api/auth/switch-school',{maxRedirects:0,
        headers:{Authorization:'Bearer '+tokens.smsReadOnlyAdmin},data:{school_id:school}});
      assert.equal(switched.status(),200);
      tokens.principal=(await switched.json()).data.token;
    }
    await local.close();
    async function scenario(id,who,width,check){
      budget();
      const ctx=await browser.newContext({viewport:{width,height:width===390?844:940},serviceWorkers:'block',acceptDownloads:true,timezoneId:'Africa/Johannesburg'});
      const token=tokens[who];
      const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
      const issues=[];
      const ledger={id,width,api:0,views:0};
      const errors=[];
      await ctx.addInitScript(({origin,value,key})=>{
        if(location.origin!==origin)return;
        localStorage.setItem('auth_token',value);
        sessionStorage.setItem(key,'true');
      },{origin:base,value:token,key:'academixy-school-setup-deferred:'+claims.user_id+':'+claims.school_id});
      await ctx.route('**/*',async route=>{
        const u=new URL(route.request().url());
        if(u.origin===base||(portal&&u.origin===portal&&/^\/rehearsal\/[a-f0-9]{48}$/.test(u.pathname)))return route.continue();
        blocked.add(u.hostname);return route.abort();
      });
      ctx.on('response',r=>{
        const u=new URL(r.url());
        if(u.origin===base&&u.pathname.startsWith('/api/')){
          ledger.api++;
          if(u.pathname==='/api/operations/family-report'&&r.status()===200&&r.headers()['content-type']!=='application/pdf')errors.push('Missing PDF content type');
          if(r.status()>=400)errors.push(u.pathname+' '+r.status());
        }
      });
      const page=await ctx.newPage();
      page.setDefaultTimeout(18000);
      page.on('pageerror',error=>issues.push(String(error.message).slice(0,140)));
      async function visit(route,title){
        budget();
        await page.goto(base+'/dashboard/'+route,{waitUntil:'domcontentloaded'});
        await heading(page,title).first().waitFor();
        const dismiss=button(page,'Not now');
        if(await dismiss.isVisible())await dismiss.click();
        ledger.views++;
      }
      async function evidence(name){
        await page.evaluate(()=>document.fonts.ready);
        const metrics=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
        await page.screenshot({path:path.join(proof,id+'-'+name+'.png'),animations:'disabled'});
        assert(metrics[0]<=metrics[1]+1,id+'/'+name+' overflow '+metrics.join('/'));
      }
      try{
        for(const key of ['getting-started','student-quick-start']){
          const response=await ctx.request.put(base+'/api/tutorials/progress',{maxRedirects:0,
            headers:{Authorization:'Bearer '+token},data:{tutorial_key:key,step:0,status:'skipped'}});
          assert.equal(response.status(),200,'tutorial fixture '+who);
        }
        await check(page,visit,evidence,ctx);
        assert.deepEqual(issues,[],'page error '+issues.join(' · '));
        assert.deepEqual(errors,[],'API errors '+errors.join(' · '));
        outcomes.push(ledger);
      }catch(error){
        const safe=String(error.message).replace(/eyJ[A-Za-z0-9_.-]+/g,'[token]').replace(/[a-f0-9]{32,}/g,'[id]').slice(0,540);
        failures.push([id,safe,issues,errors,await page.locator('h1,[role=alert]').allTextContents().catch(()=>[])]);
        await page.screenshot({path:path.join(proof,id+'-failure.png'),animations:'disabled'}).catch(()=>{});
      }finally{
        await ctx.close();
        fs.writeFileSync(path.join(proof,'results.json'),JSON.stringify({outcomes,failures,blocked:[...blocked]},null,2));
      }
    }
    if(schoolDay){
      const checkDay=require('./school-day-browser.cjs');
      await checkDay({scenario,button,heading,books,practicePdf,learner,portal,downloaded});
      if(failures.length)throw Error(JSON.stringify(failures));
      assert.equal(outcomes.length,10);
      assert.deepEqual([...blocked],[]);
      process.stdout.write(JSON.stringify({outcomes,blocked:[],provider_deliveries:0}));
      return;
    }
    if(setupOnly){
      await scenario('portal-preparation','lead',390,async(p,go,shot)=>{
        const writes=[];
        p.on('request',r=>{
          if(new URL(r.url()).pathname==='/api/operations/credits'&&r.method()!=='GET')writes.push(r.method());
        });
        await go('communication-credits','Communication credits');
        const confirmation=p.getByText(/SMS Portal has confirmed school setup consent/);
        await confirmation.waitFor();
        await button(p,'Prepare purchase request').waitFor();
        assert.equal(await button(p,'Buy communication credits').count(),0);
        assert.equal(await button(p,'Request setup again').count(),0);
        const [checked]=await Promise.all([
          p.waitForResponse(res=>new URL(res.url()).pathname==='/api/operations/credits'),
          button(p,'Check setup status').click()
        ]);
        const state=(await checked.json()).data;
        assert.equal(state.setup_state,'consented_pending_decisions');
        assert.equal(state.available,false);
        assert.equal(state.external_delivery,false);
        assert(!state.billing&&!state.orders.length);
        await p.reload({waitUntil:'domcontentloaded'});
        await confirmation.waitFor();
        await shot('consent');
        assert.deepEqual(writes,[]);
      });
      assert.deepEqual(failures,[]);
      assert.equal(outcomes.length,1);
      process.stdout.write(JSON.stringify({outcomes,blocked:[...blocked],provider_deliveries:0}));
      return;
    }
    await scenario('policy','lead',390,async(p,go,shot)=>{
      for(const [from,to] of [['default','deny'],['deny','default']]){
        await go('organisation','Organisation & access');
        await p.getByText('Role permissions and access scopes',{exact:true}).click();
        const rule=p.getByRole('combobox',{name:'attendance.create',exact:true});
        await rule.waitFor();
        assert.equal(await rule.inputValue(),from);
        await rule.selectOption(to);
        await button(p,'Save role rule').click();
        await p.getByText(/School rule saved/).waitFor();
        await p.reload();
        await heading(p,'Organisation & access').waitFor();
      }
    });
    await scenario('access','lead',1440,async(p,go,shot)=>{
      await go('organisation','Organisation & access');
      await p.getByRole('button',{name:/Assigned Teacher Test/}).click();
      await heading(p,'Access checker').waitFor();
      const rules=p.getByRole('searchbox',{name:'Find a permission'});
      await rules.fill('credits');
      const purchase=p.getByRole('group',{name:'Buy communication credits',exact:true});
      await purchase.getByText('No current position or individual permission allows this action.').waitFor();
      assert.equal(await p.getByRole('group',{name:'Schedule meetings'}).count(),0);
      await purchase.scrollIntoViewIfNeeded();
      await shot('rules');
      await rules.fill('learners create');
      const learnerCreate=p.getByRole('group',{name:'Learners · create',exact:true});
      await button(learnerCreate,'Block').waitFor();
      assert.equal(await button(learnerCreate,'Allow').count(),0);
      await rules.clear();
      await button(p,'Staff member is also a guardian').click();
      await p.getByText('Family access is active.').waitFor();
      await go('school-setup','School setup');
      await button(p,'Check progress').waitFor();
      await heading(p,'School email sender').waitFor();
      const address=p.locator('input[name="local_part"]');
      assert.equal(await address.inputValue(),'harbour-primary');
      assert.equal(await address.isEditable(),false);
      assert.equal(await p.getByLabel('Default email signature').inputValue(),'Grade team');
      await shot('setup');
      await button(p,'Ask Lufuno').click();
      await p.getByLabel('Message Lufuno').fill('What is missing from school setup?');
      await button(p,'Send').click();
      await p.locator('#lufuno-panel').getByRole('link',{name:'School setup'}).waitFor();
      await shot('guided-setup');
      await button(p,'Minimise Lufuno').click();
      await go('create-user','Create user');
      await p.getByLabel('Full name',{exact:true}).fill('Synthetic Educator');
      await p.getByLabel('IEOSUIA email',{exact:true}).fill('sample-teacher@learning.test');
      await p.getByRole('combobox',{name:'Initial position'}).selectOption('Teacher');
      await p.getByRole('textbox',{name:'Department or grade'}).fill('Grade 7');
      await p.getByRole('combobox',{name:'Direct supervisor'}).selectOption({label:'Fixture Admin Test'});
      await p.getByRole('checkbox',{name:/Reading mentor/}).check();
      await p.getByRole('checkbox',{name:/Planning team/}).check();
      await button(p,'Review access').click();
      await p.getByText('Reading mentor · tasks.view',{exact:true}).waitFor();
      await p.getByText('Planning team · classes.view',{exact:true}).waitFor();
      await heading(p,'School permissions at joining').waitFor();
      await p.getByText('Teacher · Grade 7 · Reports to Fixture Admin Test',{exact:true}).waitFor();
      await p.getByText('Record attendance for authorised classes',{exact:true}).waitFor();
      await button(p,'Create private invitation').waitFor();
      await shot('invitation-review');
      await button(p,'Back').click();
    });
    await scenario('owner-mobile','lead',390,async(p,go,shot)=>{
      await go('organisation','Organisation & access');
      await p.locator('summary',{hasText:'Audit access review'}).click();
      await p.getByText(/Previously automatic/).first().waitFor();
      await p.locator('summary',{hasText:'Position rules'}).click();
      await p.getByRole('combobox',{name:'Department or grade',exact:true}).selectOption('Grade 6');
      await p.getByRole('combobox',{name:'Decision',exact:true}).selectOption('deny');
      await button(p,'Preview affected people').click();
      await heading(p,'Review affected people (1)').waitFor();
      await p.getByText('School default → Blocked',{exact:true}).waitFor();
      await shot('review');
      await button(p,'Confirm position rule').click();
      await p.getByText('Position rule saved.',{exact:true}).waitFor();
      await p.reload({waitUntil:'domcontentloaded'});
      await p.locator('summary',{hasText:'Position rules'}).click();
      await button(p,'Change rule').click();
      await p.getByRole('combobox',{name:'Decision',exact:true}).selectOption('reset');
      await button(p,'Preview affected people').click();
      await p.getByText('Blocked → School default',{exact:true}).waitFor();
      await button(p,'Confirm position rule').click();
      await p.getByText('Position rule saved.',{exact:true}).waitFor();
      await go('create-user','Create user');
      const member=p.locator('#memberships');
      await member.getByLabel('Find a school member').fill('Fixture Admin Test');
      await button(member,'Find member').click();
      const admin=member.getByRole('article').filter({hasText:'Fixture Admin Test'});
      await button(admin,'Pause access').click();
      await button(admin,'Confirm pause').click();
      await button(admin,'Resume access').waitFor();
      await p.reload({waitUntil:'domcontentloaded'});
      await button(admin,'Resume access').click();
      await button(admin,'Confirm resumption').waitFor();
      await shot('resume');
      await button(admin,'Confirm resumption').click();
      await button(admin,'Pause access').waitFor();
    });
    await scenario('restore','lead',1440,async(p,go,shot)=>{
      await go('students','Learners');
      await button(p,'List').click();
      await p.getByLabel('Search records').fill('Imported');
      const row=p.getByRole('row').filter({hasText:'Imported'}).filter({hasText:'Student'});
      await button(row,'Deactivate').click();
      const confirm=p.getByRole('alertdialog');
      await button(confirm,'Deactivate').click();
      await button(row,'Restore').waitFor();
      await p.reload({waitUntil:'domcontentloaded'});
      await button(p,'List').click();
      await button(row,'Restore').click();
      await confirm.getByText(/A paused sign-in stays paused/).waitFor();
      await shot('confirmation');
      await button(confirm,'Restore record').click();
      await p.getByText(/restored. Any paused school sign-in/).waitFor();
      await button(row,'Deactivate').waitFor();
      await p.reload({waitUntil:'domcontentloaded'});
      await button(p,'List').click();
      await button(row,'Deactivate').waitFor();
      assert.equal(await button(row,'Restore').count(),0);
    });
    await scenario('import-guide','lead',390,async(p,go,shot)=>{
      await go('people-import','School data import');
      const importPanel=p.locator('section[aria-labelledby=guided-import]');
      await p.locator('#guided-import-destination').selectOption('students');
      const file='Family name,Given name,Email address,Password,Guardian code\r\nFiction,Aria,example-learner@import.invalid,ignored-field,\r\nFiction,Aria,example-learner@import.invalid,ignored-field,\r\n';
      await importPanel.locator('input[type=file]').setInputFiles({name:'guided.csv',mimeType:'text/csv',buffer:Buffer.from(file)});
      await heading(p,'Lufuno’s import guide').waitFor();
      assert(await importPanel.getByLabel('Password',{exact:false}).isDisabled());
      await importPanel.getByText(/No class code selected/).waitFor();
      await button(p,'Review rows').click();
      assert(await button(p,'Check records').isDisabled());
      await importPanel.getByText('2 rows need a duplicate check.').waitFor();
      await button(p,'Remove row 2').click();
      await importPanel.getByLabel(/Add a column/).selectOption('grade');
      await importPanel.getByLabel('Row 1 Grade',{exact:true}).fill('Grade 6');
      await shot('edit');
      const [preview]=await Promise.all([p.waitForRequest(r=>r.url().endsWith('/api/imports/students/preview')),button(p,'Check records').click()]);
      assert(!preview.postData().includes('ignored-field'));
      await button(p,'Import reviewed records').waitFor();
      await button(p,'Import reviewed records').click();
      await importPanel.getByText(/Imported 1 record/).waitFor();
      await shot('confirmed');
    });
    await scenario('checkout','lead',390,async(p,go,shot,ctx)=>{
      await go('communication-credits','Communication credits');
      if(!portal){
        await button(p,'Prepare purchase request').waitFor();
        assert.equal(await button(p,'Buy communication credits').count(),0);
        const created=heading(p,'137 credits · SMS and email');
        await shot('disabled');
        await button(p,'Prepare purchase request').click();
        const draft=p.getByRole('dialog');
        await draft.getByLabel('Planned use').selectOption('both');
        await draft.getByRole('spinbutton').fill('137');
        await button(draft,'Save request').click();
        await heading(draft,'Request saved · unpaid').waitFor();
        assert.equal(await draft.getByRole('link').count(),0);
        assert.equal(await button(draft,'Prepare secure checkout').count(),0);
        await shot('unpaid');
        await p.reload({waitUntil:'domcontentloaded'});
        await created.waitFor();
        const order=p.locator('article').filter({has:created});
        await order.getByText(/Request saved · unpaid/).waitFor();
        const [record]=await Promise.all([p.waitForEvent('download'),button(order,'Download record').click()]);
        const detail=fs.readFileSync(await record.path(),'utf8');
        assert.match(detail,/No payment receipt/);
        assert.match(detail,/137 credits/);
        const pages=p.getByRole('navigation',{name:'Purchase history'});
        await button(pages,'Next').click();
        await p.getByText('Page 2',{exact:true}).waitFor();
        assert.equal(await created.count(),0);
        await button(pages,'Previous').click();
        await created.waitFor();
        await p.getByRole('link',{name:'Manage buyers'}).click();
        await heading(p,'Manage communication buyers').waitFor();
        await p.getByRole('button',{name:/Assigned Teacher Test/}).click();
        const purchase=p.getByRole('group',{name:'Buy communication credits',exact:true});
        await purchase.scrollIntoViewIfNeeded();
        await button(purchase,'Allow').waitFor();
        assert.equal(await button(purchase,'Delegate').count(),0);
        assert.equal(await p.getByRole('group',{name:'Schedule meetings'}).count(),0);
        await shot('buyers');
        await p.getByRole('link',{name:'Back to communication credits'}).click();
        await created.waitFor();
        return;
      }
      await button(p,'Buy communication credits').click();
      const dialog=p.getByRole('dialog');
      await dialog.getByLabel('Planned use').selectOption('email');
      await dialog.getByRole('spinbutton').fill('100');
      await button(dialog,'Get exact quote').click();
      await heading(dialog,'Quote ready').waitFor();
      assert(await button(dialog,'Simulate checkout').isDisabled());
      await shot('review');
      await dialog.getByRole('checkbox').check();
      await button(dialog,'Simulate checkout').click();
      const [popup]=await Promise.all([ctx.waitForEvent('page'),dialog.getByRole('link',{name:'Open payment rehearsal'}).click()]);
      await heading(popup,'Payment rehearsal').waitFor();
      assert.equal(new URL(popup.url()).origin,portal);
      const [confirmed]=await Promise.all([popup.waitForResponse(res=>res.request().method()==='POST'),button(popup,'Confirm simulated payment').click()]);
      assert.equal(confirmed.status(),200,'Fictional provider confirmation '+confirmed.status());
      await heading(popup,'Simulated payment complete').waitFor();
      // Bring the returning window to the front. Browser state alone must not count as a receipt.
      const rechecked=p.waitForResponse(res=>res.request().method()==='POST'&&new URL(res.url()).pathname==='/api/operations/credits');
      await popup.close();
      await p.bringToFront();
      assert.equal((await rechecked).status(),200);
      await heading(dialog,'Verified payment').waitFor();
      await dialog.getByText(/^Verified receipt/).waitFor();
      await dialog.getByText(/^simulated-/).waitFor();
      await shot('paid');
      await p.reload({waitUntil:'domcontentloaded'});
      await p.getByText('600',{exact:true}).first().waitFor();
      await p.getByLabel('Show payments').selectOption('checkout');
      await button(p,'Check original payment').click();
      await p.getByText(/Checked the original purchase with SMS Portal/).waitFor();
      assert.equal(await p.getByRole('link',{name:'Open payment rehearsal'}).count(),0);
      await p.getByLabel('Show payments').selectOption('paid');
      await p.getByText(/^Receipt simulated-/).first().waitFor();
      await shot('after-refresh');
      const card=p.locator('article').filter({hasText:/Receipt simulated-/}).first();
      const [file]=await Promise.all([p.waitForEvent('download'),button(card,'Download record').click()]);
      assert.match(fs.readFileSync(await file.path(),'utf8'),/Verified receipt simulated-/);
    });
    await scenario('teacher','assignedTeacher',1440,async(p,go,shot)=>{
      await go('classes','Subjects');
      await p.getByRole('heading',{level:2,name:/^Grade /}).first().waitFor();
      await p.locator('article').filter({hasText:'Test class'}).getByRole('button',{name:'Test subject',exact:true}).first().waitFor();
      await shot('subjects');
      await go('tasks','Tasks');
      await p.getByRole('link',{name:'My work report'}).waitFor();
      await shot('tasks');
      assert.equal(await p.locator('a[href="/dashboard/activity/full"]').count(),0);
      await go('meetings','Meetings');
      await button(p,'Schedule meeting').click();
      await p.getByLabel('Find guests').fill('Fixture Guardian');
      await p.getByRole('checkbox',{name:/Fixture Guardian Test/}).check();
      await p.getByLabel('Show on this guardian').selectOption(learner);
      await shot('private-meeting');
      await go('communications-centre','School communication');
      await button(p,'New message').click();
      for(const key of ['SMS','Email']){
        await button(p,key).click();
        await p.getByText(/External delivery is off/).waitFor();
        assert.equal(await button(p,'Send').count(),0);
      }
      assert.equal(await p.locator('a[href="/dashboard/communication-credits"]').count(),0);
      await shot('composer');
    });
    await scenario('reports','assignedTeacher',390,async(p,go,shot)=>{
      await go('reports','My assigned classes');
      await button(p,'Export report').waitFor();
      assert.equal(await p.locator('#workspace-report-school option[value=all]').count(),0);
      await downloaded(p,'Share as PDF','pdf');
      await go('work-reports?kind=class&class_code='+classCode+'&subject_code=FG00123456789','Work reports');
      await p.getByRole('combobox',{name:'Learner',exact:true}).selectOption(learner);
      const test=p.getByRole('combobox',{name:'Assessment evidence',exact:true});
      await test.selectOption({label:'Quiz · Reading for understanding'});
      await p.getByText('Assessment evidence · Reading for understanding',{exact:true}).waitFor();
      assert.equal(await p.getByText(/restricted marking guide/i).count(),0);
      await shot('evidence');
      await downloaded(p,'PDF','pdf');await downloaded(p,'CSV','csv');await downloaded(p,'Excel','xlsx');
      await go('my-family','Family planner');
      await button(p,'Junior Sunbeam').waitFor();
      assert.equal(await button(p,'First Learner Test').count(),0);
      await shot('family');
    });
    await scenario('guardian','guardian',390,async(p,go,shot)=>{
      await go('work-reports?kind=attendance','Learner reports');
      await p.getByRole('combobox',{name:'Learner',exact:true}).selectOption(learner);
      await p.getByText('present',{exact:true}).waitFor();
      await downloaded(p,'Excel','xlsx');
      await shot('attendance');
      await go('my-family?child='+learner,'Family planner');
      await p.getByText('Family discussion',{exact:true}).waitFor();
      await p.getByText('Clear answer. Add an example.',{exact:true}).waitFor();
      await shot('first-child');
      await button(p,'Junior Sunbeam').click();
      await p.getByText('81%',{exact:true}).waitFor();
      assert.equal(await p.getByText('Family discussion',{exact:true}).count(),0);
      await p.reload({waitUntil:'domcontentloaded'});
      await p.getByText('81%',{exact:true}).waitFor();
      await shot('second-child');
      await downloaded(p,'Download Academic Report','pdf');
      if(books){
        await go('family-books','Class books');
        await p.getByLabel('Class and subject').selectOption(classCode+'/FG00123456789');
        await button(p,'Open').click();
        await p.getByText('Page 1 of 2',{exact:true}).waitFor();
        await button(p,'Next page').click();
        await p.getByText('Page 2 of 2',{exact:true}).waitFor();
        await p.getByLabel('PDF page 2',{exact:true}).waitFor();
        await shot('book');
        await button(p,'Close preview').click();
        await downloaded(p,'Download','pdf');
      }
    });
    await scenario('documents','assignedTeacher',390,async(p,go,shot)=>{
      await go('work-documents','My work documents');
      const input=p.getByLabel('Select employment PDF');
      await input.setInputFiles({name:'not-a-pdf.txt',mimeType:'text/plain',buffer:Buffer.from('example')});
      await p.getByText('Choose a PDF up to 2 MB.',{exact:true}).waitFor();
      if(!books)return;
      const file={name:'Teaching-qualification.pdf',mimeType:'application/pdf',buffer:Buffer.from(practicePdf,'base64')};
      await input.setInputFiles(file);
      await button(p,'Attach PDF').click();
      await button(p,'View').waitFor();
      await p.reload({waitUntil:'domcontentloaded'});
      await button(p,'View').click();
      await p.getByText('Page 1 of 2',{exact:true}).waitFor();
      await button(p,'Next page').click();
      await p.getByLabel('PDF page 2',{exact:true}).waitFor();
      await shot('staff-pdf');
      await p.keyboard.press('Escape');
      await p.getByRole('dialog').waitFor({state:'hidden'});
      assert.equal(await downloaded(p,'Download','pdf'),file.buffer.length);
      await input.setInputFiles(file);
      await button(p,'Attach PDF').click();
      await p.getByText('This PDF is already attached.').waitFor();
      assert.equal(await button(p,'View').count(),1);
      await button(p,'Withdraw').click();
      await button(p,'Confirm withdrawal').click();
      await button(p,'View').waitFor({state:'detached'});
      await p.reload({waitUntil:'domcontentloaded'});
      await input.waitFor();
      assert.equal(await button(p,'View').count(),0);
    });
    await scenario('hr','fixtureStaff',390,async(p,go,shot)=>{
      await go('employment','Employment profiles');
      await p.getByLabel('Find staff').fill('Teacher');
      await heading(p,'Unassigned Teacher Test').waitFor();
      await p.getByLabel('Find staff').fill('Assigned Teacher');
      assert.equal(await heading(p,'Unassigned Teacher Test').count(),0);
      await heading(p,'Assigned Teacher Test').waitFor();
      assert.equal(await p.locator('a[href="/dashboard/activity/full"],a[href="/dashboard/grades"]').count(),0);
      const profile=p.getByRole('region',{name:'Assigned Teacher Test',exact:true});
      await button(profile,'View work profile').click();
      await p.getByText('Employee number',{exact:true}).waitFor();
      assert.equal(await p.getByText(/Bank account|Salary|Blood type/i).count(),0);
      await shot('directory');
    });
    if(failures.length)throw Error(JSON.stringify(failures));
    process.stdout.write(JSON.stringify({outcomes,blocked:[...blocked],provider_deliveries:0}));
  }finally{clearInterval(timer);await browser.close();}
}
run().catch(error=>{console.error(String(error.message).replace(/eyJ[A-Za-z0-9_.-]+/g,'[token]'));process.exitCode=1;});
