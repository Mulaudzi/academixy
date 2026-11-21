import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));

// Respect the real limiter; never delete buckets or relax production limits.
export async function waitForAdminLoginBudget(required=1){
 const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
 const admin=accounts.find(a=>a.role==='admin');
 const emailHash=createHash('sha256').update(admin.email.toLowerCase()).digest('hex');
 const key=createHash('md5').update('auth/login:127.0.0.1:'+emailHash).digest('hex');
 while(true){
  let bucket;try{bucket=JSON.parse(await readFile(root+'storage/local/rate-limit/'+key+'.json','utf8'));}catch(e){if(e.code==='ENOENT')return;throw e;}
  const seconds=Math.ceil(bucket.reset_at-Date.now()/1000);
  if(seconds<=0||15-bucket.count>=required)return;
  console.log(`Waiting ${seconds}s for the local synthetic login window; the rate limit stays enabled.`);
  await new Promise(resolve=>setTimeout(resolve,Math.min(30,seconds+1)*1000));
 }
}
