import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const base = (process.env.ACADEMIXY_TEST_BASE || 'http://127.0.0.1:8090') + '/api';
const accounts = JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
const account = accounts.find(x=>x.role==='admin');
const login = await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(account)});
const token = (await login.json()).data.token;
const paths = ['/students','/teachers','/parents','/staff','/classes','/subjects','/grades','/exams','/assignments','/timetable','/attendance','/tasks','/schools','/drivers','/transport/routes','/transport/vehicles','/transport/stats/1','/library/books','/library/issues','/library/stats/1','/health-records','/discipline','/events','/alumni','/admissions','/reports','/reports/attendance','/reports/academic','/analytics/data','/dashboard/admin/metrics','/settings/school/1','/settings/security/1','/settings/custom-fields/1','/users','/uploads/quota','/uploads/user'];
const results=[];
for(const path of paths){
 try {
  const response=await fetch(base+path+(path.includes('?')?'&':'?')+'school_id=1&limit=5',{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});
  const text=await response.text();let body;try{body=JSON.parse(text);}catch{}
  const result={path,status:response.status,success:body?.success===true,message:body?.success===false?body.message:(!body?'Non-JSON response':undefined)};
  results.push(result);console.log(JSON.stringify(result));
 }catch(error){results.push({path,error:error.message});console.log(path+' '+error.message);}
}
await writeFile(root+'storage/local/core-baseline.json',JSON.stringify({at:new Date().toISOString(),results},null,2));

if(results.some(r=>r.status!==200||!r.success))process.exitCode=1;
