export type UploadOutcome = 'IN_PROGRESS'|'COMMITTED'|'FAILED_BEFORE_COMMIT'|'FAILED_AFTER_PARTIAL_WORK'|'OUTCOME_UNKNOWN';
export type UploadReceipt = {key:string;outcome:UploadOutcome;deleted?:boolean};
export type UploadJournal = {version:1;key:string;name:string;size:number};
const keyPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function journalKey(user:number,school:number|undefined,entityType:string,entityId:string|number){return 'academixy:private-upload:v1:'+JSON.stringify([user,school,entityType,String(entityId)]);}
export function readUploadJournal(storageKey:string):UploadJournal|null {
 const raw=localStorage.getItem(storageKey);if(raw===null)return null;const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=='object')throw Error('Invalid upload recovery record');
 const row=value as Record<string,unknown>;
 if(row.version!==1||typeof row.key!=='string'||!keyPattern.test(row.key)||typeof row.name!=='string'||typeof row.size!=='number'||!Number.isSafeInteger(row.size)||row.size<0)throw Error('Invalid upload recovery record');
 return {version:1,key:row.key,name:row.name,size:row.size};
}
export function createUploadJournal(storageKey:string,file:File):UploadJournal {
 const previous=readUploadJournal(storageKey);if(previous)return previous;
 const row:UploadJournal={version:1,key:crypto.randomUUID(),name:file.name,size:file.size};
 localStorage.setItem(storageKey,JSON.stringify(row));return row;
}
export function clearUploadJournal(storageKey:string,key:string){if(readUploadJournal(storageKey)?.key===key)localStorage.removeItem(storageKey);}
function receipt(value:unknown,key:string):UploadReceipt|null {
 if(!value||typeof value!=='object')return null;
 const data=(value as {data?:{operation?:unknown}}).data?.operation;
 if(!data||typeof data!=='object')return null;const row=data as Record<string,unknown>;
 if(row.key!==key||typeof row.outcome!=='string'||!['IN_PROGRESS','COMMITTED','FAILED_BEFORE_COMMIT','FAILED_AFTER_PARTIAL_WORK','OUTCOME_UNKNOWN'].includes(String(row.outcome)))return null;
 return {key,outcome:row.outcome as UploadOutcome,deleted:row.deleted===true};
}
/** Transport errors are not a database rollback. This function never retries a POST. */
export async function sendUploadOperation(base:string,token:string,body:FormData,key:string):Promise<UploadReceipt> {
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try {
  const response=await fetch(base+'/uploads/file',{method:'POST',headers:{Authorization:'Bearer '+token},body,signal:controller.signal});
  const value:unknown=await response.json(),result=receipt(value,key);
  const success=!!value&&typeof value==='object'&&(value as {success?:unknown}).success===true;
  if(result&&((response.ok&&success&&result.outcome==='COMMITTED')||(!response.ok&&!success&&result.outcome.startsWith('FAILED_'))||(response.status===410&&result.outcome==='COMMITTED'&&result.deleted)))return result;
  return {key,outcome:'OUTCOME_UNKNOWN'};
 }catch{return {key,outcome:'OUTCOME_UNKNOWN'};}finally{clearTimeout(timer);}
}
export async function readUploadOperation(base:string,token:string,key:string,signal:AbortSignal):Promise<UploadReceipt> {
 try{
  const response=await fetch(base+'/uploads/operations/'+encodeURIComponent(key),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
  const value:unknown=await response.json(),result=receipt(value,key);
  const success=!!value&&typeof value==='object'&&(value as {success?:unknown}).success===true;
  return result&&((response.ok&&success)||(response.status===410&&result.outcome==='COMMITTED'&&result.deleted))?result:{key,outcome:'OUTCOME_UNKNOWN'};
 }catch{return {key,outcome:'OUTCOME_UNKNOWN'};}
}
