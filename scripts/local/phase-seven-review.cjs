const fs=require('fs')
module.exports=async ({openAs,base,errors})=>{
 const dir=process.env.CAMPUS_PROOF
 fs.mkdirSync(dir,{recursive:true})
 const audit=[],failures=[],checked=[]
 const after=process.env.CAMPUS_FOUR==='after'
 for(const role of ['admin','teacher','student','parent','staff','driver','master','platform','developer']){
   const page=await openAs(role)
   const me=page.waitForResponse(r=>r.url()===base+'/api/auth/me')
   await page.goto(base+'/dashboard')
   const profile=(await (await me).json()).data
   const paths=['','library','transport','transport?view=vehicles','admissions','grades','reports','activity/full','health','discipline','opportunities','alumni','classes','subjects','school-groups','settings','attendance','tasks','events','exams','assignments','students','teachers','school-inbox','timetable','help']
   const allowed=profile.navigation.pages
   let pending=new Set()
   page.on('request',r=>{if(r.url().startsWith(base+'/api/'))pending.add(r)})
   for(const event of ['requestfinished','requestfailed'])page.on(event,r=>pending.delete(r))
   for(const slug of paths){
     const path=slug==='help'?'/help-center':'/dashboard'+(slug?'/'+slug:'')
     if(slug!=='help'&&slug&&!allowed.includes(path.split('?')[0]))continue
     if(slug.includes('?')&&!profile.navigation.actions.includes('read:/transport/vehicles'))continue
     const name=role+'-'+(slug||'home').replace(/[^a-z-]/g,'-')
     try{
       await page.setViewportSize({width:1440,height:960})
       await page.goto(base+path,{waitUntil:'domcontentloaded'})
       await page.locator('.school-workspace main').first().waitFor({timeout:6000})
       await page.waitForTimeout(180)
       for(let i=0;i<45&&pending.size;i++)await page.waitForTimeout(100)
       for(const width of [1440,390]){
         await page.setViewportSize({width,height:width===390?844:960})
         await page.waitForTimeout(180)
         await page.evaluate(()=>document.fonts.ready)
         await page.emulateMedia({reducedMotion:'reduce'})
         const state=await page.evaluate(()=>{
           const root=document.querySelector('.school-workspace main')
           const menus=[...document.querySelectorAll('nav[aria-label="School workspace navigation"],[data-phone-dock]')].filter(e=>e.getClientRects().length)
           const badMenu=menus.some(menu=>{
             const links=[...menu.querySelectorAll('a')].map(el=>el.href)
             return new Set(links).size!==links.length||menu.querySelectorAll('[aria-current=page]').length>1
           })
           const motion=root.getAnimations({subtree:true}).filter(a=>a.playState==='running').length
           const words=root.innerText.split('\n').filter(line=>/_|\d\d:\d\d:\d\d|\bmonday\b|DEMO-/.test(line)).map(line=>line.slice(0,90))
           return {badMenu,motion,words,overflow:document.documentElement.scrollWidth-innerWidth,table:[...root.querySelectorAll('table')].some(t=>t.getClientRects().length),alert:[...root.querySelectorAll('[role=alert]')].filter(e=>e.getClientRects().length).map(e=>e.textContent.slice(0,100)),heading:root.querySelector('h1,h2')?.textContent,empty:!root.innerText.trim()}
         })
         await page.emulateMedia({reducedMotion:'no-preference'})
         audit.push({name,width,...state})
         await page.screenshot({path:dir+'/'+name+'-'+width+'.png',animations:'disabled'})
         if(after&&(state.words.length||state.badMenu||state.motion||state.empty||state.overflow>0||state.table||state.alert.length))failures.push({name,width,...state})
       }
       if(after){
         if(slug==='grades' && await page.locator('.markLine button').count()){
           await page.locator('.markLine button').first().click()
           await page.locator('.markFace').waitFor({timeout:3000})
           checked.push(name+' mark details')
         }
         if(slug==='reports' && await page.getByRole('button',{name:'List',exact:true}).count()){
           await page.getByRole('button',{name:'List',exact:true}).click()
           await page.getByRole('button',{name:'Hide list'}).click()
           checked.push(name+' report list')
         }
         const button=page.locator('main [data-phase-action]:visible, main summary:visible,main button[aria-expanded=false]:visible').first()
         if(await button.count()){await button.click({timeout:2500});await page.waitForTimeout(250);checked.push(name)}
         if(slug==='alumni' && await page.getByRole('button',{name:'Download invitation'}).count()){
           const download=page.waitForEvent('download',{timeout:3000})
           await page.getByRole('button',{name:'Download invitation'}).first().click()
           const invitation=await download
           if(!invitation.suggestedFilename().startsWith('invitation-') || await invitation.failure()) throw Error('Invitation unavailable')
           await invitation.saveAs(dir+'/'+role+'-invitation.txt')
           checked.push(name+' invitation')
         }
       }
     }catch(e){failures.push({name,reason:e.message.slice(0,140)})}
     fs.writeFileSync(dir+'/matrix.json',JSON.stringify({audit,failures,checked,errors},null,2))
   }
   await page.context().close()
 }
 console.log(JSON.stringify({checked,views:audit.length,failures:failures.length,pageErrors:errors.length}))
 if(after&&(failures.length||errors.length))throw Error('See matrix.json for review failures')
}