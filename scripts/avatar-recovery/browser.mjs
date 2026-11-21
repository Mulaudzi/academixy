// Compiled UI and real API/SQL/files. Response delivery and FileReader timing are controlled.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
import {observeNetworkQuiet} from '/workspace/scripts/local/observe-network-quiet.mjs';
import {waitForDocumentReady} from '/workspace/scripts/local/wait-for-document-ready.mjs';
assert.equal(process.env.ACADEMIXY_CHECKPOINT,'isolated-synthetic-v1');
const fixture=JSON.parse(fs.readFileSync('/runtime/storage-recovery-accounts.json'));
assert.equal(fixture.run,process.env.CHECKPOINT_RUN);
const base='http://127.0.0.1:8095',out=process.env.CHECKPOINT_ARTIFACT_DIR,results=[];
fs.mkdirSync(out,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
const generate=spawnSync('php',['scripts/autonomous/photo-fixtures.php'],{encoding:'utf8'});assert.equal(generate.status,0);
async function saveTrace(context,name,secrets){const raw='/tmp/avatar-recovery-'+process.pid+'.zip';try{await context.tracing.stop({path:raw});
 const r=spawnSync('python3',['-c',String.raw`import sys,json,zipfile,io,base64,urllib.parse,re
x=json.load(sys.stdin);secrets=[s.encode() for s in x['secrets'] if s]
for s in list(secrets):secrets.extend([base64.b64encode(s),base64.urlsafe_b64encode(s),urllib.parse.quote_from_bytes(s).encode()])
b=io.BytesIO()
with zipfile.ZipFile(x['raw']) as source,zipfile.ZipFile(b,'w',compression=zipfile.ZIP_DEFLATED) as target:
 for entry in source.infolist():
  data=source.read(entry.filename)
  for secret in secrets:data=data.replace(secret,b'[REDACTED-SYNTHETIC-SECRET]')
  jwt=rb'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+'
  data=re.sub(jwt,b'[REDACTED-SYNTHETIC-JWT]',data)
  assert not re.search(jwt,data),'Raw JWT remains'
  for candidate in re.findall(rb'[A-Za-z0-9_+/=-]{24,}',data):
   try:decoded=base64.urlsafe_b64decode(candidate+b'='*((-len(candidate))%4))
   except Exception:continue
   assert not re.search(jwt,decoded),'Encoded JWT remains'
  assert not any(secret in data for secret in secrets)
  target.writestr(entry,data)
with open(x['target'],'xb') as f:f.write(b.getvalue())
`],{input:JSON.stringify({raw,target:out+'/'+name+'-trace.zip',secrets}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);
 // Raw trace is a temporary credential-bearing transport buffer, not retained evidence.
 }finally{if(fs.existsSync(raw))fs.unlinkSync(raw);}
}
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const actor=fixture.actors[engine],login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:actor.email,password:actor.password})});assert.equal(login.status,200);const session=(await login.json()).data;
 const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 try{
  for(const mode of ['lost-response','malformed-response','before-dispatch']){
   const label=engine+'-'+mode,context=await browser.newContext(),pageErrors=[],consoleErrors=[],consoleReads=[],consoleReadErrors=[];
   context.on('weberror',event=>pageErrors.push(event.error().message));await context.tracing.start({screenshots:true,snapshots:true});
   await context.addInitScript(({session,origin})=>{
    if(location.origin!==origin)return;
    if(!sessionStorage.getItem('avatar-recovery-seeded')){sessionStorage.setItem('avatar-recovery-seeded','1');localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));}
    const native=window.fetch.bind(window);window.avatarProbe={mode:'pass',posts:0,received:null,failProfile:false,readers:[]};
    // Controlled preview timing only. API/SQL/private bytes still use the real stack.
    window.FileReader=class {
     result=null;onloadend=null;
     readAsDataURL(){window.avatarProbe.readers.push({reader:this,callback:this.onloadend});}
     abort(){this.result=null;this.onloadend?.();}
    };
    window.fetch=async(input,options={})=>{const url=String(input),probe=window.avatarProbe;
     if(probe.failProfile&&url.endsWith('/profile')&&(!options.method||options.method==='GET')){probe.failProfile=false;throw new TypeError('Synthetic photo reconciliation unavailable');}
     if(options.method==='POST'&&url.endsWith('/avatar')){
      probe.posts++;const mode=probe.mode;probe.mode='pass';
      if(mode==='before-dispatch')throw new TypeError('Synthetic photo request not dispatched');
      const response=await native(input,options);probe.received={status:response.status,body:await response.clone().json()};
      if(mode==='lost-response')throw new TypeError('Synthetic photo response lost after actual commit');
      if(mode==='malformed-response')return new Response(JSON.stringify({success:true,data:{url:'/api/users/999999999/avatar/1'}}),{status:201,headers:{'Content-Type':'application/json'}});
      return response;
     }return native(input,options);
    };
   },{session,origin:base});
   const page=await context.newPage(),quiet=observeNetworkQuiet(page),readiness=[];page.on('console',message=>{if(message.type()==='error')consoleReads.push(Promise.all(message.args().map(argument=>argument.evaluate(value=>typeof value==='object'&&value!==null&&'message' in value?String(value.message):String(value)))).then(args=>consoleErrors.push({text:message.text(),arguments:args})).catch(error=>consoleReadErrors.push(error.message)));});
   try{
    await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    await page.goto(base+'/dashboard/settings');await page.getByRole('button',{name:'Edit Information',exact:true}).waitFor();
    readiness.push({phase:'initial-document',...await waitForDocumentReady(page,quiet)});
    const old=sql('SELECT avatar,first_name FROM users WHERE id=? AND school_id=?',[actor.id,actor.school])[0],count=Number(sql("SELECT COUNT(*) n FROM uploaded_files WHERE user_id=? AND file_category='profile'",[actor.id])[0].n);
    await page.getByRole('button',{name:'Edit Information',exact:true}).click();await page.locator('#first_name').fill('UnsavedAvatarRecovery');
    await page.locator('input[type=file]').setInputFiles('/runtime/avatar-fixtures/photo.png');await page.getByText('Ready to upload:',{exact:true}).waitFor();
    await page.evaluate(mode=>window.avatarProbe.mode=mode,mode);
    const uploadButton=page.getByRole('button',{name:'Upload Image',exact:true});await uploadButton.evaluate(button=>button.scrollIntoView({block:'center',inline:'nearest',behavior:'smooth'}));
    // Global smooth scrolling can move the target after WebKit's native scroll.
    // Observe a stable, unobstructed real target; never force a click/change CSS.
    readiness.push({phase:'native-photo-button',...await quiet.wait(()=>uploadButton.evaluate(button=>{
     const rect=button.getBoundingClientRect(),key=[rect.x,rect.y,rect.width,rect.height].join(':'),now=performance.now(),probe=window.avatarProbe;
     if(probe.bounds?.key!==key)probe.bounds={key,since:now};
     const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
     probe.bounds.hit=hit?.tagName;probe.bounds.hitClass=hit?.getAttribute('class');
     return document.readyState==='complete'&&document.fonts.status==='loaded'&&hit?.closest('button')===button&&now-probe.bounds.since>=500;
    }))});
    await uploadButton.click();
    await page.getByText('We could not confirm whether your photo was saved. Reload your current photo before trying again.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Upload Image',exact:true}).isDisabled(),true);assert.equal(await page.locator('input[type=file]').isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Save Changes',exact:true}).isDisabled(),true);assert.equal(await page.getByText('Profile photo saved',{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>window.avatarProbe.posts),1);
    const latest=sql('SELECT avatar,first_name FROM users WHERE id=? AND school_id=?',[actor.id,actor.school])[0];assert.equal(latest.first_name,old.first_name);
    const afterCount=Number(sql("SELECT COUNT(*) n FROM uploaded_files WHERE user_id=? AND file_category='profile'",[actor.id])[0].n);assert.equal(afterCount,count+(mode==='before-dispatch'?0:1));
    if(mode==='before-dispatch')assert.equal(latest.avatar,old.avatar);else{assert.notEqual(latest.avatar,old.avatar);assert.equal(await page.evaluate(()=>window.avatarProbe.received.status),201);const row=sql('SELECT * FROM uploaded_files WHERE id=?',[Number(latest.avatar.split('/').at(-1))])[0];assert.equal(row.deleted_at,null);assert.ok(fs.existsSync(row.file_path));const response=await fetch(base+latest.avatar,{headers:{Authorization:'Bearer '+session.token}});assert.equal(response.status,200);assert.equal(hash(Buffer.from(await response.arrayBuffer())),hash(fs.readFileSync(row.file_path)));}
    if(mode==='lost-response'){
     await page.evaluate(()=>window.avatarProbe.failProfile=true);await page.getByRole('button',{name:'Reload current photo',exact:true}).click();await page.getByRole('button',{name:'Retry profile',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Upload Image',exact:true}).count(),0);assert.equal(await page.evaluate(()=>window.avatarProbe.posts),1);await page.getByRole('button',{name:'Retry profile',exact:true}).click();
    }else await page.getByRole('button',{name:'Reload current photo',exact:true}).click();
    await page.getByRole('button',{name:'Click to upload a new picture',exact:false}).waitFor();assert.equal(await page.locator('input[type=file]').isDisabled(),false);assert.equal(await page.locator('#first_name').inputValue(),'UnsavedAvatarRecovery');assert.equal(await page.evaluate(()=>window.avatarProbe.posts),1);assert.equal(sql('SELECT first_name FROM users WHERE id=?',[actor.id])[0].first_name,old.first_name);
    if(latest.avatar){await page.waitForFunction(()=>{const image=document.querySelector('main img[src^="blob:"]');return image?.complete&&image.naturalWidth===32;});assert.equal(await page.locator('main img[src^="blob:"]').evaluate(image=>image.naturalWidth),32);}
    const previewImage=page.locator('main img[src^="blob:"], main img[src^="data:"]').first();
    const authoritativePreview=await previewImage.getAttribute('src').catch(()=>null);
    assert.equal(await page.evaluate(()=>window.avatarProbe.readers.length),1);
    await page.evaluate(()=>{
     // Deliver even after abort: a queued obsolete callback must fail its lease.
     const {reader,callback}=window.avatarProbe.readers[0];
     reader.result='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';callback?.();
    });
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await previewImage.getAttribute('src').catch(()=>null),authoritativePreview,'Late preview must not replace authoritative reload');
    await Promise.all(consoleReads);
    assert.deepEqual(consoleReadErrors,[],'Every console argument must be inspected');
    assert.deepEqual(pageErrors,[]);
    // Firefox's console.text() prints Error without its message. Inspect actual
    // console arguments and require exactly the deliberately injected errors.
    const expected=mode==='lost-response'?['Synthetic photo response lost after actual commit','Synthetic photo reconciliation unavailable']:mode==='before-dispatch'?['Synthetic photo request not dispatched']:[];
    assert.ok(consoleErrors.every(message=>message.arguments[0]==='API Error:'),'Unexpected console source');
    assert.deepEqual(consoleErrors.map(message=>message.arguments[1]).sort(),expected.sort(),'Only exact injected transport errors are expected');
    await page.screenshot({path:out+'/'+label+'.png'});results.push({name:label,status:'PASS',kind:'compiled_UI_real_HTTP_SQL_private_bytes',posts:1,metadata_delta:afterCount-count,page_errors:pageErrors,expected_console_errors:consoleErrors,readiness});
   }catch(error){const probe=await page.evaluate(()=>({posts:window.avatarProbe.posts,received_status:window.avatarProbe.received?.status,bounds:window.avatarProbe.bounds}));results.push({name:label,status:'FAIL',message:error.stack,page_errors:pageErrors,console_errors:consoleErrors,probe,readiness});await page.screenshot({path:out+'/'+label+'-failed.png'});}
   finally{await Promise.all(consoleReads);quiet.dispose();await saveTrace(context,label,[actor.password,session.token,session.refresh_token]);await context.close();await Promise.all(consoleReads);const result=results.at(-1);result.console_read_errors=[...consoleReadErrors];if(consoleReadErrors.length||pageErrors.length){result.status='FAIL';result.message??='Unexpected browser/console inspection error including cleanup';}fs.writeFileSync(out+'/results.json',JSON.stringify({scope:'Real three-engine compiled UI/API/SQL/files; native response delivery, pre-dispatch transport and FileReader preview timing are controlled. No mocked persistence, no automatic retry or durable-avatar exactly-once claim.',results},null,2));}
  }
 }finally{await browser.close();}
}
assert.equal(results.length,9);process.exitCode=results.some(result=>result.status!=='PASS')?1:0;
