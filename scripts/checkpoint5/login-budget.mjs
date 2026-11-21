import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
// Read only the current synthetic bucket. Never reset it, forge IPs or relax the limiter.
export async function waitForFixtureLoginBudget(email,required=1){
 if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Synthetic runner required');
 const emailHash=createHash('sha256').update(email.toLowerCase()).digest('hex');
 const key=createHash('md5').update('auth/login:127.0.0.1:'+emailHash).digest('hex');
 while(true){
  let bucket;try{bucket=JSON.parse(await readFile('/runtime/rate-limit/'+key+'.json','utf8'));}catch(e){if(e.code==='ENOENT')return;throw e;}
  const seconds=Math.ceil(bucket.reset_at-Date.now()/1000);
  if(seconds<=0||15-bucket.count>=required)return;
  console.log('Waiting '+seconds+'s for the real synthetic login budget; limiter unchanged.');
  await new Promise(r=>setTimeout(r,Math.min(30,seconds+1)*1000));
 }
}
