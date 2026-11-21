import type { Page } from '@playwright/test';
import { discoverPages, type PageRoute, type CRUDOperation } from './discoverPages';
import { loginAs } from '../utils/auth';
export interface PageTestResult {page:string;path:string;role:string;operation:CRUDOperation;status:'PASS'|'FAIL'|'SKIP'|'BLOCKED';statusCode?:number;message:string;duration:number;timestamp:Date;errors?:string[];warnings?:string[];}
export interface RoleTestSummary {total:number;passed:number;failed:number;skipped:number;percentage:number;}
export type OperationTestSummary=RoleTestSummary;
export interface TestExecutionSummary {totalTests:number;passed:number;failed:number;skipped:number;blocked:number;duration:number;byRole:Record<string,RoleTestSummary>;byOperation:Record<string,OperationTestSummary>;}
export const VERIFIED_READ_PATHS=['/dashboard/settings','/dashboard/payments','/communications/files'];
export class PageTestExecutor {
 private results:PageTestResult[]=[];
 constructor(private page:Page){}
 async testPage(route:PageRoute,role:string,operation:CRUDOperation):Promise<PageTestResult>{
  const start=Date.now();const result:PageTestResult={page:route.name,path:route.path,role,operation,status:'BLOCKED',message:'Open action: no persistence-backed adapter registered',duration:0,timestamp:new Date()};
  if(operation==='READ'&&VERIFIED_READ_PATHS.includes(route.path)&&role==='admin'){
   const errors:string[]=[];const listener=(e:Error)=>errors.push(e.message);this.page.on('pageerror',listener);
   try{await this.page.goto(route.path);await this.page.locator('h1').first().waitFor();await this.page.waitForLoadState('networkidle');if(errors.length)throw new Error(errors.join('; '));result.status='PASS';result.message='Real browser page rendered';}
   catch(e){result.status='FAIL';result.message=String(e);}finally{this.page.off('pageerror',listener);}
  }
  result.duration=Date.now()-start;this.results.push(result);return result;
 }
 getResults(){return this.results;}
}
export class MatrixTestCoordinator {
 private executor:PageTestExecutor;
 constructor(private page:Page){this.executor=new PageTestExecutor(page);}
 async runRoleMatrix(role:string){await loginAs(this.page,role);const routes=discoverPages().pages;const selected=VERIFIED_READ_PATHS.map(path=>routes.find(r=>r.path===path)??{path,name:path,roles:['admin'],operations:['READ'] as CRUDOperation[],interactive:true,forms:false});const results=[];for(const route of selected)results.push(await this.executor.testPage(route,role,'READ'));return results;}
 async runCompleteMatrix():Promise<TestExecutionSummary>{
  const start=Date.now();const results=await this.runRoleMatrix('admin');
  const open=discoverPages().pages.flatMap(p=>p.operations.map(op=>({p,op}))).filter(r=>r.op!=='READ'||!VERIFIED_READ_PATHS.includes(r.p.path)).length;
  const passed=results.filter(r=>r.status==='PASS').length,failed=results.filter(r=>r.status==='FAIL').length;
  const summary={total:results.length+open,passed,failed,skipped:0,percentage:100*passed/(results.length+open)};
  return {totalTests:summary.total,passed,failed,skipped:0,blocked:open,duration:Date.now()-start,byRole:{admin:summary},byOperation:{READ:summary}};
 }
}
