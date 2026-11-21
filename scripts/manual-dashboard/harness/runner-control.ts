import type {TestResult,TestSuite,TestCategory,TestStatus} from '/workspace/src/lib/testRunner';
export type {TestResult,TestSuite,TestCategory,TestStatus};
type Pending={name:string;signal?:AbortSignal;resolve:(r:Omit<TestResult,'duration'|'suite'|'category'>)=>void;reject:(e:Error)=>void};
export const state={pending:[] as Pending[],toasts:[] as {title?:unknown;description?:unknown}[],reports:[] as TestResult[][],networkAttempts:[] as string[],catalogCount:3,intervals:new Set<number>()};
export const SystemTestRunner={getTestSuites:():TestSuite[]=>[{name:'Controlled callbacks only',category:'frontend',description:'Unit scheduling; no database or business tests',tests:Array.from({length:state.catalogCount},(_,i)=>({name:'Controlled test '+(i+1),run:(signal?:AbortSignal)=>new Promise<Omit<TestResult,'duration'|'suite'|'category'>>((resolve,reject)=>state.pending.push({name:'Controlled test '+(i+1),signal,resolve,reject}))}))}]};
export function generateTestReport(results:TestResult[], _suites:TestSuite[]){state.reports.push(structuredClone(results));return{scope:'Controlled component results only',results};}
