import {test,expect} from '../../tests/utils/checkpoint';
import {observeNetworkQuiet} from '../../tests/utils/readiness';

test('Readiness cannot pass with an in-flight real request and requires 500ms quiet after completion',async({page})=>{
 const quiet=observeNetworkQuiet(page);
 let release:()=>void=()=>{},received:()=>void=()=>{};
 const held=new Promise<void>(resolve=>{release=resolve;});
 const ready=new Promise<void>(resolve=>{received=resolve;});
 try{
  await page.goto('/login');await expect(page.locator('input[type=email]')).toBeEditable();await quiet.wait();
  await page.route('**/api/health',async route=>{const response=await route.fetch();expect(response.status()).toBe(200);received();await held;await route.fulfill({response});});
  await page.evaluate(()=>{void fetch('/api/health');});await ready;
  let settled=false;const waiting=quiet.wait().then(()=>{settled=true;});
  await new Promise(resolve=>setTimeout(resolve,1100));expect(settled).toBe(false);
  const released=Date.now();release();await waiting;expect(Date.now()-released).toBeGreaterThanOrEqual(500);
 }finally{release();quiet.dispose();}
});
