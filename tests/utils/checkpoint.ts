import {test as base,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import {ROLE_CREDENTIALS} from './auth';
const tokens:Record<string,string>={};
export async function apiToken(request:APIRequestContext,role='admin'){
 if(!tokens[role]){const r=await request.post('/api/auth/login',{data:ROLE_CREDENTIALS[role]});expect(r.status()).toBe(200);tokens[role]=(await r.json()).data.token;}
 return tokens[role];
}
export async function authenticatePage(page:Page){
 const token=await apiToken(page.request);const r=await page.request.get('/api/auth/me',{headers:{Authorization:'Bearer '+token}});expect(r.status()).toBe(200);const user=(await r.json()).data;
 await page.addInitScript(({token,user})=>{localStorage.setItem('auth_token',token);localStorage.setItem('user',JSON.stringify(user));},{token,user});
}
export const test=base.extend<{runtimeErrors:string[]}>({
 runtimeErrors:[async({page},use,testInfo)=>{
  ROLE_CREDENTIALS.admin=ROLE_CREDENTIALS['browser-'+testInfo.project.name];
  if(!ROLE_CREDENTIALS.admin)throw new Error('Per-browser synthetic administrator missing');
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=400)errors.push(r.request().method()+' '+new URL(r.url()).pathname+' '+r.status());});
  await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin==='http://127.0.0.1:8095'||url.protocol==='blob:'||url.protocol==='data:')return route.continue();if(['fetch','xhr','websocket'].includes(route.request().resourceType()))errors.push('Unexpected external request '+url.origin);return route.abort();});
  await use(errors);await testInfo.attach('runtime-errors',{body:JSON.stringify(errors,null,2),contentType:'application/json'});expect(errors).toEqual([]);
 },{auto:true}],
});
export {expect};
