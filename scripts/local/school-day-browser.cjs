'use strict';
// This module runs only from the isolated school operations Chrome runner.
// Deliberately use a fresh browser context per actor, including repeat visits.
const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports=async function schoolDay({scenario,button,heading,books,practicePdf,learner,portal,downloaded}) {
  const family='Reading plan meeting', task='Review the reading plan', assignment='Prepare reading pack';
  const notice='Reading week arrangements', body='The library table is reserved for our reading plan.';
  const future=n=>new Date(Date.now()+86400000*n).toISOString().slice(0,10);
  const day=future(5), due=future(14);
  const card=(p,title)=>p.getByRole('article').filter({has:p.getByRole('heading',{name:title,exact:true})});
  const text=(p,name)=>p.getByText(name,{exact:true});
  async function create(p,title,person,action){
    const choice=p.getByLabel('Who should do it?');
    await choice.selectOption({label:action+' · '+person});
    await p.getByLabel('Task title').fill(title);
    await p.getByLabel('Instructions').fill('Prepare the next steps for the school reading week.');
    await p.getByLabel('Due date',{exact:true}).fill(due);
    await button(p,action).click();
    await heading(p,title).waitFor();
    await text(p,'Saved to Tasks.').waitFor();
  }
  async function update(p,title,action,stage,comment){
    const item=card(p,title);
    await item.getByRole('combobox',{name:'Update '+title,exact:true}).selectOption(action);
    await item.getByLabel('Update or completion evidence').fill(comment);
    await button(item,'Save update').click();
    await text(item,stage).waitFor();
    await text(p,'Task updated.').waitFor();
  }
  let purchaseReceipt;
  async function teacherMessages(p,go,canBuy){
    await go('tasks','Tasks');
    await button(p,'Open navigation').click();
    const nav=p.locator('nav[aria-label="School workspace navigation"]:visible');
    await nav.getByRole('link',{name:'Messages',exact:true}).click();
    await heading(p,'Messages').waitFor();
    const group=p.getByRole('group',{name:'School inbox views'});
    await group.getByRole('link',{name:'School communication',exact:true}).waitFor();
    assert.equal(await group.getByRole('link',{name:'Buy credits',exact:true}).count(),Number(canBuy));
    await group.getByRole('link',{name:'School communication',exact:true}).click();
    await heading(p,'School communication').waitFor();
  }
  async function grant(p,go,shot,add){
    await go('school-inbox','Messages');
    const nav=p.locator('nav[aria-label="School workspace navigation"]:visible');
    await nav.getByRole('link',{name:'Administration',exact:true}).click();
    await heading(p,'Administration').waitFor();
    const menu=p.locator('main .dayGrid');
    for(const label of ['School setup','Create user','Organisation & access','Communication credits']){
      await menu.getByRole('link',{name:label,exact:true}).waitFor();
    }
    if(add)await shot('menu');
    await menu.getByRole('link',{name:'Communication credits',exact:true}).click();
    await heading(p,'Communication credits').waitFor();
    if(!add&&portal){
      assert(purchaseReceipt);
      await text(p,'637').first().waitFor();
      const row=card(p,'137 credits · SMS and email');
      await text(row,'Receipt '+purchaseReceipt).waitFor();
      await row.getByText(/Authorised buyer/).waitFor();
      assert.equal(await button(row,'Review').count(),0);
      await row.scrollIntoViewIfNeeded();
      await shot('owner-record');
    }
    await p.getByRole('link',{name:'Manage buyers'}).click();
    await p.getByRole('button',{name:/^Assigned Teacher Test/}).click();
    const rule=p.getByRole('group',{name:'Buy communication credits',exact:true});
    assert.equal(await button(rule,'Delegate').count(),0);
    await button(rule,add?'Allow':'Reset').click();
    await p.getByText('Review for Assigned Teacher Test',{exact:true}).waitFor();
    await button(p,'Confirm change').click();
    await text(p,'School access updated.').waitFor();
    await rule.getByText(add?'Individual grant':'Blocked',{exact:true}).waitFor();
    await rule.scrollIntoViewIfNeeded();
    await shot('buyer');
  }
  await scenario('invitation','assignedTeacher',1440,async(p,go,shot)=>{
    await go('meetings','Meetings');
    await button(p,'Schedule meeting').click();
    await p.getByLabel('Meeting title').fill(family);
    await p.getByLabel('Start time (South Africa)').fill(day+'T10:30');
    await p.getByLabel('Venue or meeting link').fill('Reading room');
    await p.getByLabel('Find guests').fill('Fixture Guardian');
    await p.getByRole('checkbox',{name:/Fixture Guardian Test/}).check();
    await p.getByLabel('Show on this guardian').selectOption(learner);
    await button(p,'Invite in Academixy').click();
    const meeting=card(p,family);
    await heading(meeting,family).waitFor();
    await meeting.getByRole('link',{name:'Add follow-up task',exact:true}).click();
    await heading(p,'Meeting follow-up').waitFor();
    const choices=await p.getByLabel('Who should do it?').locator('option').allTextContents();
    assert(choices.includes('Ask supervisor · Fixture Admin Test'));
    assert(!choices.some(x=>x.includes('Fixture Owner Test')));
    await create(p,task,'Fixture Admin Test','Ask supervisor');
    await text(card(p,task),'Awaiting response').waitFor();
    await shot('request');
    await go('communications-centre','School communication');
    await button(p,'New message').click();
    await button(p,'In Academixy').click();
    await p.getByLabel('Search recipients').fill('Fixture Guardian');
    await p.getByRole('checkbox',{name:/Fixture Guardian Test/}).check();
    await p.getByLabel('Subject',{exact:true}).fill(notice);
    await p.getByLabel('Message',{exact:true}).fill(body);
    await button(p,'Review draft').click();
    const msg=card(p,notice);
    await text(msg,'1 of 1 included').waitFor();
    await button(msg,'Publish in Academixy').click();
    await button(p.getByRole('alertdialog'),'Publish message').click();
    await text(msg,'Published in school').waitFor();
    await shot('message');
  });
  await scenario('response','guardian',390,async(p,go,shot)=>{
    await go('my-family?child='+learner,'Family planner');
    await text(p,family).waitFor();
    await button(p,'Junior Sunbeam').click();
    await text(p,'81%').waitFor();
    assert.equal(await text(p,family).count(),0);
    await go('meetings','Meetings');
    const meeting=card(p,family);
    await button(meeting,'Accept').click();
    await text(meeting,'Going').waitFor();
    await p.reload({waitUntil:'domcontentloaded'});
    await text(meeting,'Going').waitFor();
    assert.equal(await meeting.getByText(/Guest responses/).count(),0);
    const [file]=await Promise.all([p.waitForEvent('download'),button(meeting,'Calendar file').click()]);
    assert(file.suggestedFilename().endsWith('.ics'));
    const calendar=fs.readFileSync(await file.path(),'utf8');
    assert(calendar.includes('SUMMARY:'+family+'\r\n'));
    assert(calendar.includes('DTSTART:'+day.replaceAll('-','')+'T083000Z\r\n'));
    assert(!/ATTENDEE:|Fixture Admin Test|Fixture Guardian Test/.test(calendar));
    await meeting.scrollIntoViewIfNeeded();
    await shot('calendar');
    await go('communications-centre','School communication');
    const msg=card(p,notice);
    await text(msg,body).waitFor();
    assert.equal(await msg.getByText(/Review selected recipients|included/).count(),0);
    await button(msg,'Mark as read').click();
    await text(msg,'Read').waitFor();
    await p.reload({waitUntil:'domcontentloaded'});
    await text(msg,'Read').waitFor();
    await shot('read');
  });
  await scenario('principal','principal',1440,async(p,go,shot)=>{
    await go('tasks','Tasks');
    await update(p,task,'accept','Open','I will review the reading programme.');
    await button(card(p,task),'Create linked follow-up').click();
    await create(p,assignment,'Assigned Teacher Test','Assign to direct report');
    const linked=card(p,assignment);
    await linked.getByText(/^Follow-up to #/).waitFor();
    assert.equal(await linked.locator('option[value="approve"]').count(),0);
    await shot('assignment');
  });
  await scenario('submission','assignedTeacher',390,async(p,go,shot)=>{
    await go('meetings','Meetings');
    const meeting=card(p,family);
    await meeting.locator('summary',{hasText:'Guest responses'}).click();
    await text(meeting,'Fixture Guardian Test · Going').waitFor();
    await go('communications-centre','School communication');
    await p.getByRole('button',{name:/^History ·/}).click();
    await card(p,notice).getByText(/1 marked as read/).waitFor();
    await go('tasks','Tasks');
    await update(p,assignment,'start','In progress','Working on the pack.');
    const item=card(p,assignment);
    if(books){
      await item.locator('summary',{hasText:'Supporting documents'}).click();
      await item.getByLabel('Select evidence PDF').setInputFiles({name:'Reading-plan.pdf',mimeType:'application/pdf',buffer:Buffer.from(practicePdf,'base64')});
      await button(item,'Attach PDF').click();
      await button(item,'View').waitFor();
    }
    await update(p,assignment,'submit','Awaiting review','The pack is ready.');
    await p.reload({waitUntil:'domcontentloaded'});
    await text(item,'Awaiting review').waitFor();
    await item.scrollIntoViewIfNeeded();
    await shot('review');
  });
  await scenario('approval','principal',1440,async(p,go,shot)=>{
    await go('tasks','Tasks');
    const item=card(p,assignment);
    if(books){
      await item.locator('summary',{hasText:'Supporting documents'}).click();
      const [file]=await Promise.all([p.waitForEvent('download'),button(item,'Download').click()]);
      assert(fs.readFileSync(await file.path()).equals(Buffer.from(practicePdf,'base64')));
    }
    await update(p,assignment,'approve','Completed','Pack checked.');
    await update(p,task,'submit','Awaiting review','The plan has been reviewed.');
    await shot('approved');
  });
  await scenario('close-task','assignedTeacher',1440,async(p,go,shot)=>{
    await go('tasks','Tasks');
    await update(p,task,'approve','Completed','Thank you.');
    await p.getByRole('link',{name:'My work report'}).click();
    await heading(p,'Work by due date').waitFor();
    for(const title of [task,assignment]){
      const row=p.getByRole('row').filter({hasText:title});
      await text(row,'completed').waitFor();
    }
    await shot('report');
    await downloaded(p,'Excel','xlsx');
    assert.equal(await p.locator('a[href="/dashboard/communication-credits"]').count(),0);
  });
  await scenario('appoint','lead',1440,(p,go,shot)=>grant(p,go,shot,true));
  await scenario('buyer-access','assignedTeacher',390,async(p,go,shot,ctx)=>{
    await teacherMessages(p,go,true);
    await p.getByRole('link',{name:'Buy communication credits',exact:true}).click();
    await heading(p,'Communication credits').waitFor();
    await button(p,portal?'Buy communication credits':'Prepare purchase request').waitFor();
    assert.equal(await p.getByRole('link',{name:'Manage buyers'}).count(),0);
    assert.equal(await button(p,'Confirm school payer').count(),0);
    await shot('named');
    if(!portal)return;
    await text(p,'500').first().waitFor();
    await heading(p,'My purchases and requests').waitFor();
    assert.equal(await p.getByText(/Authorised buyer/).count(),0);
    await button(p,'Buy communication credits').click();
    const dialog=p.getByRole('dialog');
    await dialog.getByLabel('Planned use').selectOption('both');
    await dialog.getByRole('spinbutton').fill('137');
    await button(dialog,'Get exact quote').click();
    await heading(dialog,'Quote ready').waitFor();
    await text(dialog,'137 credits · SMS and email').waitFor();
    assert(await button(dialog,'Simulate checkout').isDisabled());
    await dialog.getByRole('checkbox').check();
    await button(dialog,'Simulate checkout').click();
    const [popup]=await Promise.all([ctx.waitForEvent('page'),dialog.getByRole('link',{name:'Open payment rehearsal'}).click()]);
    await heading(popup,'Payment rehearsal').waitFor();
    assert.equal(new URL(popup.url()).origin,portal);
    await heading(popup,'137 credits').waitFor();
    await text(popup,'both · R45.21').waitFor();
    const [confirmed]=await Promise.all([popup.waitForResponse(r=>r.request().method()==='POST'),button(popup,'Confirm simulated payment').click()]);
    assert.equal(confirmed.status(),200);
    await heading(popup,'Simulated payment complete').waitFor();
    await popup.close();
    await p.bringToFront();
    await heading(dialog,'Verified payment').waitFor();
    purchaseReceipt=await dialog.getByText(/^simulated-/).innerText();
    assert.match(purchaseReceipt,/^simulated-[0-9a-f]{20}$/);
    await shot('verified');
    await p.reload({waitUntil:'domcontentloaded'});
    await text(p,'637').first().waitFor();
    const paid=card(p,'137 credits · SMS and email');
    await text(paid,'Receipt '+purchaseReceipt).waitFor();
    assert.equal(await p.locator('main article').count(),1);
    const [file]=await Promise.all([p.waitForEvent('download'),button(paid,'Download record').click()]);
    const receipt=fs.readFileSync(await file.path(),'utf8');
    assert(receipt.includes('SIMULATION · NOT A TAX INVOICE'));
    assert(receipt.includes('SMS and email · 137 credits'));
    assert(receipt.endsWith('Verified receipt '+purchaseReceipt));
  });
  await scenario('withdraw','lead',1440,(p,go,shot)=>grant(p,go,shot,false));
  await scenario('buyer-removed','assignedTeacher',390,async(p,go,shot)=>{
    await teacherMessages(p,go,false);
    await button(p,'New message').waitFor();
    assert.equal(await p.locator('a[href="/dashboard/communication-credits"]').count(),0);
    await p.reload({waitUntil:'domcontentloaded'});
    await button(p,'New message').waitFor();
    assert.equal(await p.locator('a[href="/dashboard/communication-credits"]').count(),0);
    await shot('restricted');
  });
};
