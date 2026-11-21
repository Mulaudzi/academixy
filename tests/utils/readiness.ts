import {expect,type Page,type Request} from '@playwright/test';

/** Public request-event equivalent of 500ms network quiet, without SDK lifecycle state. */
export function observeNetworkQuiet(page:Page){
 const active=new Set<Request>();let lastActivity=Date.now();
 const started=(request:Request)=>{active.add(request);lastActivity=Date.now();};
 const settled=(request:Request)=>{active.delete(request);lastActivity=Date.now();};
 page.on('request',started);page.on('requestfinished',settled);page.on('requestfailed',settled);
 return {
  async wait(){await expect.poll(()=>({pending:active.size,quiet:Date.now()-lastActivity>=500})).toEqual({pending:0,quiet:true});},
  dispose(){page.off('request',started);page.off('requestfinished',settled);page.off('requestfailed',settled);},
 };
}
