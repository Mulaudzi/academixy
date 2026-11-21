import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
export interface UserCredentials { email:string;password:string;role:string;id:number;code:string;school:number; }
export const ROLE_CREDENTIALS:Record<string,UserCredentials>=process.env.ACADEMIXY_CHECKPOINT==='isolated-synthetic-v1'?JSON.parse(readFileSync('/runtime/checkpoint3-accounts.json','utf8')):{};
export async function loginAs(page:Page,role:string):Promise<string>{
 const account=ROLE_CREDENTIALS[role];if(!account||!account.email.endsWith('.test'))throw new Error('Synthetic role fixture required');
 await page.goto('/login');await page.locator('input[type=email]').fill(account.email);await page.locator('input[type=password]').fill(account.password);
 // A URL change precedes dashboard hydration. Leaving immediately can abort its
 // initial fetch and surface a WebKit page error, hiding a real readiness gap.
 const dataPath=['admin','master','developer','owner','teacher'].includes(account.role)?'/api/reports/core':account.role==='staff'?'/api/tasks':account.role==='driver'?'/api/drivers':'/api/students';
 const ready=page.waitForResponse(r=>new URL(r.url()).pathname===dataPath&&r.request().method()==='GET');
 await page.locator('button[type=submit]').click();await page.waitForURL('**/dashboard');
 const response=await ready;expect(response.status()).toBe(200);expect((await response.json()).success).toBe(true);
 await expect(page.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible();
 await expect(page.getByRole('status').filter({hasText:'Loading school data'})).toHaveCount(0);
 const token=await getAuthToken(page);if(!token)throw new Error('Authenticated session missing');return token;
}
export async function logout(page:Page){const token=await getAuthToken(page);if(token)await page.request.post('/api/auth/logout',{headers:{Authorization:'Bearer '+token},data:{refresh_token:await page.evaluate(()=>localStorage.getItem('refresh_token'))}});await page.evaluate(()=>{localStorage.clear();});await page.goto('/login');}
export async function getAuthToken(page:Page){return page.evaluate(()=>localStorage.getItem('auth_token')??'');}
export async function isAuthenticated(page:Page){return !!await getAuthToken(page);}
export async function getCurrentUser(page:Page):Promise<unknown>{return page.evaluate(()=>JSON.parse(localStorage.getItem('user')??'null'));}
export async function setAuthToken(page:Page,token:string){await page.evaluate(t=>localStorage.setItem('auth_token',t),token);}
